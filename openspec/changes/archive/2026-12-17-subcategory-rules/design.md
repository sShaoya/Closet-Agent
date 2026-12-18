# Design: subcategory rules

## 1 Context & Scope

**The point:** Claude picks a subcategory knowing only the folder names. When two names both fit (a fleece cardigan:
`fleece` or `sweater`?), it guesses. This change gives Claude the user's rules for those cases, in one shared file
that both places where Claude picks a subcategory read.

|                               | Today                                                                                          | After                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Tagging a wardrobe photo      | Claude sees only folder names; the fleece cardigan becomes `sweater`                           | Claude also sees the rules; it becomes `fleece`           |
| Tagging accuracy (204 photos) | subcategory 200/204                                                                            | 204/204 in experiment 3 (`experiments.md`)                |
| Sending an outfit photo       | Claude picks each piece's type from folder names only                                          | The same rules are added to that prompt                   |
| Matching an outfit piece      | Wardrobe says `fleece`, outfit photo may say `sweater`: no candidates of the right subcategory | Both sides use the same rules, so the subcategories agree |
| Wardrobe page                 | Items grouped by old tags (cardigan under Sweater)                                             | All 204 items tagged again once; cardigan under Fleece    |

**Goals**

- One rules text, used word for word by the tagger (Python) and the outfit-photo step (web app).
- Wardrobe subcategory accuracy stays at or near 204/204 on all photos.
- Outfit-photo piece types agree with the wardrobe's subcategories almost as often as today (accepted: 31/32 vs
  32/32; a partly visible backpack is missed, issue #20).

**Out of scope**

- Colours and pattern rules: the separate change `improve-color-pattern-accuracy`.
- New folders or renames. The rules name today's folders; a new folder without a rule still works, Claude just has
  no extra guidance for it.
- The candidate-matching step (`matchItem`), which compares photos, not names.

**Constraints**

- Claude calls per user action do not change: a wardrobe photo is still 1 call at import, an outfit photo still
  1 analysis call + 1 match call per piece. Each prompt grows by about 400 tokens (about $0.00004 per call on Haiku).
- One-time cost: tagging all 204 items again (204 calls, about $0.07) and refreshing the eval cache (119 calls,
  about $0.04).
- The deployed web app is built only from `closet-agent/web/` (its Dockerfile), so the shared file must live there.

## 2 High-Level Architecture

```mermaid
flowchart LR
    R["web/src/lib/subcategoryRules.json<br/>(the rules text)"]
    T["pipeline/tagger.py<br/>tag a wardrobe photo"]
    O["web/src/lib/llm/prompts/outfit.ts<br/>analyze an outfit photo"]
    C[(Claude)]
    DB[(items table)]
    R --> T
    R --> O
    T --> C
    O --> C
    T --> DB
```

- `subcategoryRules.json`: holds the rules text. The only place it is written.
- `tagger.py`: adds the rules to the tagging prompt (import, eval, re-tag).
- `prompts/outfit.ts`: adds the rules to the outfit-photo analysis prompt.
- `items` table: stores each item's subcategory; the Wardrobe page and matching read it.

## 3 Key Workflows

**Tag a wardrobe photo (import or re-tag)**

```mermaid
sequenceDiagram
    participant S as import_wardrobe.py
    participant T as tagger.py
    participant C as Claude
    participant D as items table
    S->>T: tag_image(photo)
    T->>T: prompt = base prompt + rules text (read once at start)
    T->>C: photo + prompt + folder names
    C-->>T: tags (subcategory = "fleece")
    T-->>S: tags
    S->>D: store or update the item
    Note over T: rules file missing or unreadable: stop with a clear error, tag nothing
```

**Send an outfit photo**

```mermaid
sequenceDiagram
    participant U as User
    participant A as /api/ootd
    participant C as Claude
    U->>A: outfit photo
    A->>C: photo + analyzeOutfitPrompt(types) incl. rules
    C-->>A: pieces, e.g. type "upper_body/fleece"
    A->>A: candidatesFor(piece) = wardrobe items with subcategory fleece
    A->>C: matchItem (unchanged)
    Note over A: rules text is bundled into the app at build time, so it cannot be missing at run time
```

## 4 Component Design & Interfaces

**`web/src/lib/subcategoryRules.json`: new**

- Does: holds the rules text that experiment 3 tested, word for word (`{ "rules": "..." }`).
- Called by: `tagger.py` (reads the file), `prompts/outfit.ts` (imports it).
- In → out: none → one string, about 30 lines (upper body, lower body, shoes).

**`pipeline/tagger.py` (`PROMPT`): changed**

- Does: builds the tagging prompt.
- Called by: `tag_image`, used by `import_wardrobe.py`, `evaluate.py` and the re-tag run.
- In → out: unchanged (`tag_image(path) → (tags, usage)`).
- Change: `PROMPT` = today's text + the rules text read from the JSON file.

