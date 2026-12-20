"""The import from the flat wardrobe folder: each new photo is uploaded, tagged, then stored, known by its file name.
Claude and the upload are faked; the database is the test Postgres (never the cloud)."""

import json
from types import SimpleNamespace

import db
import import_wardrobe
import pytest
from PIL import Image

OLD = {"category": "shoes", "subcategory": "boots", "item_type": "old", "colors": ["white"]}


def _wardrobe(tmp_path, names):
    """A flat wardrobe folder with these photos, each a different size, so each has its own checksum."""
    root = tmp_path / "wardrobe"
    root.mkdir()
    for i, n in enumerate(names):
        Image.new("RGB", (40 + i, 40), "white").save(root / n)
    return root


def _tagger(monkeypatch, item_type="new", fail_on=None):
    calls = []

    def tag_image(path, model):
        calls.append(path)
        if fail_on and path.endswith(fail_on):
            raise ValueError("No tags returned")
        tags = {"category": "shoes", "subcategory": "boots", "item_type": item_type, "colors": ["white"]}
        return tags, SimpleNamespace(input_tokens=1, output_tokens=1)

    monkeypatch.setattr(import_wardrobe, "tag_image", tag_image)
    return calls


def _uploads(monkeypatch, fail_on=None):
    calls = []

    def upload(key, data, content_type):
        calls.append(key)
        if fail_on and key.endswith(fail_on):
            raise import_wardrobe.UploadError("500 boom")

    monkeypatch.setattr(import_wardrobe, "upload", upload)
    return calls


def _run(root, tmp_path, limit=None):
    import_wardrobe.import_all(root, limit=limit, model="m", labels_path=tmp_path / "labels.json")


def _rows():
    """Every item row by name, through a new connection."""
    with db.connect() as c:
        return {r["name"]: r for r in c.execute("SELECT id, name, checksum, tags FROM items").fetchall()}


def _links():
    with db.connect() as c:
        return [(r["outfit_id"], r["item_id"]) for r in c.execute("SELECT * FROM outfit_items").fetchall()]


def _stored_with_outfit(root):
    """a.png and b.png stored (item_type "old", checksums filled in); an outfit containing a.png."""
    with db.connect() as c:
        a = db.insert_item(c, "a.png", OLD, checksum=db.checksum_of(root / "a.png"))
        db.insert_item(c, "b.png", OLD, checksum=db.checksum_of(root / "b.png"))
        outfit = c.execute("INSERT INTO outfits (photo_path, worn_on) VALUES ('outfits/x.jpg', '2026-12-17') RETURNING id")
        outfit = outfit.fetchone()["id"]
        c.execute("INSERT INTO outfit_items (outfit_id, item_id) VALUES (%s, %s)", (outfit, a))
        c.commit()
    return a, outfit


# ---------- new photos ----------


def test_new_photo_is_uploaded_to_its_flat_key_and_stored_by_name(pg_url, tmp_path, monkeypatch):
    root = _wardrobe(tmp_path, ["a.png"])
    tagged, uploads = _tagger(monkeypatch), _uploads(monkeypatch)
    _run(root, tmp_path)
    assert uploads == ["wardrobe/a.png"] and len(tagged) == 1
    assert _rows()["a.png"]["checksum"] == db.checksum_of(root / "a.png")


def test_upload_failure_stores_no_item_and_the_import_goes_on(pg_url, tmp_path, monkeypatch, capsys):
    root = _wardrobe(tmp_path, ["a.png", "b.png"])
    tagged, uploads = _tagger(monkeypatch), _uploads(monkeypatch, fail_on="a.png")
    _run(root, tmp_path)
    assert set(_rows()) == {"b.png"}
    assert [p.rsplit("/", 1)[-1] for p in tagged] == ["b.png"]  # upload first: no Claude call wasted on a.png
    assert uploads == ["wardrobe/a.png", "wardrobe/b.png"]
    assert "upload failed" in capsys.readouterr().out


def test_a_photo_whose_upload_failed_is_tried_again_next_time(pg_url, tmp_path, monkeypatch):
    root = _wardrobe(tmp_path, ["a.png"])
    _tagger(monkeypatch)
    _uploads(monkeypatch, fail_on="a.png")
    _run(root, tmp_path)
    _uploads(monkeypatch)
    _run(root, tmp_path)
    assert set(_rows()) == {"a.png"}


