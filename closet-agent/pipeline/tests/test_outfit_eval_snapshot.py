"""The outfit eval's wardrobe snapshot: items and their photos copied from the database and storage to local files.
A throwaway PGlite database and a fake download: no cloud."""

import json

import db
from outfit_eval_snapshot import snapshot

TAGS = {"category": "lower_body", "subcategory": "jeans", "colors": ["black"], "item_type": "jeans"}


def test_snapshot_writes_items_and_one_photo_per_item(pg_url, tmp_path):
    with db.connect() as conn:
        a = db.insert_item(conn, "a.png", TAGS)
        b = db.insert_item(conn, "b.jpg", {**TAGS, "colors": ["blue"]})
        asked = []

        def download(key):
            asked.append(key)
            return f"bytes of {key}".encode()

        counts = snapshot(conn, download, tmp_path / "snap")

    assert counts == {"items": 2, "photos": 2}
    assert sorted(asked) == ["wardrobe/a.png", "wardrobe/b.jpg"]
    # read back from disk, not from what snapshot returned
    items = json.loads((tmp_path / "snap" / "items.json").read_text())
    assert [(i["id"], i["name"], i["tags"]["colors"]) for i in items] == [(a, "a.png", ["black"]), (b, "b.jpg", ["blue"])]
    assert set(items[0]) == {"id", "name", "category", "subcategory", "tags"}
    assert (tmp_path / "snap" / "wardrobe" / "b.jpg").read_bytes() == b"bytes of wardrobe/b.jpg"


def test_snapshot_replaces_an_old_snapshot_without_leftover_photos(pg_url, tmp_path):
    old = tmp_path / "snap" / "wardrobe"
    old.mkdir(parents=True)
    (old / "gone.png").write_bytes(b"old")
    with db.connect() as conn:
        db.insert_item(conn, "a.png", TAGS)
        snapshot(conn, lambda key: b"x", tmp_path / "snap")
    assert sorted(p.name for p in old.iterdir()) == ["a.png"]
