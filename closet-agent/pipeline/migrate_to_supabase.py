"""One-time move: copy the Mac's data (database/closet.db + photos) into the cloud (Supabase Postgres + Storage).

- Refuses if the cloud already has items or outfits (nothing is changed then).
- Uploads every file first: wardrobe photos shrunk to WebP (key = the item's image_path), outfit photos and
  collages as they are. Then copies all rows with their ids in one transaction, and moves the id counters past them.
  If anything fails, the cloud database stays empty, so the move can simply be run again.
- Reads closet.db read-only and never changes it or the photo files. Makes no Claude calls.

Usage (needs closet-agent/.env.cloud, see DEPLOY.md):
    python migrate_to_supabase.py
"""

import sqlite3
from collections.abc import Callable
from pathlib import Path

import db
from cloud_storage import shrink_wardrobe_photo, upload
from vocab import DATA_DIR

TABLES = {
    "items": ["id", "image_path", "folder_category", "folder_subcategory", "category", "subcategory", "tags", "created_at"],
    "outfits": ["id", "photo_path", "worn_on", "tags", "collage_path", "created_at"],
    "outfit_items": ["outfit_id", "item_id"],
}


def _read_old(sqlite_path: Path) -> dict[str, list[dict]]:
    old = sqlite3.connect(f"{sqlite_path.resolve().as_uri()}?mode=ro", uri=True)
    old.row_factory = sqlite3.Row
    try:
        return {t: [dict(r) for r in old.execute(f"SELECT {', '.join(cols)} FROM {t}")] for t, cols in TABLES.items()}
    finally:
        old.close()


def _files(rows: dict[str, list[dict]]) -> list[tuple[str, bool]]:
    """(key, is_wardrobe_photo) for every file the rows point to."""
    files = [(r["image_path"], True) for r in rows["items"]]
    for o in rows["outfits"]:
        files += [(o["photo_path"], False)] + ([(o["collage_path"], False)] if o["collage_path"] else [])
    return files


def migrate(sqlite_path: Path, data_dir: Path, conn, upload: Callable[[str, bytes, str], None] = upload) -> dict[str, int]:
    have = conn.execute("SELECT (SELECT COUNT(*) FROM items) + (SELECT COUNT(*) FROM outfits) AS n").fetchone()["n"]
    # That SELECT opened a transaction (psycopg's default). End it, so `conn.transaction()` below is a real transaction
    # that commits, not a savepoint inside this one that is thrown away when the connection closes.
    conn.rollback()
    if have:
        raise SystemExit("Cloud already has data: nothing changed")

    rows = _read_old(sqlite_path)
    files = _files(rows)
    missing = [key for key, _ in files if not (data_dir / key).is_file()]
    if missing:
        raise SystemExit(f"Photo files missing, nothing written to the database: {', '.join(missing)}")

    for i, (key, is_wardrobe) in enumerate(files, 1):
        path = data_dir / key
        if is_wardrobe:
            upload(key, shrink_wardrobe_photo(path), "image/webp")
        else:
            upload(key, path.read_bytes(), "image/jpeg")
        print(f"  uploaded {i}/{len(files)} {key}", flush=True)

    with conn.transaction():
        for table, cols in TABLES.items():
            sql = f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join(['%s'] * len(cols))})"
            for r in rows[table]:
                conn.execute(sql, [r[c] for c in cols])
        for table in ("items", "outfits"):  # ids were copied: next new id = highest + 1
            conn.execute(
                f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), COALESCE((SELECT MAX(id) FROM {table}), 0) + 1, false)"
            )

    written = {t: conn.execute(f"SELECT COUNT(*)::int AS n FROM {t}").fetchone()["n"] for t in TABLES}
    for t in TABLES:
        print(f"{t} {len(rows[t])} → {written[t]}")
    print(f"files {len(files)}")
    return {**written, "files": len(files)}


if __name__ == "__main__":
    conn = db.connect()
    try:
        migrate(DATA_DIR / "closet.db", DATA_DIR, conn)
    finally:
        conn.close()
