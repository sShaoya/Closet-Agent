"""Backing up the cloud data to the Mac and restoring it, on the throwaway Postgres with a fake photo storage.

Saved rows are read back through a new connection, never the one that wrote them."""

import json
import plistlib
from datetime import datetime
from http.client import IncompleteRead
from pathlib import Path

import backup_cloud
import db
import psycopg
import pytest
from cloud_storage import UploadError
from PIL import Image
from psycopg.rows import dict_row

DAY_1 = datetime(2026, 12, 22, 21, 30)
DAY_2 = datetime(2026, 12, 29, 21, 30)
TABLES = ("items", "outfits", "outfit_items")


class FakeCloud:
    """Stands in for Supabase Storage: files by key. Keys in `broken` can't be downloaded."""

    def __init__(self, files):
        self.files, self.broken, self.downloaded, self.uploaded = dict(files), set(), [], {}

    def list_keys(self, prefix):
        return sorted(k for k in self.files if k.rpartition("/")[0] == prefix)

    def download(self, key):
        if key in self.broken:
            raise UploadError(f"download {key}: 500")
        self.downloaded.append(key)
        return self.files[key]

    def upload(self, key, data, content_type):
        self.uploaded[key] = (data, content_type)


def _run(url, sql):
    with psycopg.connect(url) as c:
        c.execute(sql)


def _rows(url):
    with psycopg.connect(url, row_factory=dict_row) as c:
        return {t: c.execute(f"SELECT * FROM {t} ORDER BY 1, 2").fetchall() for t in TABLES}


@pytest.fixture
def closet(pg_url):
    """2 clothes and 2 outfits, with gaps in the ids (as after a delete). One outfit has no collage."""
    db.connect().close()
    _run(
        pg_url,
        """INSERT INTO items (id, name, category, subcategory, tags, checksum) VALUES
             (3, 'a.png', 'upper_body', 'coat', '{"note": "caf\u00e9 \u5916\u5957"}', 'abc'), (7, 'b.png', 'shoes', 'boots', '{}', NULL);
           INSERT INTO outfits (id, photo_path, worn_on, tags, collage_path, draft_id) VALUES
             (2, 'outfits/1.jpg', '2026-12-01', NULL, 'outfits/1-collage.jpg', 'd1'),
             (9, 'outfits/2.jpg', '2026-12-20', '{}', NULL, NULL);
           INSERT INTO outfit_items VALUES (2, 3), (2, 7), (9, 7)""",
    )
    return pg_url


@pytest.fixture
def cloud():
    return FakeCloud(
        {
            "outfits/1.jpg": b"one",
            "outfits/1-collage.jpg": b"collage",
            "outfits/2.jpg": b"two",
            "outfits/drafts/x.jpg": b"draft",
        }
    )


def _backup(folder, cloud, now=DAY_1):
    with db.connect_read_only() as conn:
        return backup_cloud.backup(conn, folder, cloud.list_keys, cloud.download, now)


def _restore(file, wardrobe_dir, cloud):
    with db.connect() as conn:
        return backup_cloud.restore(conn, file, wardrobe_dir, cloud.upload)


@pytest.fixture
def wardrobe_dir(tmp_path):
    folder = tmp_path / "wardrobe"
    folder.mkdir()
    for name in ("a.png", "b.png"):
        Image.new("RGB", (20, 10)).save(folder / name)
    return folder


def test_backup_then_restore_gives_the_same_rows_and_photos(closet, cloud, tmp_path, wardrobe_dir):
    before = _rows(closet)
    report = _backup(tmp_path / "backups", cloud)
    assert (report["items"], report["outfits"], report["photos"], report["problems"]) == (2, 2, 3, [])
    _run(closet, "DROP TABLE outfit_items, outfits, items")

    new_cloud = FakeCloud({})
    assert _restore(report["file"], wardrobe_dir, new_cloud)["problems"] == []

    assert _rows(closet) == before
    assert set(new_cloud.uploaded) == {
        "outfits/1.jpg",
        "outfits/1-collage.jpg",
        "outfits/2.jpg",
        "wardrobe/a.png",
        "wardrobe/b.png",
    }
    assert new_cloud.uploaded["outfits/2.jpg"] == (b"two", "image/jpeg")
    assert new_cloud.uploaded["wardrobe/a.png"][1] == "image/webp"


