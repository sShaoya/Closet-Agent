# Tasks: cloud-backup

## 1. Backup

- [x] 1.1 Back up the rows and the outfit photos (cases 4–7)
  - Files: `closet-agent/pipeline/backup_cloud.py`, `closet-agent/pipeline/db.py`,
    `closet-agent/pipeline/tests/test_backup_cloud.py`
  - Interfaces: `db.connect_read_only() -> Connection` (read only, one snapshot for all reads, no `schema.sql`);
    `backup(conn, folder, list_keys, download, now) -> dict` with `file`, the counts and `problems`
  - Write the failing tests for cases 4–7 first, then the code
  - Data file: `data-YYYY-MM-DD-HHMMSS.json`, `{table: [row, ...]}` from `SELECT *`; never replaces a file
  - Photos: `list_keys("outfits")` (leaves out `outfits/drafts/`); write to `.part`, then rename

## 2. Restore

- [x] 2.1 Restore a data file into an empty database (cases 1–3)
  - Files: the same script and test file
  - Interfaces: `restore(conn, file, wardrobe_dir, upload) -> dict` with the counts
  - Write the failing tests for cases 1–3 first, then the code
  - Order: check that the tables are empty, upload the photos, insert the rows and set the id counters in one transaction

## 3. Use it

- [x] 3.1 Document and run it
  - `closet-agent/DEPLOY.md`: "Back up" under Daily use, and a short "Restore" section
  - Run `npm run test:py` and Ruff
  - Run the backup once on the real cloud (reads only, 0 Claude calls) and do the manual check in `test-plan.md`

## 4. Every day by itself

- [x] 4.1 Schedule the backup on the Mac (cases 8–10)
  - Files: the same script and test file, `closet-agent/DEPLOY.md`
  - `schedule` installs the launchd job `closet-agent.backup`; `scheduled` tries 3 times, then shows a notification
  - Install it, start it once through launchd and check the new data file

## 5. Delete old data files

- [x] 5.1 Delete data files older than 90 days after a complete backup (cases 14, 15)
  - Files: the same script and test file, `closet-agent/DEPLOY.md`
