import sqlite3

import db
import pytest


@pytest.fixture
def conn():
    c = sqlite3.connect(":memory:")
    c.row_factory = sqlite3.Row
    c.executescript(db.SCHEMA)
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
    with pytest.raises(sqlite3.IntegrityError):
        db.insert_item(conn, "wardrobe/shoes/a.png", "shoes", "shoes", TAGS)