def test_new_rows_after_a_restore_get_new_ids(closet, cloud, tmp_path, wardrobe_dir):
    file = _backup(tmp_path / "backups", cloud)["file"]
    _run(closet, "DROP TABLE outfit_items, outfits, items")
    _restore(file, wardrobe_dir, cloud)
    _run(closet, "INSERT INTO items (name, category, subcategory, tags) VALUES ('c.png', 'shoes', 'boots', '{}')")
    _run(closet, "INSERT INTO outfits (photo_path, worn_on) VALUES ('outfits/3.jpg', '2026-12-30')")
    after = _rows(closet)
    assert [r["id"] for r in after["items"]] == [3, 7, 8]
    assert [r["id"] for r in after["outfits"]] == [2, 9, 10]


def test_restore_refuses_a_database_with_data(closet, cloud, tmp_path, wardrobe_dir):
    file = _backup(tmp_path / "backups", cloud)["file"]
    _run(closet, "DELETE FROM outfits WHERE TRUE")  # only the clothes are left: still not empty
    before = _rows(closet)
    with pytest.raises(SystemExit, match="not empty"):
        _restore(file, wardrobe_dir, cloud)
    assert _rows(closet) == before
    assert cloud.uploaded == {}


def test_restore_refuses_a_database_with_only_outfits(closet, cloud, tmp_path, wardrobe_dir):
    file = _backup(tmp_path / "backups", cloud)["file"]
    _run(closet, "DELETE FROM items WHERE TRUE")
    with pytest.raises(SystemExit, match="not empty"):
        _restore(file, wardrobe_dir, cloud)
    assert cloud.uploaded == {}


def test_restore_can_run_again_after_a_failed_upload(closet, cloud, tmp_path, wardrobe_dir):
    before = _rows(closet)
    file = _backup(tmp_path / "backups", cloud)["file"]
    _run(closet, "DROP TABLE outfit_items, outfits, items")

    def refuse(key, data, content_type):
        raise UploadError(f"upload {key}: 500")

    with db.connect() as conn, pytest.raises(UploadError):
        backup_cloud.restore(conn, file, wardrobe_dir, refuse)
    assert _rows(closet) == {t: [] for t in TABLES}
    _restore(file, wardrobe_dir, cloud)
    assert _rows(closet) == before


def test_restore_refuses_a_data_file_moved_away_from_its_photos(closet, cloud, tmp_path, wardrobe_dir):
    file = _backup(tmp_path / "backups", cloud)["file"]
    _run(closet, "DROP TABLE outfit_items, outfits, items")
    moved = file.rename(tmp_path / file.name)
    with pytest.raises(SystemExit, match="outfits"):
        _restore(moved, wardrobe_dir, cloud)
    assert _rows(closet) == {t: [] for t in TABLES}


def test_restore_names_a_photo_missing_on_the_mac_and_restores_the_rest(closet, cloud, tmp_path, wardrobe_dir):
    before = _rows(closet)
    file = _backup(tmp_path / "backups", cloud)["file"]
    _run(closet, "DROP TABLE outfit_items, outfits, items")
    (wardrobe_dir / "b.png").unlink()
    (problem,) = _restore(file, wardrobe_dir, cloud)["problems"]
    assert "wardrobe/b.png" in problem
    assert _rows(closet) == before


def test_the_backup_connection_cannot_write(closet):
    with db.connect_read_only() as conn, pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
        conn.execute("INSERT INTO outfits (photo_path, worn_on) VALUES ('x', 'y')")