**`web/src/lib/llm/prompts/outfit.ts` (`analyzeOutfitPrompt`): changed**

- Does: writes the outfit-photo analysis prompt.
- Called by: `analyzeOutfit` in `lib/llm/outfit.ts` (1 Claude call per outfit photo).
- In → out: unchanged (`types: string[] → string`).
- Change: ends with `Each type is "category/subcategory".` and the rules text (which starts "Choose the
  subcategory by these rules:").

**`pipeline/import_wardrobe.py`: changed**

- Does: imports new photos; gains a way to tag every existing item again with the current prompt.
- Change: a re-tag option that updates each item's tags in place (same id, so outfits keep their items).

## 5 Design Decisions & Trade-offs

### Core

**1. Experiment first, then write the rules into the app**

- Problem: no one can know in advance which rule wording works; a rule can fix one photo and break another.
- Options:
  - Write rules from intuition, ship, then measure.
  - Try throwaway prompts on all 204 photos, keep the version that works, then ship it.
- Choice: experiment first.
- Why: experiment 2 fixed 5 photos and broke 5 others (denim shorts became jeans). Only testing on all photos showed it.
- Cost: about $0.50 of throwaway runs (done).

**2. The rule order: fabric and function first for tops, shape first for shoes**

- Problem: the folders mix rules (fleece = fabric, rainjacket = function, coat = length), so one item can fit two.
- Options:
  - Fabric and function first, then length.
  - Length first, then fabric.
- Choice: tops: down, fleece, rainjacket, blazer, sweater (knitted) first, then jacket (short) or coat (long).
  Shoes: shape first (boots, sandal, running_shoes, sneaker), the rest is leather_shoes. Anything short is shorts.
- Why: it matches how the user already sorts their clothes (a long down coat is in `down`).
- Cost: the rule depends on Claude reading the fabric right (the fleece hoodie broke in experiment 1 until the
  photo and the fleece definition were clearer).

**3. Short definitions instead of renaming folders**

- Problem: some names are vague to Claude: `tops` is any top in English; `vest` is a tank top in British English.
- Options:
  - Rename folders (`tops` → `camis_tanks`).
  - Keep names, add a one-line definition each.
- Choice: definitions.
- Why: no folder moves, no cloud sync, and the effect of the words can be measured on their own.
- Cost: the definitions must be kept up to date when folders change.

**4. One shared file with the exact tested text, read by both Python and the web app**

- Problem: the tagger and the outfit-photo step must agree, or matching looks in the wrong subcategory.
- Options:
  - The exact text in one JSON file in `web/`.
  - One definition per subcategory, with code that builds the text.
- Choice: the exact text.
- Why: the wording that ships is the wording that scored 204/204; building it from parts would need a new experiment.
- Cost: editing the rules means editing one block of text; Python reads a file from `web/`.

### Good to know

- All 204 cloud items are tagged again once after the change, so the Wardrobe page shows the new subcategories.
- Rules were written while looking at these 204 photos, so new clothes are the real test.
- Noise: two runs of each tested prompt gave the same subcategories (0 differences).

### Builder's call

- Name and form of the re-tag option; how the JSON is read in Python; how the outfit check script is run.

## 6 Failure Handling & Risks

| What can fail                                                                         | Effect                                                                  | How it's handled                                                                                 |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Rules help tagging but hurt outfit photos (different prompt, maybe a different model) | Outfit pieces get a wrong type, matching looks in the wrong subcategory | Checked on the 8 saved outfits (2 runs): 32/32 without, 30-31/32 with; a partly visible backpack is missed. Accepted; issue #20 |
| The two prompts drift apart                                                           | Wardrobe and outfit photos disagree                                     | One file; a test checks both prompts contain its text                                            |
| Rules file missing when tagging                                                       | Tags made without rules                                                 | `tagger.py` stops with an error instead of tagging                                               |
| Re-tag stops halfway (network) | Some items have new tags, some old | Each item is saved on its own, so nothing is lost; running it again re-tags all items (204 calls) |
| A future folder has no rule                                                           | Claude falls back to the name alone                                     | Accepted; add a rule when an eval shows a problem                                                |

## 7 Code Impact

- `closet-agent/web/src/lib/subcategoryRules.json`: new; the rules text.
- `closet-agent/pipeline/tagger.py`: the tagging prompt (an LLM prompt) adds the rules.
- `closet-agent/web/src/lib/llm/prompts/outfit.ts`: the outfit analysis prompt (an LLM prompt) adds the rules.
- `closet-agent/pipeline/import_wardrobe.py`: re-tag option; updates rows in `items` (SQL `UPDATE`, via `db.py`).
- `closet-agent/pipeline/db.py`: a function to update one item's tags.
- Tests in `closet-agent/pipeline/tests/` and `closet-agent/web/tests/`.
- No new dependencies.
