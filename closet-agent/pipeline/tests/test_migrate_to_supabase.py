"""The one-time move: a throwaway SQLite database + photo folder -> the test Postgres and a fake upload."""

import sqlite3

import db
import migrate_to_supabase
import pytest
from PIL import Image

OLD_SCHEMA = """
CREATE TABLE items (id INTEGER PRIMARY KEY, image_path TEXT NOT NULL UNIQUE, folder_category TEXT NOT NULL,
  folder_subcategory TEXT NOT NULL, category TEXT NOT NULL, subcategory TEXT NOT NULL, tags TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE outfits (id INTEGER PRIMARY KEY, photo_path TEXT NOT NULL, worn_on TEXT NOT NULL, tags TEXT,
  collage_path TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE outfit_items (outfit_id INTEGER NOT NULL, item_id INTEGER NOT NULL, PRIMARY KEY (outfit_id, item_id));
"""


@pytest.fixture
def old_data(tmp_path):
    """Items 5 and 9, outfit 3 wearing both, with their photo files."""
    data = tmp_path / "database"
    for rel in ["wardrobe/shoes/a.png", "wardrobe/upper_body/coat/b.png"]:
        (data / rel).parent.mkdir(parents=True, exist_ok=True)
        Image.new("RGBA", (3000, 1500), (0, 0, 0, 0)).save(data / rel)
    (data / "outfits").mkdir()
    (data / "outfits/o.jpg").write_bytes(b"outfit jpeg")
    (data / "outfits/o-collage.jpg").write_bytes(b"collage jpeg")
    path = data / "closet.db"
    c = sqlite3.connect(path)
    c.executescript(OLD_SCHEMA)
    tags = '{"category": "shoes"}'
    c.execute(
        "INSERT INTO items VALUES (5, 'wardrobe/shoes/a.png', 'shoes', 'shoes', 'shoes', 'shoes', ?, '2026-11-01 10:00:00')",
        (tags,),
    )
    c.execute(
        "INSERT INTO items VALUES (9, 'wardrobe/upper_body/coat/b.png', 'upper_body', 'coat', 'upper_body', 'coat', ?, "
        "'2026-11-02 10:00:00')",
        (tags,),
    )
    c.execute(
        "INSERT INTO outfits VALUES (3, 'outfits/o.jpg', '2026-11-14', '{}', 'outfits/o-collage.jpg', '2026-11-14 08:00:00')"
    )
    c.executemany("INSERT INTO outfit_items VALUES (?, ?)", [(3, 5), (3, 9)])
    c.commit()
    c.close()
    return data


class FakeUpload:
    def __init__(self):
        self.files = {}

    def __call__(self, key, data, content_type):
        self.files[key] = (content_type, data)


def test_move_copies_rows_with_their_ids_and_uploads_every_file(pg_url, old_data, capsys):
    up = FakeUpload()
    conn = db.connect()
    try:
        counts = migrate_to_supabase.migrate(old_data / "closet.db", old_data, conn, upload=up)

        assert counts == {"items": 2, "outfits": 1, "outfit_items": 2, "files": 4}
        assert [r["id"] for r in conn.execute("SELECT id FROM items ORDER BY id")] == [5, 9]
        assert conn.execute("SELECT id, worn_on, collage_path FROM outfits").fetchall() == [
            {"id": 3, "worn_on": "2026-11-14", "collage_path": "outfits/o-collage.jpg"}
        ]
        assert conn.execute("SELECT created_at FROM items WHERE id = 5").fetchone() == {"created_at": "2026-11-01 10:00:00"}
        assert conn.execute("SELECT COUNT(*)::int AS n FROM outfit_items").fetchone() == {"n": 2}
        # the id counters moved past the copied ids
        assert (
            db.insert_item(conn, "wardrobe/shoes/new.png", "shoes", "shoes", {"category": "shoes", "subcategory": "shoes"}) == 10
        )
    finally:
        conn.close()

    assert sorted(up.files) == [
        "outfits/o-collage.jpg",
        "outfits/o.jpg",
        "wardrobe/shoes/a.png",
        "wardrobe/upper_body/coat/b.png",
    ]
    assert up.files["outfits/o.jpg"] == ("image/jpeg", b"outfit jpeg")  # outfit photos as they are
    kind, data = up.files["wardrobe/shoes/a.png"]
    assert kind == "image/webp" and data[:4] == b"RIFF"  # wardrobe photos shrunk to WebP
    out = capsys.readouterr().out
    assert "items 2 → 2" in out and "outfits 1 → 1" in out and "files 4" in out


def test_move_refuses_when_the_cloud_already_has_data(pg_url, old_data):
    conn = db.connect()
    try:
        db.insert_item(conn, "wardrobe/shoes/x.png", "shoes", "shoes", {"category": "shoes", "subcategory": "shoes"})
        up = FakeUpload()
        with pytest.raises(SystemExit, match="Cloud already has data: nothing changed"):
            migrate_to_supabase.migrate(old_data / "closet.db", old_data, conn, upload=up)
        assert up.files == {}
        assert conn.execute("SELECT COUNT(*)::int AS n FROM items").fetchone() == {"n": 1}
    finally:
        conn.close()


def test_move_stops_before_writing_rows_when_a_photo_is_missing(pg_url, old_data):
    (old_data / "outfits/o.jpg").unlink()
    conn = db.connect()
    try:
        with pytest.raises(SystemExit, match="outfits/o.jpg"):
            migrate_to_supabase.migrate(old_data / "closet.db", old_data, conn, upload=FakeUpload())
        assert conn.execute("SELECT COUNT(*)::int AS n FROM items").fetchone() == {"n": 0}  # can simply run again
    finally:
        conn.close()


def test_move_never_changes_the_old_database(pg_url, old_data):
    before = (old_data / "closet.db").read_bytes()
    conn = db.connect()
    try:
        migrate_to_supabase.migrate(old_data / "closet.db", old_data, conn, upload=FakeUpload())
    finally:
        conn.close()
    assert (old_data / "closet.db").read_bytes() == before


def test_moved_rows_are_committed_and_seen_by_a_new_connection(pg_url, old_data):
    """Regression: the rows were only visible on the move's own connection and were lost when it closed."""
    conn = db.connect()
    try:
        migrate_to_supabase.migrate(old_data / "closet.db", old_data, conn, upload=FakeUpload())
    finally:
        conn.close()  # like the script's end: anything not committed is thrown away here
    other = db.connect()
    try:
        assert other.execute("SELECT COUNT(*)::int AS n FROM items").fetchone() == {"n": 2}
        assert other.execute("SELECT COUNT(*)::int AS n FROM outfit_items").fetchone() == {"n": 2}
    finally:
        other.close()
