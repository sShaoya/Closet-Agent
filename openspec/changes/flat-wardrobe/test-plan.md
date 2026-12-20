# Test plan: flat wardrobe

## For you (approve this part)

| What must not go wrong                                              | What would happen                                 | How it's checked                                                                                   | Cases       |
| ------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------- |
| The move loses a photo, a label, an eval answer or an outfit link   | Real data gone                                    | Counts before and after, read back through a new connection; backups first; eval numbers equal     | 4, 5, 7, 14 |
| The app on your phone breaks during the move                        | No photos until the deploy                        | Test: after step "add", the old path, old cloud photos and old columns are all still there         | 4           |
| The last step deletes too early                                     | Photos or columns gone while still needed         | Test: "remove" refuses while any item has no name; dry run by default; your OK before the real run | 6           |
| Two photos with the same name overwrite each other                  | One photo lost                                    | Test: the script stops before changing anything                                                    | 3           |
| Folders sneak back in                                               | Two copies of a label again                       | Test: a photo in a subfolder is not imported, with a warning                                       | 9           |
| A new photo without a label is refused, or vanishes from the report | Daily use gets harder; unlabelled items forgotten | Tests: imported anyway; report counts unlabelled photos                                            | 8, 10       |
| The app can't find photos after the switch                          | Broken pictures, matching, collages               | Web tests: photo key = `wardrobe/` + name everywhere; e2e tests                                    | 12, 13      |

**Not tested, and why**

- Real cloud copy/delete in tests: tests use fake uploads and deletes, like today; the real run is a manual check.

**Manual checks**

- [ ] Backups: Mac folder, `manual_labels.json`, `eval_runs/`, all item rows.
- [ ] Step "add" (dry run, then real): every item has a name and a photo at its new key; the app still works.
- [ ] Step "mac" (dry run, then real): flat folder, same number of photos, labels and saved answers; eval equal.
- [ ] Deploy; you check Wardrobe, Stats, Calendar and an outfit photo on your phone.
- [ ] Step "remove" (dry run, then real, with your OK).

## For the builder

| #   | Test case                                                                                                                               | Requirement                             | Scenario                       | Technique        | Level                | Existing / new   | Why it's needed                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------ | ---------------- | -------------------- | ---------------- | ------------------------------------ |
| 1   | `db`: insert with `name`, find by name, `image_path` not required; schema runs twice                                                    | Items come from one flat folder         | New photo                      | Equivalence      | unit (PGlite)        | new              | Rows can't be written without a path |
| 2   | `cloud_storage.wardrobe_key("x.png") == "wardrobe/x.png"`; `remove(key)` deletes via the HTTP fake                                      | Items come from one flat folder         | —                              | Equivalence      | unit                 | new              | Wrong key everywhere                 |
| 3   | Migration: two photos with the same file name → stops, nothing changed                                                                  | The move keeps everything               | —                              | Failure          | unit (tmp)           | new              | One photo overwrites another         |
| 4   | Step "add": every row gets `name`, a photo is uploaded to `wardrobe/<name>`; `image_path`, `folder_*` and old keys untouched (new conn) | The move keeps everything               | Before the new app is deployed | State transition | integration (PGlite) | new              | App breaks mid-move                  |
| 5   | Step "mac": photos moved into the flat folder; labels and eval answers re-keyed by name with identical values; counts equal             | The move keeps everything               | After the move                 | State transition | unit (tmp)           | new              | Labels or answers lost               |
| 6   | Step "remove": refuses if any row has no `name`; otherwise drops the old columns and deletes the old keys (fake)                        | The move keeps everything               | After the move                 | Failure          | integration (PGlite) | new              | Deleting too early                   |
| 7   | Every step is a dry run unless told otherwise: nothing written                                                                          | The move keeps everything               | —                              | Equivalence      | unit                 | new              | Accidental real run                  |
| 8   | Import: new photo in the flat folder → uploaded to `wardrobe/<name>`, inserted by name; no label needed                                 | Labels live only in the hand-label file | New photo                      | Equivalence      | integration (PGlite) | existing adapted | Regression                           |
| 9   | Import: photo in a subfolder → not imported, warning with subfolder and count                                                           | Items come from one flat folder         | Photo in a subfolder           | Failure          | integration (PGlite) | new              | Folders come back                    |
| 10  | Import report: Claude vs. hand labels by name; "N photos have no label yet"                                                             | Labels live only in the hand-label file | Import report                  | Equivalence      | unit                 | new              | Unlabelled photos forgotten          |
| 11  | Replaced / renamed / missing photo rules by name (existing tests adapted)                                                               | A replaced photo…, Import warns…        | all                            | State transition | integration (PGlite) | existing adapted | Regression                           |
| 12  | Web: `Item.name`; photo, matching and collage read `wardrobe/` + name                                                                   | Items come from one flat folder         | —                              | Equivalence      | unit                 | existing adapted | Broken photos after the switch       |
| 13  | E2E pass with the seed using names                                                                                                      | Items come from one flat folder         | —                              | Equivalence      | E2E                  | existing adapted | Pages break                          |
| 14  | `npm run eval` with re-keyed files: same numbers                                                                                        | Tagging accuracy is measurable          | Re-run the evaluation          | Equivalence      | manual               | new              | Labels mis-keyed                     |
| 15  | Label page: saving a photo with no label writes category/subcategory under its name                                                     | Labels live only in the hand-label file | Label a new photo              | Equivalence      | component (AppTest)  | new              | Labels can't be made without folders |

**Left out**

- `wardrobe_page.py` grouping: a view only; checked by hand.

**SPEC GAPs**

- None.
