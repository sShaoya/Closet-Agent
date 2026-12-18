# Experiments: subcategory flow

Model: claude-haiku-5-5 (the tagger). Truth = the photo's wardrobe folder. Sections 1–2 test the upper body with
the rest of the prompt still v3; sections 3–8 build the full text; sections 9–12 are the build's checks.

## 1. Format, on text questions (30 calls)

10 items that fit two or more rules (long down vest, knitted blazer, sleeveless knit top, fleece hoodie, PU raincoat,
cotton trench, halter waistcoat, sweater vest, short-sleeve knit, cotton t-shirt), described in words, user's answers
set first. Three formats of the same rules: A = steps ending "other → go to step N", B = one ordering sentence + grouped
lists, C = numbered yes/no questions.

Result: A 10/10, B 10/10, C 10/10. Text questions can't separate the formats: once each item has one right answer
under the rules, the wording format doesn't matter. Limit: words like "knitted" are given, a photo has to show them.

## 2. Photos, upper body (82 photos per run)

| Version                                | Score      | Wrong                                               |
| -------------------------------------- | ---------- | --------------------------------------------------- |
| v3 (live rules)                        | 82/82      | (earlier change, 2 runs)                            |
| A                                      | 81/82      | fuzzy knit cardigan → fleece                        |
| B                                      | 80/82      | sherpa long coat → coat; zip-up sun hoodie → jacket |
| B + 3 exceptions put back from v3      | 81/82      | sun hoodie → jacket                                 |
| A + 3 exceptions                       | 81/82      | navy padded parka → jacket                          |
| A + 3 + pocket rule for length, 2 runs | 81, 81     | sun hoodie → jacket (both runs)                     |
| A, no hoodie (hoodie folder removed)   | **82, 82** | none                                                |

Findings:

