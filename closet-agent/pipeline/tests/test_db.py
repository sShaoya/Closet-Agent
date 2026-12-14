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
    assert db.list_items(conn) == [
        {"id": item_id, "image_path": "wardrobe/shoes/a.png", "category": "shoes", "subcategory": "shoes", "tags": TAGS}
    ]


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
