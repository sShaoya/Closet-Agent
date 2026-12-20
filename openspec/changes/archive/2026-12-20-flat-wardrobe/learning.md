# Learning: flat wardrobe

Focus: system architecture. Interview on 2026-12-20; answers from memory, then compared with the code.

| Question                                                                                                                  | The user's answer                                                                                                                                     | Gap fixed in the follow-ups                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Why is a label hidden in a folder path dangerous? Where does each fact about a photo live after this change?           | The path is misleading: it makes people think the photo is a coat, which may not be true. Photo and tags in Supabase, my label in the JSON in git.    | The folder was both a label and the photo's address: relabeling (moving the file) changed the address, so the import saw a new item, outfits kept the old id and the label file kept the old key. The photo lives twice (original on the Mac, shrunk copy in the cloud); the file name joins every place. Now relabeling changes one line of JSON. |
| 2. You moved about 224 cloud photos and rewrote every item's path. In what order, and how did you prove nothing was lost? | Add the name column and fill it; change the code to use name; delete the path; move the photos. Proof: checked the Wardrobe, Calendar and Stats tabs. | Cloud photos were copied in "add" (both copies existed) and the old ones deleted in "remove"; moving them last would have broken the new app. Looking at the app is a sample; the proof was backups, dry runs, counts and values read back through a new connection against the backup, and equal eval numbers.                                    |
| 3. The key changed from a path to a file name. What else pointed at the old path, and how did each one get updated?       | Database, cloud, Mac folder, labels and eval answers all use the file name now (after a hint).                                                        | Which step changed each: database (`add` filled `name`, `remove` dropped `image_path`), cloud (`add` copied, `remove` deleted), Mac folder and both JSON files (`mac`). Sixth place: the web code, which now builds every key in `wardrobeKey`; that is why the deploy sat between "add" and "remove".                                             |

Close: renaming `checksum` to `fingerprint` was answered correctly (add and fill, switch the code, deploy and check,
then delete). Added: back up and check every row matches before deleting; no imports between the steps.

Still weak: proving a move by data rather than by looking; cloud photos are copied first and deleted last.

Principles

- Keep a thing's identity (its file name) apart from facts about it (labels): then a fact can change without
  breaking everything that points at the thing.
- One home per fact. Two copies of a label (folder and JSON) drift silently.
- Change a shared key in three steps, add → switch → remove, so the running app always finds what it reads; delete
  only after the new version is deployed and checked.
- "It looks fine" is a sample; counts and values compared with a backup check everything.

Files: `closet-agent/pipeline/flatten_wardrobe.py` (`add`, `mac`, `remove`),
`closet-agent/web/src/lib/wardrobe.ts` (`wardrobeKey`), `closet-agent/pipeline/tests/test_flatten_wardrobe.py`.
