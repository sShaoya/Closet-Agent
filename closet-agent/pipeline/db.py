"""SQLite storage for the closet agent."""

import json
import sqlite3

from vocab import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS items (
    id              INTEGER PRIMARY KEY,
    image_path      TEXT NOT NULL UNIQUE,
    folder_category    TEXT NOT NULL,       -- ground truth from the folder tree
    folder_subcategory TEXT NOT NULL,
    category           TEXT NOT NULL,       -- what the model predicted
    subcategory        TEXT NOT NULL,
    tags            TEXT NOT NULL,          -- full JSON from the model
    created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS outfits (
    id           INTEGER PRIMARY KEY,
    photo_path   TEXT NOT NULL,
    worn_on      TEXT NOT NULL,             -- YYYY-MM-DD
    tags         TEXT,                      -- JSON
    collage_path TEXT,
    created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS outfit_items (
    outfit_id INTEGER NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
    item_id   INTEGER NOT NULL REFERENCES items(id)   ON DELETE CASCADE,
    PRIMARY KEY (outfit_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_items_category ON items(category, subcategory);
CREATE INDEX IF NOT EXISTS idx_outfits_worn_on ON outfits(worn_on);
"""


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SCHEMA)
    return conn


def item_exists(conn: sqlite3.Connection, image_path: str) -> bool:
    row = conn.execute("SELECT 1 FROM items WHERE image_path = ?", (image_path,)).fetchone()
    return row is not None


def insert_item(conn: sqlite3.Connection, image_path: str, folder_category: str, folder_subcategory: str, tags: dict) -> int:
    cur = conn.execute(
        "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (image_path, folder_category, folder_subcategory, tags["category"], tags["subcategory"], json.dumps(tags)),
    )
    conn.commit()
    return cur.lastrowid


def list_items(conn: sqlite3.Connection) -> list[dict]:
    """All wardrobe items with their tags, as plain dicts."""
    rows = conn.execute("SELECT id, image_path, category, subcategory, tags FROM items ORDER BY id").fetchall()
    return [
        {
            "id": r["id"],
            "image_path": r["image_path"],
            "category": r["category"],
            "subcategory": r["subcategory"],
            "tags": json.loads(r["tags"]),
        }
        for r in rows
    ]
