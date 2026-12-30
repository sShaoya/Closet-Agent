"""Back up the cloud data to this Mac, and restore a backup into an empty database.

Supabase holds the only live copy and its Free plan has no automatic backups (OpenSpec cloud-backup).
A backup in ~/closet-backups/ is:
  data-YYYY-MM-DD-HHMMSS.json   every row of the 3 tables, one new file per run
  outfits/                      the outfit photos and collages (only new ones are downloaded)
After a complete backup, data files older than 90 days are deleted, except the newest of them. Photos are never deleted. Clothes photos aren't copied: the originals are in database/wardrobe/.

Back up (only reads from the cloud):   ../.venv/bin/python backup_cloud.py
Restore (only into an empty database): ../.venv/bin/python backup_cloud.py restore <data file>
Back up every day by itself:           ../.venv/bin/python backup_cloud.py schedule   (once per Mac)
0 Claude calls.
"""

import argparse
import json
import os
import plistlib
import subprocess
import sys
import time
from collections.abc import Callable
from datetime import datetime, timedelta
from http.client import HTTPException
from pathlib import Path

import cloud_storage
import db
import psycopg
from psycopg import sql
from vocab import WARDROBE_DIR

BACKUP_DIR = Path.home() / "closet-backups"
DATA_FILE = "data-%Y-%m-%d-%H%M%S.json"
KEEP_DAYS = 90  # how far back you can go after a mistake in the data
TABLES = ("items", "outfits", "outfit_items")  # in insert order: outfit_items points at the other two
OUTFITS_PREFIX = "outfits"  # list_keys leaves out its drafts/ folder: drafts expire after a day

# The daily run is a macOS launchd job. If the Mac sleeps at that time, launchd runs it when the Mac wakes up; if the
# Mac is off, that day is skipped.
JOB_NAME = "closet-agent.backup"
JOB_FILE = Path.home() / "Library" / "LaunchAgents" / f"{JOB_NAME}.plist"
JOB_TIME = {"Hour": 21, "Minute": 0}
MESSAGE_SECONDS = 12 * 60 * 60
ATTEMPTS, WAIT_SECONDS = 3, 60  # just after waking up, the Mac may have no Wi-Fi yet

# No network, a timeout, a connection that drops halfway (HTTPException isn't an OSError), or the cloud refuses.
DOWNLOAD_ERRORS = (cloud_storage.UploadError, HTTPException, OSError)

ListKeys = Callable[[str], list[str]]
Download = Callable[[str], bytes]
Upload = Callable[[str, bytes, str], None]


def _outfit_photo_keys(data: dict[str, list[dict]]) -> list[str]:
    return [key for o in data["outfits"] for key in (o["photo_path"], o["collage_path"]) if key]


def _write_whole(path: Path, content: bytes) -> None:
    """Write under a .part name, then rename: a file with its real name is always complete."""
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".part")
    part.write_bytes(content)
    part.rename(path)


def _delete_old_data_files(folder: Path, now: datetime) -> int:
    """Delete data files made more than KEEP_DAYS ago (by the date in the name), except the newest of them: after a long
    gap without backups it may be the only copy from before a mistake. Returns how many were deleted."""
    old = []
    for path in folder.glob("data-*.json"):
        try:
            made = datetime.strptime(path.name, DATA_FILE)
        except ValueError:
            continue
        if made.strftime(DATA_FILE) == path.name and made < now - timedelta(days=KEEP_DAYS):  # only names this script gives
            old.append((made, path))
    to_delete = sorted(old)[:-1]
    for _, path in to_delete:
        path.unlink()
    return len(to_delete)


def backup(conn: psycopg.Connection, folder: Path, list_keys: ListKeys, download: Download, now: datetime) -> dict:
    """Save all rows in a new data file, then download the outfit photos that aren't in the folder yet.

    Rows are read before photos are listed: the app saves a photo before its row, so every row read here already has
    its photo in the cloud. "problems" names what is missing from the copy; empty means complete."""
    file = folder / now.strftime(DATA_FILE)
    if file.exists():
        raise FileExistsError(file)
    data = {t: conn.execute(sql.SQL("SELECT * FROM {} ORDER BY 1, 2").format(sql.Identifier(t))).fetchall() for t in TABLES}
    _write_whole(file, json.dumps(data, ensure_ascii=False, indent=1).encode())

    failed: dict[str, str] = {}  # photo key -> why it isn't in the folder
    new_files = 0
    for key in list_keys(OUTFITS_PREFIX):
        if (folder / key).exists():
            continue
        try:
            _write_whole(folder / key, download(key))
            new_files += 1
        except DOWNLOAD_ERRORS as e:
            failed[key] = str(e)
    photos = _outfit_photo_keys(data)
    for key in photos:
        if not (folder / key).exists():
            failed.setdefault(key, "not in the cloud")
    deleted = 0 if failed else _delete_old_data_files(folder, now)  # only when the new copy is complete
    return {
        "file": file,
        "items": len(data["items"]),
        "outfits": len(data["outfits"]),
        "photos": sum((folder / key).exists() for key in photos),
        "new_files": new_files,
        "deleted": deleted,
        "problems": [f"{key}: {why}" for key, why in failed.items()],
    }


