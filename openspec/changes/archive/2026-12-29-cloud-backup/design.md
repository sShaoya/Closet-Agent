# Design: cloud-backup

## 1. Context & Scope

|                                  | Today            | After                              |
| -------------------------------- | ---------------- | ---------------------------------- |
| Outfits, clothes list, tags      | only in Supabase | also in a file on the Mac, per run |
| Outfit photos and collages       | only in Supabase | also in a folder on the Mac        |
| You delete an outfit by accident | it is gone       | last week's file still has it      |

**Goals:** simple, free, and proven to restore.

**Out of scope:** a second cloud, clothes photos (originals are on the Mac).

**Constraints:** 0 Claude calls. The backup only reads from the cloud. It never touches `closet-agent/database/`.

## 2. High-Level Architecture

```mermaid
flowchart LR
  DB[(Supabase database)] -->|read rows| S[backup_cloud.py]
  ST[(Supabase Storage)] -->|download new photos| S
  S --> F[~/closet-backups/data-DATE-TIME.json]
  S --> P[~/closet-backups/outfits/]
```

- **Supabase**: the live copy. The app uses only this one.
- **`backup_cloud.py`**: copies from Supabase to the Mac, and back when asked.
- **`~/closet-backups/`**: the second copy, outside the project folder.

## 3. Key Workflows

**Back up**

```mermaid
sequenceDiagram
  participant You
  participant S as backup_cloud.py
  participant C as Supabase
  You->>S: python backup_cloud.py
  S->>C: read the 3 tables, all at the same moment
  S->>S: write a new data file
  S->>C: list the outfit photos
  S->>C: download the photos not in the folder yet
  alt a download fails, or an outfit's photo is missing
    S-->>You: "NOT COMPLETE", with the names
  else
    S-->>You: counts of outfits, clothes and photos
  end
```

The rows are read **before** the photos are listed. The app saves a photo first and its row second. So each row in the
file already has its photo in the cloud.

**Restore**

1. Stop if any of the 3 tables has rows.
2. Upload the outfit photos, and the small clothes photos made from the Mac originals.
3. Insert all rows in one transaction (all of them, or none).

Photos go first. If an upload fails, the tables are still empty and you can run the command again.

## 4. Component Design & Interfaces

**`pipeline/backup_cloud.py` (`backup`): new**

- Does: writes one new data file, then downloads new outfit photos
- Called by: you, `python backup_cloud.py`
- In → out: a read-only connection and the backup folder → counts, plus a list of problems

**`pipeline/backup_cloud.py` (`restore`): new**

- Does: fills an empty database and the photo storage from a data file
- Called by: you, `python backup_cloud.py restore <file>`; the test calls it too
- In → out: a connection and a data file → counts

**`pipeline/backup_cloud.py` (`schedule`, `scheduled`): new**

- Does: `schedule` installs the daily job; `scheduled` is what the job runs
- Called by: you, once per Mac; then macOS, every day
- In → out: nothing → the same files as `backup`, and a notification if all 3 tries fail

**`pipeline/db.py` (`connect_read_only`): new**

- Does: opens the cloud database so that Postgres refuses any write
- Called by: `backup_cloud.py`
- In → out: `DATABASE_URL` → a connection. Unlike `connect`, it does not run `schema.sql`.

**`pipeline/cloud_storage.py` (`list_keys`, `download`, `upload`): used as they are**

## 5. Design Decisions & Trade-offs

**Core**

**1. Where does the copy live?**

- Problem: a copy inside Supabase can be lost together with the original.
- Options:
  - A folder on the Mac: free, no new account
  - Another cloud: works when the Mac is off, but needs an account, keys and maybe money
- Choice: the Mac, in `~/closet-backups/`.
- Why: simple and free. The two copies do not fail for the same reason (**separate failure domains**).
- Cost: you lose the data if Supabase and the Mac fail together. A wrong command on the Mac could delete the folder.

**2. When does it run?**

- Problem: everything saved since the last run can be lost.
- Options:
  - By hand: nothing to set up, but you can forget
  - On a schedule: you can't forget, but a silent failure is hard to notice
- Choice: every day at 21:00, as a macOS **launchd** job (the Mac's built-in scheduler). By hand still works.
- Why: you never have to remember it. We first chose "by hand" and changed it after the first real run.
- Cost: a job can fail with nobody watching, so a failure shows a notification. If the Mac is off, that day is skipped.

**Good to know**

- Every run writes a new data file. A mistake in the cloud never replaces an older, good copy.
- Data files older than 90 days are deleted, only after a complete backup, and the newest of them always stays. So you have 90 days to notice a mistake.
- Photos are never deleted from the folder, even if they are deleted in the cloud.
- A test restores a backup into an empty database and compares every row. An untested backup is only a hope.
- Restore works only on an empty database, so it can't overwrite live data.

**Builder's call:** JSON format, file names, temporary `.part` files, resetting the id counters after a restore.

## 6. Failure Handling & Risks

| What can fail                          | Effect                         | How it's handled                                                      |
| -------------------------------------- | ------------------------------ | --------------------------------------------------------------------- |
| A photo download fails                 | the copy is not complete       | the script says so and names it; run it again                         |
| The script stops during a download     | half a photo                   | it stays a `.part` file; the next run downloads again                 |
| Restore runs on the live database      | live data could be overwritten | refused if any table has rows                                         |
| New ids start at 1 after a restore     | the next saved outfit fails    | the id counters are set after the highest id                          |
| The daily run fails and nobody sees it | newer outfits have no copy     | 3 tries, then a notification; details in `backup.log`                 |
| The Mac is asleep or off at 21:00      | the run is late or skipped     | asleep: it runs at wake-up; off: the next day's run copies everything |

## 7. Code Impact

- `pipeline/backup_cloud.py`: new, both commands
- `pipeline/db.py`: `connect_read_only`
- `pipeline/tests/test_backup_cloud.py`: new
- `DEPLOY.md`: how to back up and restore

No new dependencies. SQL stays in `pipeline/`. No LLM calls or prompts.