def test_a_later_backup_keeps_what_was_deleted_in_the_cloud(closet, cloud, tmp_path):
    folder = tmp_path / "backups"
    first = _backup(folder, cloud)["file"]
    first_text = first.read_text()
    _run(closet, "DELETE FROM outfits WHERE id = 9")
    del cloud.files["outfits/2.jpg"]
    cloud.downloaded.clear()

    second = _backup(folder, cloud, DAY_2)

    assert first.name == "data-2026-12-22-213000.json" and first.read_text() == first_text
    assert [o["id"] for o in json.loads(second["file"].read_text())["outfits"]] == [2]
    assert (folder / "outfits/2.jpg").read_bytes() == b"two"
    assert cloud.downloaded == []  # nothing new, so nothing is downloaded again
    assert second["problems"] == []


def test_a_backup_never_replaces_a_data_file(closet, cloud, tmp_path):
    file = _backup(tmp_path, cloud)["file"]
    text = file.read_text()
    _run(closet, "DELETE FROM outfits WHERE id = 9")
    with pytest.raises(FileExistsError):
        _backup(tmp_path, cloud, DAY_1)
    assert file.read_text() == text


def _old_files(folder):
    """Around the 90-day limit of DAY_2 (2026-12-29 21:30), plus things in the folder that aren't data files."""
    names = [
        "data-2026-09-01-210000.json",
        "data-2026-09-30-212959.json",  # one second too old, but the newest of the old ones
        "data-2026-09-30-213000.json",  # exactly 90 days
        "data-old.json",
        "data-2026-9-3-1234.json",  # not a name the script gives
        "backup.log",
        "outfits/old.jpg",
    ]
    (folder / "outfits").mkdir(parents=True)
    for name in names:
        (folder / name).write_text("x")
    return names


def _names(folder):
    return {str(p.relative_to(folder)) for p in folder.rglob("*") if p.is_file()}


def test_a_complete_backup_deletes_only_data_files_older_than_90_days(closet, cloud, tmp_path):
    folder = tmp_path / "backups"
    too_old, *kept = _old_files(folder)
    report = _backup(folder, cloud, DAY_2)
    assert report["deleted"] == 1
    assert too_old not in _names(folder)
    assert {*kept, "data-2026-12-29-213000.json"} <= _names(folder)


def test_after_a_long_gap_the_last_old_copy_stays(closet, cloud, tmp_path):
    """No backup ran for 100 days and the cloud data was damaged yesterday: the old file is the only good copy."""
    old = _backup(tmp_path, cloud, datetime(2026, 9, 20, 21, 0))["file"]
    _run(closet, "DELETE FROM outfits WHERE TRUE")
    for day in (DAY_2, DAY_2.replace(day=30)):
        assert _backup(tmp_path, cloud, day)["problems"] == []
    assert len(json.loads(old.read_text())["outfits"]) == 2


def test_an_incomplete_backup_deletes_nothing(closet, cloud, tmp_path):
    folder = tmp_path / "backups"
    old = _old_files(folder)
    cloud.broken = {"outfits/1.jpg"}
    assert _backup(folder, cloud, DAY_2)["deleted"] == 0
    assert set(old) <= _names(folder)


def test_a_failed_download_is_named_and_tried_again(closet, cloud, tmp_path):
    cloud.broken = {"outfits/1.jpg"}
    report = _backup(tmp_path, cloud)
    (problem,) = report["problems"]
    assert "outfits/1.jpg" in problem
    assert report["file"].exists() and (tmp_path / "outfits/2.jpg").exists()
    assert not (tmp_path / "outfits/1.jpg").exists()

    cloud.broken = set()
    cloud.downloaded.clear()
    assert _backup(tmp_path, cloud, DAY_2)["problems"] == []
    assert cloud.downloaded == ["outfits/1.jpg"]


