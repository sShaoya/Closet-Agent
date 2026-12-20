"""One-off: move from photo folders to one flat wardrobe folder (OpenSpec flat-wardrobe).

Order ("add, switch, then remove"), so the app in use always finds what it reads:
  add     copy each item's photo to its new cloud key wardrobe/<name> and fill items.name.
          The old path, the old cloud photos and the old columns stay: the deployed app still uses them.
  mac     move the Mac photos into the flat folder; re-key the hand labels and saved eval answers by file name.
  (deploy the new app, which reads `name`, and check it on the phone)
  remove  delete the old cloud photos and drop image_path, folder_category, folder_subcategory.

Every step is a dry run unless --apply is given. 0 Claude calls.
Run:  ../.venv/bin/python flatten_wardrobe.py add [--apply]
"""

import argparse
import json
import sys
from collections import Counter
from collections.abc import Callable
from pathlib import Path

import cloud_storage
import db
import psycopg
from vocab import DATA_DIR, IMAGE_EXTS

Upload = Callable[[str, bytes, str], None]
ListKeys = Callable[[str], list[str]]


def _old_rows(conn: psycopg.Connection) -> list[dict]:
    return conn.execute("SELECT id, image_path FROM items ORDER BY id").fetchall()


def _names(rows: list[dict]) -> dict[int, str]:
    """Item id -> file name. Stops before any change if two photos share a name (one would overwrite the other)."""
    names = {r["id"]: Path(r["image_path"]).name for r in rows}
    twice = sorted(n for n, k in Counter(names.values()).items() if k > 1)
    if twice:
        raise SystemExit(f"Two or more photos share a name: {', '.join(twice)}. Rename one first; nothing changed.")
    return names


def _photo(data_dir: Path, row: dict, name: str) -> Path:
    """The Mac photo: still in its old folder, or already in the flat folder (if the mac step ran first)."""
    old = data_dir / row["image_path"]
    return old if old.exists() else data_dir / "wardrobe" / name


def add(conn: psycopg.Connection, upload: Upload, list_keys: ListKeys, data_dir: Path, dry_run: bool = True) -> dict:
    """Copy every item's photo to wardrobe/<name> and fill items.name; the old columns stop being required, so the
    new import can insert rows. Nothing old is changed or deleted. Checks afterwards that every row has a name and
    every new key exists in the cloud."""
    rows = _old_rows(conn)
    names = _names(rows)
    report = {"items": len(rows), "to_upload": len(rows)}
    if dry_run:
        return report
    conn.execute("ALTER TABLE items ADD COLUMN IF NOT EXISTS name TEXT UNIQUE")
    for col in ("image_path", "folder_category", "folder_subcategory"):
        conn.execute(f"ALTER TABLE items ALTER COLUMN {col} DROP NOT NULL")
    conn.commit()
    for r in rows:  # all of them, also on a re-run: an upload under the same key just replaces it
        name = names[r["id"]]
        upload(cloud_storage.wardrobe_key(name), cloud_storage.shrink_wardrobe_photo(_photo(data_dir, r, name)), "image/webp")
        conn.execute("UPDATE items SET name = %s WHERE id = %s", (name, r["id"]))
        conn.commit()  # one item at a time: a stop halfway keeps what was done
    # Check: every row has its name, and every new key is in the cloud.
    unnamed = conn.execute("SELECT count(*) AS n FROM items WHERE name IS NULL").fetchone()["n"]
    missing = sorted(set(map(cloud_storage.wardrobe_key, names.values())) - set(list_keys(cloud_storage.WARDROBE_PREFIX)))
    if unnamed or missing:
        raise SystemExit(f"add is not complete: {unnamed} item(s) without a name; missing in the cloud: {missing}")
    return {**report, "uploaded": len(rows)}


def _rekeyed(path: Path) -> tuple[dict, dict]:
    """A JSON file keyed by old photo paths, and the same entries keyed by file name."""
    old = json.loads(path.read_text())
    new = {Path(k).name: v for k, v in old.items()}
    if len(new) != len(old):
        raise SystemExit(f"{path.name}: two entries share a file name; nothing changed.")
    return old, new


