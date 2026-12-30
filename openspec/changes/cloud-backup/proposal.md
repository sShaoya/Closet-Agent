# Proposal: cloud-backup

## Why

Supabase holds the only live copy of the outfits, the clothes list and Claude's tags. The Free plan has no automatic
backups. One wrong delete, or one lost project, and the data is gone (#3).

## What Changes

- A new command on the Mac, `python backup_cloud.py`, saves a copy in `~/closet-backups/`:
  - one new file per run with every row of `items`, `outfits` and `outfit_items`
  - the outfit photos and collages that are not in the folder yet
- A second command, `python backup_cloud.py restore <file>`, puts a copy back into an **empty** database.
- `python backup_cloud.py schedule`, run once, makes the Mac back up every day at 21:00 by itself. A notification shows if
  it fails.
- After a complete backup, data files older than 90 days are deleted. Photos are never deleted.
- `DEPLOY.md` says how to back up and how to restore.

The app does not change. Cost: $0 and no Claude calls.

**Out of scope**

- A second cloud, or encryption
- The clothes photos: the originals are already on the Mac, in `database/wardrobe/`
- Repairing a database that still has some data: the restore command refuses

## Capabilities

### New Capabilities

- `cloud-backup`: copy the cloud data to the Mac, and put a copy back into an empty database

### Modified Capabilities

None.

## Impact

- New: `pipeline/backup_cloud.py`, `pipeline/tests/test_backup_cloud.py`
- Changed: `pipeline/db.py` (a read-only connection), `DEPLOY.md`
- No new dependencies, no schema change, no deploy

## Learning

Focus: system architecture.

1. Why is a second copy inside Supabase not enough?
2. How much data can you lose, and what decides it?
3. How do we know that a restore works?