def restore(conn: psycopg.Connection, file: Path, wardrobe_dir: Path, upload: Upload) -> dict:
    """Fill an empty database and the photo storage from a data file; rows keep their ids.

    Photos go first: if an upload fails, the tables are still empty and the command can run again. A photo that isn't
    on the Mac is named in "problems", and the rest is restored."""
    for t in TABLES:
        if conn.execute(sql.SQL("SELECT 1 FROM {} LIMIT 1").format(sql.Identifier(t))).fetchone():
            raise SystemExit(f"The database is not empty ({t} has rows). Nothing changed.")
    data = json.loads(file.read_text())
    if data["outfits"] and not (file.parent / OUTFITS_PREFIX).is_dir():
        raise SystemExit(f"No {OUTFITS_PREFIX}/ folder with the photos next to {file}. Nothing changed.")

    problems, photos = [], 0
    for key in _outfit_photo_keys(data):
        if (file.parent / key).exists():
            upload(key, (file.parent / key).read_bytes(), "image/jpeg")
            photos += 1
        else:
            problems.append(f"{key}: not in {file.parent}")
    for item in data["items"]:
        key, original = cloud_storage.wardrobe_key(item["name"]), wardrobe_dir / item["name"]
        if original.exists():
            upload(key, cloud_storage.shrink_wardrobe_photo(original), "image/webp")
            photos += 1
        else:
            problems.append(f"{key}: not in {wardrobe_dir}")

    for t in TABLES:
        for row in data[t]:
            conn.execute(
                sql.SQL("INSERT INTO {} ({}) VALUES ({})").format(
                    sql.Identifier(t),
                    sql.SQL(", ").join(map(sql.Identifier, row)),
                    sql.SQL(", ").join(sql.Placeholder() * len(row)),
                ),
                list(row.values()),
            )
    for t in ("items", "outfits"):  # inserting an id doesn't move the counter: without this, the next new row reuses id 1
        if data[t]:
            conn.execute("SELECT setval(pg_get_serial_sequence(%s, 'id'), %s)", (t, max(r["id"] for r in data[t])))
    conn.commit()
    return {"items": len(data["items"]), "outfits": len(data["outfits"]), "photos": photos, "problems": problems}


def _report_problems(problems: list[str]) -> int:
    """The exit code: 1 if something is missing."""
    if not problems:
        return 0
    print("NOT COMPLETE. Missing:")
    for p in problems:
        print(f"  {p}")
    return 1


def _run_backup() -> int:
    with db.connect_read_only() as conn:
        report = backup(conn, BACKUP_DIR, cloud_storage.list_keys, cloud_storage.download, datetime.now())
    print(f"Saved {report['file']}")
    print(
        f"{report['outfits']} outfits, {report['items']} clothes, {report['photos']} outfit photos and collages "
        f"({report['new_files']} new files downloaded)."
    )
    if report["deleted"]:
        print(f"Deleted {report['deleted']} data files older than {KEEP_DAYS} days.")
    return _report_problems(report["problems"])


def _run_restore(file: Path) -> int:
    with db.connect() as conn:
        report = restore(conn, file, WARDROBE_DIR, cloud_storage.upload)
    print(f"Restored {report['outfits']} outfits, {report['items']} clothes and {report['photos']} photos.")
    return _report_problems(report["problems"])


def _notify(message: str) -> None:
    """A window that stays until you click OK (at most 12 hours, so it's gone before the next daily run). Not a macOS
    notification: a Focus mode hides those."""
    script = f'display dialog "{message}" with title "Closet Agent" buttons {{"OK"}} with icon caution giving up after {MESSAGE_SECONDS}'
    subprocess.run(["osascript", "-e", script], check=False)


def _try_backup() -> bool:
    try:
        return _run_backup() == 0
    except (*DOWNLOAD_ERRORS, psycopg.Error, SystemExit) as e:  # psycopg.Error: e.g. the project is paused
        print(f"failed: {e!r}")
        return False


def _run_scheduled() -> int:
    """The daily run: nobody reads its output, so any failure, also an unexpected one, shows a message."""
    saved = False
    try:
        for attempt in range(1, ATTEMPTS + 1):
            print(f"{datetime.now():%Y-%m-%d %H:%M:%S} attempt {attempt}")
            saved = _try_backup()
            if saved:
                break
            if attempt < ATTEMPTS:
                time.sleep(WAIT_SECONDS)
    finally:
        if not saved:
            _notify("The backup failed. See closet-backups/backup.log in your home folder.")
    return 0 if saved else 1


def _schedule() -> int:
    """Install (or replace) the daily job."""
    log = str(BACKUP_DIR / "backup.log")
    job = {
        "Label": JOB_NAME,
        "ProgramArguments": [sys.executable, "-u", str(Path(__file__).resolve()), "scheduled"],
        "StartCalendarInterval": JOB_TIME,
        "StandardOutPath": log,
        "StandardErrorPath": log,
    }
    BACKUP_DIR.mkdir(exist_ok=True)
    JOB_FILE.parent.mkdir(parents=True, exist_ok=True)
    JOB_FILE.write_bytes(plistlib.dumps(job))
    user = f"gui/{os.getuid()}"
    subprocess.run(["launchctl", "bootout", f"{user}/{JOB_NAME}"], check=False, capture_output=True)  # fails if not installed
    subprocess.run(["launchctl", "bootstrap", user, str(JOB_FILE)], check=True)
    print(f"A backup now runs every day at {JOB_TIME['Hour']}:{JOB_TIME['Minute']:02}. Log: {log}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Back up the cloud data to ~/closet-backups/, or restore a backup.")
    commands = parser.add_subparsers(dest="command")
    commands.add_parser("restore", help="fill an EMPTY database from a data file").add_argument("file", type=Path)
    commands.add_parser("schedule", help="back up every day by itself (run once per Mac)")
    commands.add_parser("scheduled", help="what the daily job runs: a backup, with a message on the screen if it fails")
    args = parser.parse_args(argv)
    if args.command == "restore":
        return _run_restore(args.file)
    if args.command == "schedule":
        return _schedule()
    if args.command == "scheduled":
        return _run_scheduled()
    return _run_backup()


if __name__ == "__main__":
    raise SystemExit(main())
