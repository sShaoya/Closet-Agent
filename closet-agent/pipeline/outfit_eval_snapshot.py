"""Copy the wardrobe (items and their photos) from the cloud into local files, for the outfit eval.

Every eval run then sees the same wardrobe, and the eval needs no cloud keys (so it can't write to the cloud).
Changes no data: one SELECT and one GET per photo (db.connect() also runs the schema setup, which only creates
what is missing). 0 Claude calls.

    python outfit_eval_snapshot.py   # -> database/outfit_eval/wardrobe-snapshot/ (items.json + wardrobe/<name>)

Run it again on purpose after the wardrobe changes; it replaces the old snapshot.
"""

import json
import shutil
from collections.abc import Callable
from pathlib import Path

import cloud_storage
import db
import psycopg
from vocab import DATA_DIR

OUT_DIR = DATA_DIR / "outfit_eval" / "wardrobe-snapshot"


def snapshot(conn: psycopg.Connection, download: Callable[[str], bytes], out_dir: Path) -> dict[str, int]:
    """Writes out_dir/items.json (id, name, category, subcategory, tags) and out_dir/wardrobe/<name> per item.

    Built in a new folder first: if a download fails, the old snapshot stays as it was."""
    items = db.list_items(conn)
    new_dir = out_dir.with_name(out_dir.name + ".new")
    if new_dir.exists():
        shutil.rmtree(new_dir)  # left over from a failed earlier run
    (new_dir / "wardrobe").mkdir(parents=True)
    for item in items:
        (new_dir / "wardrobe" / item["name"]).write_bytes(download(cloud_storage.wardrobe_key(item["name"])))
    (new_dir / "items.json").write_text(json.dumps(items, indent=2, ensure_ascii=False) + "\n")
    if out_dir.exists():
        shutil.rmtree(out_dir)
    new_dir.rename(out_dir)
    return {"items": len(items), "photos": len(items)}


if __name__ == "__main__":
    with db.connect() as conn:
        counts = snapshot(conn, cloud_storage.download, OUT_DIR)
    print(f"{counts['items']} items, {counts['photos']} photos -> {OUT_DIR}")
