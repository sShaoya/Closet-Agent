"""The import: each new photo is tagged, uploaded, then stored. Claude and the upload are faked; the database is the
test Postgres (never the cloud)."""

from types import SimpleNamespace

import db
import import_wardrobe
import pytest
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


def _items_and_outfit(tmp_path, monkeypatch):
    """Two stored items (a.png, b.png) with item_type "old"; an outfit that contains a.png."""
    _wardrobe(tmp_path, monkeypatch, ["a.png", "b.png"])
    conn = db.connect()
    old = {"category": "shoes", "subcategory": "shoes", "item_type": "old", "colors": ["white"]}
    a = db.insert_item(conn, "wardrobe/shoes/a.png", "shoes", "shoes", old)
    db.insert_item(conn, "wardrobe/shoes/b.png", "shoes", "shoes", old)
    outfit = conn.execute(
        "INSERT INTO outfits (photo_path, worn_on) VALUES ('outfits/x.jpg', '2026-12-17') RETURNING id"
    ).fetchone()["id"]
    conn.execute("INSERT INTO outfit_items (outfit_id, item_id) VALUES (%s, %s)", (outfit, a))
    conn.commit()
    conn.close()
    return a, outfit


def _saved():
    """Items by file name, and outfit links, read through a new connection."""
    with db.connect() as c:
        items = {i["image_path"].rsplit("/", 1)[-1]: i for i in db.list_items(c)}
        links = [(r["outfit_id"], r["item_id"]) for r in c.execute("SELECT * FROM outfit_items").fetchall()]
    return items, links


def test_retag_updates_every_item_and_keeps_outfits(pg_url, tmp_path, monkeypatch):
    a, outfit = _items_and_outfit(tmp_path, monkeypatch)
    ids_before = {name: i["id"] for name, i in _saved()[0].items()}
    tagged = []

    def tag_image(path, model):
        tagged.append(path)
        tags = {"category": "shoes", "subcategory": "shoes", "item_type": "new", "colors": ["white"]}
        return tags, SimpleNamespace(input_tokens=1, output_tokens=1)

    uploads = []
    monkeypatch.setattr(import_wardrobe, "tag_image", tag_image)
    monkeypatch.setattr(import_wardrobe, "upload", lambda *args: uploads.append(args))

    import_wardrobe.retag_all("m")

    items, links = _saved()
    assert {name: i["id"] for name, i in items.items()} == ids_before  # same items, same ids
    assert [i["tags"]["item_type"] for i in items.values()] == ["new", "new"]
    assert links == [(outfit, a)]  # the outfit still contains a.png
    assert len(tagged) == 2
    assert uploads == []  # the photos didn't change: nothing to upload


def test_retag_keeps_old_tags_when_claude_fails(pg_url, tmp_path, monkeypatch, capsys):
    _items_and_outfit(tmp_path, monkeypatch)

    def tag_image(path, model):
        if path.endswith("a.png"):
            raise ValueError("No tags returned")
        tags = {"category": "shoes", "subcategory": "shoes", "item_type": "new", "colors": ["white"]}
        return tags, SimpleNamespace(input_tokens=1, output_tokens=1)

    monkeypatch.setattr(import_wardrobe, "tag_image", tag_image)

    import_wardrobe.retag_all("m")

    items, _ = _saved()
    assert items["a.png"]["tags"]["item_type"] == "old"
    assert items["b.png"]["tags"]["item_type"] == "new"
    out = capsys.readouterr().out
    assert "a.png" in out and "No tags returned" in out


def test_retag_refuses_limit_and_wardrobe(capsys):
    # --retag re-tags every stored item; "--retag --limit 5" must not quietly make 204 Claude calls.
    for extra in (["--limit", "5"], ["--wardrobe", "x"]):
        with pytest.raises(SystemExit):
            import_wardrobe.parse_args(["--retag", *extra])
        assert "--retag" in capsys.readouterr().err
    assert import_wardrobe.parse_args(["--retag"]).retag
    assert import_wardrobe.parse_args(["--limit", "5"]).limit == 5