- Every miss in A/B came from an exception dropped in the rewrite ("even if brushed or fuzzy", "even if cut like a
  cardigan or coat", the light hooded top line, "a padded parka is a coat"). Each v3 exception protects a photo.
- The sun hoodie: Claude called it a "sun jacket" in every run. A kept it in hoodie (step 3 stops before length), B
  didn't: the first sign that the step format matters, on a photo where two answers compete.
- A line added to step 4 (pockets) flipped the sun hoodie, which should have stopped at step 3: Claude weighs the
  whole text, it doesn't run the steps like code.
- Length from a product photo is a guess (no body). The pocket rule ("side pockets sit at the hip") made the borderline
  parka stable (coat, 2/2) without a parka-only exception, which would have turned short padded parkas into coats.

## Rule decisions (user)

- knitwear (knitted from yarn) with sleeves → sweater; sleeveless knitwear → tops; sweater vest → vest.
  Wool is not the test: woven wool (blazer, coat) is not knitwear.
- rainjacket (later renamed raincoat) = PU-coated rain fabric (polyester + PU, like Rains), any length. A nylon shell goes by length.
- vest closes with buttons or hooks (the white Aritzia vest has hooks).
- hoodie removed: both photos were thin zip-ups with thumbholes; moved to jacket (disk, cloud items 148/149, labels;
  backups `items-backup-20261217-hoodie-to-jacket.json`, `manual_labels.json.bak-20261217e`). Their cloud tags say
  rainjacket (re-tagged with v3) until the final re-tag.

## 3. Lower body (38 photos, 2 runs)

User's flow: real skirt (one opening, no crotch seam) → skirts; at or above the knee → shorts; denim → jeans; else
pants. Skort → shorts, culottes → pants, knee-length bermudas → shorts. Result: **38/38, 38/38**.

## 4. Shoes (25 photos, 2 runs per version)

User's order: sandal (open toe or open back) → running_shoes → sneaker → boots → everything else. `leather_shoes`
renamed `dress_shoes` (slip-on flats and Mary Janes count): disk, cloud items 107/110/112/113/118/122 (tags renamed
directly, no Claude call), labels, eval cache. Backups `items-backup-20261217-dress-shoes.json`,
`manual_labels.json.bak-20261217f`, `eval_runs/claude-haiku-5-5.json.bak-20261217-dress-shoes`.

| Version | Score      | Wrong (same in both runs)                                                            |
| ------- | ---------- | ------------------------------------------------------------------------------------ |
| v1      | 23, 23     | high-top canvas sneaker → boots; brown Blundstone lace-up (photo from above) → boots |
| v2      | **25, 25** | none                                                                                 |

v2 put back visible cues: "high-tops too" (sneaker), "shaft rises above the ankle bone" (boots), "stops below the
ankle, including rugged lace-ups with chunky soles" (dress_shoes). Finding: the class name is part of the prompt; a
rugged shoe didn't look like a "dress" shoe, so the rename alone pushed it to boots.

## 5. Accessories

No rules (user): the 6 types don't overlap, all were right without rules, and a longer prompt costs outfit photos.

## 6. Full prompt, all 204 photos

| Version                                                        | Runs     | Wrong                                                                  |
| -------------------------------------------------------------- | -------- | ---------------------------------------------------------------------- |
| upper + lower + shoes flows                                    | 200      | 3 knit beanies → upper_body/sweater; long Rains coat → coat            |
| + step 0 ("choose the category first; a knitted hat is a hat") | 202, 202 | Rains coat → coat; navy parka → jacket (both right in upper-only runs) |
| + each category in its own tag, "use only that tag's rules"    | 202, 202 | Rains coat → coat; long sherpa fleece coat → coat                      |

- The knitwear rule leaked out of its category (beanies). Step 0 fixed it.
- Text added in one section changed answers in another: Claude reads the whole prompt at once. Separate tags did not
  stop it; they moved the errors.
- Pattern: when Claude's own name for an item matches a subcategory name ("rain coat", "fleece teddy coat", "sun
  jacket"), the name tends to beat the steps.

## 7. Ideas against "the name beats the steps" (upper body, 82 photos × 2)

| Version                                                                     | Runs       | Wrong                                                    |
| --------------------------------------------------------------------------- | ---------- | -------------------------------------------------------- |
| tool field `flow`, filled first ("Step 1 fabric: ... → fleece. Stop.")      | 76, 78     | 3 ribbed cotton tees → sweater (both runs); 1–3 refusals |
| no `flow` field; `rainjacket` renamed `raincoat`                            | 81, 81     | fuzzy black knit cardigan → fleece                       |
| fleece line "never knitted, even if cut like a coat" (no "cardigan")        | 81, 81     | black striped fleece cardigan → jacket                   |
| "cardigan or coat" back; the fuzzy cardigan's photo replaced by a clear one | **82, 82** | none                                                     |

- The `flow` field fixed every coat: Claude stops at the line it names. But it reads the text literally: "visible
  stitches or ribs" caught ribbed cotton tees (a wording bug the guessing model had hidden). And some replies came back
  as `refusal` (stop_reason), never seen without the field. Not shipped; a follow-up.
- Renaming the class to match how Claude names the item (raincoat) made the Rains coat stable.
- The two cardigans sit on one boundary: the word "cardigan" in the fleece line fixes one and breaks the other. The old
  photo of the knit one was tiny and all black; a clear photo fixed it with no rule change. Look at the photo first.
- `rainjacket` → `raincoat`: disk, cloud items 248/249 (+ 148/149, whose temporary v3 tag was rainjacket), labels,
  cache. Backups `items-backup-20261217-raincoat.json`, `manual_labels.json.bak-20261217g`,
  `eval_runs/claude-haiku-5-5.json.bak-20261217-raincoat`.
- Cardigan photo: `sweater/AEC2F85D…` replaced by `sweater/3F9D6DAC…` (user); cloud item 226 points to it (backup
  `items-backup-20261217-cardigan-photo.json`); it had no hand label and no cached prediction.

The shipped text: step 0 + tags + `upper_final.txt`, `lower_v1.txt`, `shoes_v2.txt` (this folder). Still to run with
the exact shipped text: all 204 photos, and the outfit-photo check (done: sections 8 and 12).

## 8. Final text, all 204 photos (2 runs)

Step 0 + tags + `upper_final.txt` + `lower_v1.txt` + `shoes_v2.txt`: **204/204, 204/204** (accessories 51, dress 8,
lower 38, shoes 25, upper 82). Same score as v3, with the user's flows and new class names.

## 9. Build: eval before (task 2.1)

`npm run eval` with the cached (v3-era) predictions: subcategory **98.3% (117/119)**. The 2 misses are the two former
hoodies: their labels became `jacket` when the user removed `hoodie`, and the cache still says `hoodie`. A label change
by the user's decision, not a model error. Category 100%, main colour 87.4%, pattern 95.0%.

## 10. Build: re-tag the cloud (task 2.2)

`import_wardrobe.py --retag` with the shipped text: **204/204**, 676,047 in / 50,252 out tokens, about $0.09. Read back
through a new connection: 204 items, same ids, 32 outfit links before and after, folder = tag for all 204. Rains coat →
raincoat, high-top → sneaker, fleece cardigan → fleece, both zip-ups → jacket. Backup
`database/items-backup-20261217-flow-retag.json`. This is the third run of the same text at 204/204.

## 11. Build: eval after (task 2.3)

`evaluate.py --refresh` with the shipped text (119 calls, about $0.05), then `npm run eval`: subcategory **98.3% →
100% (119/119)**; category 100% → 100%; main colour 87.4% → 86.6% (−1 photo, within the measured colour noise of 4
photos); pattern 95.0% → 95.0%. Cache backup `eval_runs/claude-haiku-5-5.json.bak-20261217-before-flow`.

## 12. Build: outfit-photo check (task 2.4)

Inputs rebuilt from the cloud after the re-tag: 8 saved outfit photos, 32 confirmed pieces (2 now `shoes/dress_shoes`),
types from the folders. Each run sends every photo without and with the rules (16 Opus calls, claude-opus-5-5, about
64k in / 8.5k out tokens). Three runs (the third was by mistake: vitest hid the output, 16 extra calls).

| Run | Without rules | With the shipped rules |
| --- | ------------- | ---------------------- |
| 1   | 30/32         | 31/32                  |
| 2   | 32/32         | 32/32                  |
| 3   | 32/32         | 31/32                  |

With the rules every run is ≥ 30/32 (the test plan's bar). 48 Opus calls in all. The only miss is the partly visible backpack in outfit 8, the
same as with v3 (issue #20). The text is about 250 tokens longer than v3 and made no extra miss. Without rules, run 1
missed the dress shoes and the belted wool coat.

## 13. Review fix: tops that fell through to step 4

The reviewer found that a long-sleeve tee, a crewneck sweatshirt, a pullover hoodie and a polo matched no line in
steps 1–3 and would become `jacket` (the user owns none; found by reading, not by the eval). User's choice: widen
t-shirt. New lines: shirts = "buttons **all the way** down the front"; t-shirt = "smooth cotton jersey or sweatshirt
fabric, pulled on over the head (no full front opening), any sleeve length, hood or collar allowed, polo shirts too".

- Text questions (10 Haiku calls): first try 4/5 (polo → shirts, because the shirts line comes first and a polo has a
  collar and buttons); after "all the way down" and "polo shirts too": 5/5 (the 4 items → t-shirt, a full-zip sun
  hoodie → jacket).
- All 204 photos with the shipped prompt (the script asserts it equals `tagger.PROMPT`): **204/204, 204/204**.
- Not re-run after this edit: the cloud re-tag and the eval cache (both were 100% with the previous text, and the
  204 × 2 run covers every labeled photo), and the outfit-photo check (the text grew by about 110 characters).