def test_second_run_uploads_and_tags_nothing(pg_url, tmp_path, monkeypatch):
    root = _wardrobe(tmp_path, ["a.png", "b.png"])
    tagged, uploads = _tagger(monkeypatch), _uploads(monkeypatch)
    _run(root, tmp_path)
    before = _rows()
    tagged.clear()
    uploads.clear()
    _run(root, tmp_path)
    assert tagged == [] and uploads == [] and _rows() == before


def test_photo_without_a_label_is_imported(pg_url, tmp_path, monkeypatch):
    root = _wardrobe(tmp_path, ["a.png"])
    (tmp_path / "labels.json").write_text("{}")  # no labels at all
    _tagger(monkeypatch)
    _uploads(monkeypatch)
    _run(root, tmp_path)
    assert set(_rows()) == {"a.png"}


# ---------- folders don't exist ----------


def test_photo_in_a_subfolder_is_skipped_with_a_warning(pg_url, tmp_path, monkeypatch, capsys):
    root = _wardrobe(tmp_path, ["a.png"])
    (root / "old").mkdir()
    for i, n in enumerate(["v1.png", "v2.png"]):
        Image.new("RGB", (50 + i, 50), "black").save(root / "old" / n)
    tagged, uploads = _tagger(monkeypatch), _uploads(monkeypatch)
    _run(root, tmp_path)
    assert uploads == ["wardrobe/a.png"] and len(tagged) == 1
    assert set(_rows()) == {"a.png"}
    assert "old/ is a subfolder: 2 photos skipped" in capsys.readouterr().out


# ---------- photos that changed ----------


def test_empty_checksum_is_uploaded_once_without_tagging(pg_url, tmp_path, monkeypatch):
    root = _wardrobe(tmp_path, ["a.png"])
    with db.connect() as c:
        item = db.insert_item(c, "a.png", OLD)  # stored before checksums existed
    tagged, uploads = _tagger(monkeypatch), _uploads(monkeypatch)
    _run(root, tmp_path)
    row = _rows()["a.png"]
    assert tagged == [] and uploads == ["wardrobe/a.png"]
    assert row["id"] == item and row["checksum"] == db.checksum_of(root / "a.png")
    assert json.loads(row["tags"]) == OLD


def test_replaced_photo_keeps_id_and_outfits(pg_url, tmp_path, monkeypatch):
    root = _wardrobe(tmp_path, ["a.png", "b.png"])
    a, outfit = _stored_with_outfit(root)
    Image.new("RGB", (60, 30), "navy").save(root / "a.png")  # a new photo under the same name
    tagged, uploads = _tagger(monkeypatch), _uploads(monkeypatch)
    _run(root, tmp_path)
    rows = _rows()
    assert uploads == ["wardrobe/a.png"] and len(tagged) == 1
    assert len(rows) == 2 and rows["a.png"]["id"] == a  # updated, not a second item
    assert json.loads(rows["a.png"]["tags"])["item_type"] == "new"
    assert json.loads(rows["b.png"]["tags"])["item_type"] == "old"
    assert rows["a.png"]["checksum"] == db.checksum_of(root / "a.png")
    assert _links() == [(outfit, a)]


def test_replaced_photo_tagging_fails_keeps_old_checksum(pg_url, tmp_path, monkeypatch, capsys):
    root = _wardrobe(tmp_path, ["a.png", "b.png"])
    _stored_with_outfit(root)
    before = _rows()["a.png"]
    Image.new("RGB", (60, 30), "navy").save(root / "a.png")
    _uploads(monkeypatch)
    _tagger(monkeypatch, fail_on="a.png")
    _run(root, tmp_path)
    assert _rows()["a.png"] == before
    assert "No tags returned" in capsys.readouterr().out
    tagged = _tagger(monkeypatch)
    _run(root, tmp_path)
    assert len(tagged) == 1  # tried again next run
    assert _rows()["a.png"]["checksum"] == db.checksum_of(root / "a.png")


