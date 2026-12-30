# Test plan: cloud-backup

## For you (approve this layer)

**The question:** if Supabase loses your data, can you really get it back?

**How the tests work:** they use a temporary database and a fake photo storage. They never touch your real data.

**Two words:** "back up" means copy from the cloud to your Mac. "Restore" means copy from your Mac to the cloud.

**1. Test scenario:** After I lose all my data, I can restore my outfits and clothes, and I can also get all the photos back.

- How we test it: Save 2 clothes and 2 outfits, then back up. Delete all the tables, then restore.

**2. Test scenario:** After I restore my data, I can save a new outfit, and I can also add new clothes.

- How we test it: Restore outfits with ids 2 and 9. Then save a new outfit.

**3. Test scenario:** When I run "restore" by mistake, the tool stops, and my current data stays the same.

- How we test it: Back up. Keep some clothes in the database, then run a restore.

**4. Test scenario:** When I make a backup, the tool can read my cloud data, but it can't change it.

- How we test it: Open the connection that the backup uses, and try to add an outfit.

**5. Test scenario:** After I delete an outfit by mistake, and the tool then saves a new backup file to my Mac, I can still find that outfit in an older backup file, and I also still have its photo.

- How we test it: Back up. Delete an outfit and its photo from the cloud, then back up again.

**6. Test scenario:** When a photo download fails, I can see which photo is missing, and the next backup downloads it again.

- How we test it: Make the download of one photo fail. Then fix it and back up again.

**7. Test scenario:** When a photo is lost from the cloud by mistake, but its outfit is still there, the backup tells me which photo is missing.

- How we test it: Remove one photo from the cloud but keep its outfit, then back up.

**8. Test scenario:** When the daily backup fails 3 times, I get one notification on my Mac.

- How we test it: Make all 3 tries fail. Do it again with an unexpected error.

**9. Test scenario:** When the daily backup fails once and then works, I get no notification.

- How we test it: Make the first try fail and the second try work.

**10. Test scenario:** After I set up the daily backup once, it is scheduled to run every day at 21:00.

- How we test it: Run the setup command with a temporary folder, then read the job file.

**11. Test scenario:** When the connection drops halfway through a photo, I can see which photo is missing, and the other photos are saved.

- How we test it: Drop the connection during one photo, then check the other photos.

**12. Test scenario:** When an upload fails during a restore, I can run the restore again.

- How we test it: Make the upload fail and check that the tables are still empty. Then restore again.

**13. Test scenario:** When I move a backup file away from its photos and restore it, the tool stops, and nothing changes.

- How we test it: Move the backup file to another folder, then run a restore.

**14. Test scenario:** After a complete backup, the tool deletes my backup files older than 90 days, and it keeps all my photos.

- How we test it: Add one file just over 90 days old, one exactly 90 days old and an old photo. Then back up.

**15. Test scenario:** When a backup is not complete, the tool deletes nothing.

- How we test it: Add an old backup file, make one photo download fail, then back up.

**16. Test scenario:** After more than 90 days without a backup, the tool keeps my last old backup file.

- How we test it: Back up, delete the outfits, then back up again 100 days later. Check that the old file still has them.

### Your decision

Are these the problems you worry about, and is one missing?

**Not tested, and why**

- A restore into the real Supabase: it needs an empty project. The test uses a temporary database with the same schema.
- Losing the Mac and Supabase together: accepted.

**Manual checks**

- [x] Run the backup once on the real cloud (it only reads): the counts match the app, and a photo opens
- [x] Start the daily job once through macOS: it saves a complete backup

## For the builder

All cases are new, in `pipeline/tests/test_backup_cloud.py`, with the temporary Postgres (`pg_url`) and fake storage
functions. Restored rows are read through a new connection.

| #   | Test case                                                                                                         | Requirement                    | Why it's needed                             |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------- |
| 1   | Back up, empty the tables, restore: all rows equal, outfit and clothes photos uploaded                            | Restore into an empty database | a column or a table is left out             |
| 2   | After the restore, insert an outfit and an item without an id: both get new ids                                   | Restore into an empty database | the id counter restarts at 1                |
| 3   | Restore when one table has a row: refused, no upload, rows unchanged                                              | Restore into an empty database | live data is overwritten                    |
| 4   | An `INSERT` on `connect_read_only()` fails                                                                        | Copy the cloud data to the Mac | a later edit makes the backup write         |
| 5   | Two runs with a delete between them: 2 data files, the first unchanged, the photo kept                            | Older copies stay for 90 days  | a run overwrites or mirrors deletions       |
| 6   | One download fails: named in the problems, no file with its name; the next run gets only that one                 | An incomplete backup says so   | half a photo counts as saved                |
| 7   | An outfit's photo is not in the cloud: named in the problems                                                      | An incomplete backup says so   | a missing photo is silent                   |
| 8   | A scheduled run fails 3 times, or hits an unexpected error: exactly 1 notification                                | Back up every day by itself    | the backup stops and nobody knows           |
| 9   | A scheduled run fails once, then works: exit 0, no notification                                                   | Back up every day by itself    | a false alarm at wake-up, before Wi-Fi      |
| 10  | `schedule` writes the job file: this script, 21:00                                                                | Back up every day by itself    | the job runs the wrong thing                |
| 11  | The connection drops halfway through a photo: named in the problems, the other photos are saved                   | An incomplete backup says so   | one bad photo stops the whole backup        |
| 12  | One upload fails during a restore: the tables stay empty, and a second restore works                              | Restore into an empty database | a half-done restore can't be repeated       |
| 13  | The data file was moved away from its photos: refused, nothing changed                                            | Restore into an empty database | outfits come back without photos            |
| 14  | A complete backup deletes a data file just over 90 days old; one exactly 90 days old, other files and photos stay | Older copies stay for 90 days  | the clean-up deletes too much               |
| 15  | An incomplete backup deletes nothing                                                                              | Older copies stay for 90 days  | good old copies go while the new one is bad |
| 16  | No backup for 100 days, then a complete backup of damaged data: the old file stays                                | Older copies stay for 90 days  | the only good copy is deleted               |

Left out: the script's printed text, beyond the exit code in case 6.
