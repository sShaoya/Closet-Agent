"""The import: each new photo is tagged, uploaded, then stored. Claude and the upload are faked; the database is the
test Postgres (never the cloud)."""

from types import SimpleNamespace

import db
import import_wardrobe
from PIL import Image


def _wardrobe(tmp_path, monkeypatch, names):
    data = tmp_path / "database"
    folder = data / "wardrobe" / "shoes"
    folder.mkdir(parents=True)
    for n in names:
        Image.new("RGB", (40, 40), "white").save(folder / n)
    monkeypatch.setattr(import_wardrobe, "DATA_DIR", data)
    monkeypatch.setattr(import_wardrobe, "TAXONOMY", {"shoes": ["shoes"]})
    return data / "wardrobe"


def _fake_tagger(monkeypatch):
    calls = []

    def tag_image(path, model):
        calls.append(path)
        tags = {"category": "shoes", "subcategory": "shoes", "item_type": "sneakers", "colors": ["white"]}
        return tags, SimpleNamespace(input_tokens=1, output_tokens=1)

    monkeypatch.setattr(import_wardrobe, "tag_image", tag_image)
    return calls


def test_upload_failure_stores_no_item_and_the_import_goes_on(pg_url, tmp_path, monkeypatch, capsys):
    root = _wardrobe(tmp_path, monkeypatch, ["a.png", "b.png"])
    tagged = _fake_tagger(monkeypatch)
    uploads = []

    def upload(key, data, content_type):
        uploads.append((key, content_type, data[:4]))
        if key.endswith("a.png"):
            raise import_wardrobe.UploadError("500 boom")

    monkeypatch.setattr(import_wardrobe, "upload", upload)

    import_wardrobe.import_all(root, limit=None, model="m")

    conn = db.connect()
    try:
        assert [i["image_path"] for i in db.list_items(conn)] == ["wardrobe/shoes/b.png"]
    finally:
        conn.close()
    assert [p.rsplit("/", 1)[-1] for p in tagged] == ["b.png"]  # upload first: no Claude call wasted on a.png
    assert [(k, t) for k, t, _ in uploads] == [("wardrobe/shoes/a.png", "image/webp"), ("wardrobe/shoes/b.png", "image/webp")]
    assert all(head == b"RIFF" for _, _, head in uploads)  # shrunk to WebP before upload
    assert "upload failed" in capsys.readouterr().out


def test_a_photo_whose_upload_failed_is_tried_again_next_time(pg_url, tmp_path, monkeypatch):
    root = _wardrobe(tmp_path, monkeypatch, ["a.png"])
    _fake_tagger(monkeypatch)

    def failing(key, data, content_type):
        raise import_wardrobe.UploadError("500")

    monkeypatch.setattr(import_wardrobe, "upload", failing)
    import_wardrobe.import_all(root, limit=None, model="m")
    monkeypatch.setattr(import_wardrobe, "upload", lambda key, data, content_type: None)
    import_wardrobe.import_all(root, limit=None, model="m")

    conn = db.connect()
    try:
        assert [i["image_path"] for i in db.list_items(conn)] == ["wardrobe/shoes/a.png"]
    finally:
        conn.close()