def mac(data_dir: Path, label_files: list[Path], dry_run: bool = True) -> dict:
    """Move every photo from the old subfolders into the flat wardrobe/ folder and re-key the hand labels and saved
    eval answers by file name (same values). Checks everything before changing anything; checks the counts after."""
    wardrobe = data_dir / "wardrobe"
    photos = sorted(p for p in wardrobe.rglob("*") if p.suffix.lower() in IMAGE_EXTS)
    twice = sorted(n for n, k in Counter(p.name for p in photos).items() if k > 1)
    if twice:
        raise SystemExit(f"Two or more photos share a name: {', '.join(twice)}. Rename one first; nothing changed.")
    others = sorted(
        str(p.relative_to(wardrobe))
        for p in wardrobe.rglob("*")
        if p.is_file() and p.parent != wardrobe and p.suffix.lower() not in IMAGE_EXTS and p.name != ".DS_Store"
    )
    if others:  # they would stay behind in the subfolders and stop the move halfway
        raise SystemExit(f"Not photos, in subfolders: {', '.join(others)}. Move them out first; nothing changed.")
    rekeyed = {f: _rekeyed(f) for f in label_files}  # all files checked before anything moves
    report = {"photos": len(photos), "to_move": sum(p.parent != wardrobe for p in photos)}
    if dry_run:
        return report
    for f, (_, new) in rekeyed.items():
        tmp = f.with_suffix(".tmp")
        tmp.write_text(json.dumps(new, indent=2, ensure_ascii=False) + "\n")
        tmp.replace(f)  # a failed write never leaves half a file
    for p in photos:
        if p.parent != wardrobe:
            p.rename(wardrobe / p.name)
    for d in sorted((d for d in wardrobe.rglob("*") if d.is_dir()), key=lambda d: len(d.parts), reverse=True):
        (d / ".DS_Store").unlink(missing_ok=True)  # Finder's hidden file, the only thing such folders may hold
        d.rmdir()  # fails if anything else is left in it: nothing is deleted silently
    after = sorted(wardrobe.iterdir())
    if len([p for p in after if p.suffix.lower() in IMAGE_EXTS]) != len(photos):
        raise SystemExit("mac: the number of photos changed; check the backup")
    for f, (old, _) in rekeyed.items():
        if sorted(json.loads(f.read_text()).values(), key=json.dumps) != sorted(old.values(), key=json.dumps):
            raise SystemExit(f"mac: {f.name} changed in more than its keys; check the backup")
    return report


def remove(conn: psycopg.Connection, delete: Callable[[str], None], list_keys: ListKeys, dry_run: bool = True) -> dict:
    """The last step, after the new app is deployed and checked: delete the old cloud photos, then drop image_path,
    folder_category and folder_subcategory. Refuses while any item has no name or any new photo is missing."""
    rows = conn.execute("SELECT id, image_path, name FROM items ORDER BY id").fetchall()
    unnamed = [r["id"] for r in rows if not r["name"]]
    if unnamed:
        raise SystemExit(f"remove refused: item(s) {unnamed} have no name yet; run add again. Nothing changed.")
    new_keys = {cloud_storage.wardrobe_key(r["name"]) for r in rows}
    missing = sorted(new_keys - set(list_keys(cloud_storage.WARDROBE_PREFIX)))
    if missing:
        raise SystemExit(f"remove refused: missing in the cloud: {missing}. Nothing changed.")
    # An old path can already be a new key (a photo that was never in a subfolder): that one stays.
    old_keys = sorted({r["image_path"] for r in rows if r["image_path"]} - new_keys)
    report = {"items": len(rows), "to_delete": len(old_keys)}
    if dry_run:
        return report
    for key in old_keys:  # photos first: once the column is gone, nothing remembers their keys
        delete(key)
    conn.execute("ALTER TABLE items DROP COLUMN image_path, DROP COLUMN folder_category, DROP COLUMN folder_subcategory")
    conn.execute("ALTER TABLE items ALTER COLUMN name SET NOT NULL")
    conn.commit()
    return {**report, "deleted": len(old_keys)}


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("step", choices=["add", "mac", "remove"])
    ap.add_argument("--apply", action="store_true", help="really change things (default: dry run)")
    args = ap.parse_args(argv)
    dry = not args.apply
    if args.step == "mac":
        here = Path(__file__).resolve().parent
        report = mac(DATA_DIR, [here / "manual_labels.json", here / "eval_runs" / "claude-haiku-5-5.json"], dry_run=dry)
    else:
        with db.connect() as conn:
            if args.step == "add":
                report = add(conn, cloud_storage.upload, cloud_storage.list_keys, DATA_DIR, dry_run=dry)
            else:
                report = remove(conn, cloud_storage.remove, cloud_storage.list_keys, dry_run=dry)
    print(("Done: " if args.apply else "Dry run, nothing changed: ") + str(report))


if __name__ == "__main__":
    main(sys.argv[1:])
