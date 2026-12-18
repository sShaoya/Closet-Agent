"""Postgres storage for the closet agent: Supabase in the cloud (the only copy of the data).

The connection string is DATABASE_URL, read from the environment or from closet-agent/.env.cloud.
The schema is schema.sql (shared with the web app and its tests).
"""

import json
import os
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row
from vocab import CLOUD_ENV

SCHEMA_FILE = Path(__file__).resolve().parent / "schema.sql"


def connect() -> psycopg.Connection:
    load_dotenv(CLOUD_ENV)  # never overrides a DATABASE_URL already set (tests set their own)
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("DATABASE_URL missing: add it to closet-agent/.env.cloud (see DEPLOY.md)")
    # prepare_threshold=None: no prepared statements. Supabase's transaction pooler (port 6543) may run each
    # transaction on a different server connection, where one prepared earlier doesn't exist (web: prepare: false).
    conn = psycopg.connect(url, row_factory=dict_row, prepare_threshold=None)
    conn.execute(SCHEMA_FILE.read_text())
    conn.commit()
    return conn


def item_exists(conn: psycopg.Connection, image_path: str) -> bool:
    row = conn.execute("SELECT 1 FROM items WHERE image_path = %s", (image_path,)).fetchone()
    return row is not None


def insert_item(conn: psycopg.Connection, image_path: str, folder_category: str, folder_subcategory: str, tags: dict) -> int:
    row = conn.execute(
        "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags) "
        "VALUES (%s, %s, %s, %s, %s, %s) RETURNING id",
        (image_path, folder_category, folder_subcategory, tags["category"], tags["subcategory"], json.dumps(tags)),
    ).fetchone()
    conn.commit()
    return row["id"]


def update_item_tags(conn: psycopg.Connection, item_id: int, tags: dict) -> None:
    """Replace one item's tags (and the predicted category/subcategory). Its id, photo and folder stay, so the
    outfits it belongs to keep it."""
    conn.execute(
        "UPDATE items SET category = %s, subcategory = %s, tags = %s WHERE id = %s",
        (tags["category"], tags["subcategory"], json.dumps(tags), item_id),
    )
    conn.commit()


def list_items(conn: psycopg.Connection) -> list[dict]:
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
