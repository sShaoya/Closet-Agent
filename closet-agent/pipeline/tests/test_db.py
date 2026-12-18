import json

import db
import psycopg
import pytest


@pytest.fixture
def conn(pg_url):
    c = db.connect()  # creates the schema from schema.sql
    yield c
    c.close()


TAGS = {
    "category": "shoes",
    "subcategory": "shoes",
    "item_type": "white sneakers",
    "colors": ["white"],
    "pattern": "solid",
    "warmth": 2,
    "description": "low-top",
}


def test_insert_and_list_items(conn):
    item_id = db.insert_item(conn, "wardrobe/shoes/a.png", "shoes", "shoes", TAGS)
    assert db.item_exists(conn, "wardrobe/shoes/a.png")
    assert not db.item_exists(conn, "wardrobe/shoes/b.png")
    conn.close()  # PGlite serves one connection at a time
    with db.connect() as reader:  # a new connection: sees the item only if insert_item committed it
        saved = db.list_items(reader)
    assert saved == [
        {"id": item_id, "image_path": "wardrobe/shoes/a.png", "category": "shoes", "subcategory": "shoes", "tags": TAGS}
    ]


def test_update_item_tags_replaces_tags_only(conn):
    item_id = db.insert_item(conn, "wardrobe/shoes/a.png", "shoes", "shoes", TAGS)
    other_id = db.insert_item(conn, "wardrobe/shoes/b.png", "shoes", "shoes", TAGS)
    db.update_item_tags(conn, item_id, {**TAGS, "category": "accessories", "subcategory": "bags", "item_type": "tote"})
    conn.close()
    with db.connect() as reader:  # a new connection: sees the change only if update_item_tags committed it
        rows = {r["id"]: r for r in reader.execute("SELECT * FROM items").fetchall()}
    row = rows[item_id]
    assert row["image_path"] == "wardrobe/shoes/a.png"
    assert (row["folder_category"], row["folder_subcategory"]) == ("shoes", "shoes")  # the folder never changes
    assert (row["category"], row["subcategory"]) == ("accessories", "bags")
    assert json.loads(row["tags"])["item_type"] == "tote"
    other = rows[other_id]  # only the given item changes
    assert (other["category"], other["subcategory"]) == ("shoes", "shoes")
    assert json.loads(other["tags"])["item_type"] == "white sneakers"


def test_connect_never_prepares_statements(conn):
    # Supabase's transaction pooler can run each transaction on a different server connection, where a prepared
    # statement made earlier doesn't exist. The web app turns them off too (prepare: false).
    assert conn.prepare_threshold is None


def test_image_path_is_unique(conn):
    db.insert_item(conn, "wardrobe/shoes/a.png", "shoes", "shoes", TAGS)
    with pytest.raises(psycopg.errors.UniqueViolation):
        db.insert_item(conn, "wardrobe/shoes/a.png", "shoes", "shoes", TAGS)


def test_connect_without_database_url_says_where_to_put_it(monkeypatch, tmp_path):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(db, "CLOUD_ENV", tmp_path / "no.env.cloud")
    with pytest.raises(SystemExit, match="DATABASE_URL missing: add it to closet-agent/.env.cloud"):
        db.connect()


def test_connect_reads_database_url_from_env_cloud(pg_url, monkeypatch, tmp_path):
    monkeypatch.delenv("DATABASE_URL", raising=False)  # only .env.cloud names the (empty) test database
    env = tmp_path / ".env.cloud"
    env.write_text(f"DATABASE_URL={pg_url}\n")
    monkeypatch.setattr(db, "CLOUD_ENV", env)
    c = db.connect()
    try:
        assert db.list_items(c) == []
    finally:
        c.close()