def test_replaced_photo_upload_fails_changes_nothing(pg_url, tmp_path, monkeypatch):
    root = _wardrobe(tmp_path, ["a.png", "b.png"])
    _stored_with_outfit(root)
    before = _rows()
    Image.new("RGB", (60, 30), "navy").save(root / "a.png")
    tagged = _tagger(monkeypatch)
    _uploads(monkeypatch, fail_on="a.png")
    _run(root, tmp_path)
    assert tagged == [] and _rows() == before


def test_renamed_photo_is_skipped_with_a_warning(pg_url, tmp_path, monkeypatch, capsys):
    root = _wardrobe(tmp_path, ["a.png", "b.png"])
    a, _ = _stored_with_outfit(root)
    before = _rows()
    (root / "a.png").rename(root / "coat.png")  # same photo, new name
    tagged, uploads = _tagger(monkeypatch), _uploads(monkeypatch)
    _run(root, tmp_path)
    assert tagged == [] and uploads == [] and _rows() == before
    assert f"coat.png looks like item {a}" in capsys.readouterr().out


def test_missing_photo_warns_only(pg_url, tmp_path, monkeypatch, capsys):
    root = _wardrobe(tmp_path, ["a.png", "b.png"])
    _stored_with_outfit(root)
    b = _rows()["b.png"]
    (root / "b.png").unlink()
    _uploads(monkeypatch)
    _run(root, tmp_path)
    assert _rows()["b.png"] == b  # the item stays in the cloud
    assert f"item {b['id']} (b.png): photo not on the Mac" in capsys.readouterr().out


# ---------- the report: Claude vs. your labels ----------


def test_report_compares_with_your_labels_and_counts_unlabeled_photos():
    items = [
        {"name": "a.png", "category": "shoes", "subcategory": "boots"},
        {"name": "b.png", "category": "shoes", "subcategory": "sneaker"},
        {"name": "c.png", "category": "dress", "subcategory": "dress"},
    ]
    labels = {
        "a.png": {"category": "shoes", "subcategory": "boots"},
        "b.png": {"category": "shoes", "subcategory": "boots"},
    }
    lines = import_wardrobe.report_lines(items, labels)
    assert "Category vs. your labels:    2/2 = 100.0%" in lines
    assert "Subcategory vs. your labels: 1/2 = 50.0%" in lines
    assert any("shoes/boots → shoes/sneaker" in line and "b.png" in line for line in lines)
    assert lines[-1].startswith("1 photo have no label yet")


# ---------- re-tag ----------


def test_retag_updates_every_item_and_keeps_outfits(pg_url, tmp_path, monkeypatch):
    root = _wardrobe(tmp_path, ["a.png", "b.png"])
    a, outfit = _stored_with_outfit(root)
    ids_before = {n: r["id"] for n, r in _rows().items()}
    tagged, uploads = _tagger(monkeypatch), _uploads(monkeypatch)
    import_wardrobe.retag_all("m", root)
    rows = _rows()
    assert {n: r["id"] for n, r in rows.items()} == ids_before
    assert {json.loads(r["tags"])["item_type"] for r in rows.values()} == {"new"}
    assert _links() == [(outfit, a)] and len(tagged) == 2 and uploads == []


def test_retag_keeps_old_tags_when_claude_fails(pg_url, tmp_path, monkeypatch, capsys):
    root = _wardrobe(tmp_path, ["a.png", "b.png"])
    _stored_with_outfit(root)
    _tagger(monkeypatch, fail_on="a.png")
    import_wardrobe.retag_all("m", root)
    rows = _rows()
    assert json.loads(rows["a.png"]["tags"])["item_type"] == "old"
    assert json.loads(rows["b.png"]["tags"])["item_type"] == "new"
    out = capsys.readouterr().out
    assert "a.png" in out and "No tags returned" in out


def test_retag_refuses_limit_and_wardrobe(capsys):
    # --retag re-tags every stored item; "--retag --limit 5" must not quietly make 224 Claude calls.
    for extra in (["--limit", "5"], ["--wardrobe", "x"]):
        with pytest.raises(SystemExit):
            import_wardrobe.parse_args(["--retag", *extra])