def test_a_connection_that_drops_during_a_photo_counts_as_a_failed_download(closet, cloud, tmp_path):
    def download(key):
        if key == "outfits/1.jpg":
            raise IncompleteRead(b"half")
        return cloud.download(key)

    with db.connect_read_only() as conn:
        report = backup_cloud.backup(conn, tmp_path, cloud.list_keys, download, DAY_1)
    (problem,) = report["problems"]
    assert "outfits/1.jpg" in problem
    assert (tmp_path / "outfits/2.jpg").exists()


def test_an_outfit_photo_missing_in_the_cloud_is_named(closet, cloud, tmp_path):
    del cloud.files["outfits/1-collage.jpg"]
    (problem,) = _backup(tmp_path, cloud)["problems"]
    assert "outfits/1-collage.jpg" in problem


def test_the_command_exits_with_an_error_when_not_complete(closet, cloud, tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(backup_cloud, "BACKUP_DIR", tmp_path)
    monkeypatch.setattr(backup_cloud.cloud_storage, "list_keys", cloud.list_keys)
    monkeypatch.setattr(backup_cloud.cloud_storage, "download", cloud.download)
    monkeypatch.setattr(db, "connect", lambda: pytest.fail("a backup must use the read-only connection"))
    cloud.broken = {"outfits/1.jpg"}
    assert backup_cloud.main([]) == 1
    assert "NOT COMPLETE" in capsys.readouterr().out


@pytest.fixture
def scheduled(monkeypatch):
    """The scheduled run without waiting or real notifications; returns the notifications it would show."""
    shown = []
    monkeypatch.setattr(backup_cloud.time, "sleep", lambda _: None)
    monkeypatch.setattr(backup_cloud, "_notify", shown.append)
    return shown


def test_a_scheduled_run_that_keeps_failing_shows_one_notification(monkeypatch, scheduled):
    tries = []

    def no_network():
        tries.append(1)
        raise IncompleteRead(b"half")

    monkeypatch.setattr(backup_cloud, "_run_backup", no_network)
    assert backup_cloud.main(["scheduled"]) == 1
    assert (len(tries), len(scheduled)) == (3, 1)


def test_an_unexpected_error_in_a_scheduled_run_also_shows_a_notification(monkeypatch, scheduled):
    def bug():
        raise KeyError("photo_path")

    monkeypatch.setattr(backup_cloud, "_run_backup", bug)
    with pytest.raises(KeyError):
        backup_cloud.main(["scheduled"])
    assert len(scheduled) == 1


def test_a_scheduled_run_tries_again_and_stays_quiet_when_it_works(monkeypatch, scheduled):
    results = iter([1, 0])  # e.g. the Mac just woke up and has no Wi-Fi yet
    monkeypatch.setattr(backup_cloud, "_run_backup", lambda: next(results))
    assert backup_cloud.main(["scheduled"]) == 0
    assert scheduled == []


def test_the_failure_message_is_a_window_that_focus_mode_cannot_hide(monkeypatch):
    calls = []
    monkeypatch.setattr(backup_cloud.subprocess, "run", lambda args, **_: calls.append(args))
    backup_cloud._notify("The backup failed.")
    ((program, _, script),) = calls
    assert program == "osascript"
    assert script.startswith('display dialog "The backup failed."')  # "display notification" is silent in a Focus mode


def test_schedule_installs_a_daily_job_for_this_script(monkeypatch, tmp_path):
    calls = []
    monkeypatch.setattr(backup_cloud, "JOB_FILE", tmp_path / "agents" / "job.plist")
    monkeypatch.setattr(backup_cloud, "BACKUP_DIR", tmp_path / "backups")
    monkeypatch.setattr(backup_cloud.subprocess, "run", lambda args, **_: calls.append(args[1]))
    assert backup_cloud.main(["schedule"]) == 0
    job = plistlib.loads((tmp_path / "agents" / "job.plist").read_bytes())
    assert job["ProgramArguments"][-2:] == [str(Path(backup_cloud.__file__).resolve()), "scheduled"]
    assert job["StartCalendarInterval"] == {"Hour": 21, "Minute": 0}
    assert calls == ["bootout", "bootstrap"]
