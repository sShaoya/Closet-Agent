# Design: taxonomy file

## 1 Context & Scope

Issue 21, spec 1. The **taxonomy** (every allowed tag value: categories, subcategories, colours, patterns) is defined
in several places today, and they can disagree.

| Today                                                                     | After                                                                 |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Python reads categories from the Mac folder tree (`vocab.read_taxonomy`)  | Python reads `taxonomy.json`                                          |
| The web app reads them from the database (`folder_*` of imported items)   | The web app reads `taxonomy.json`                                     |
| Colours written twice (`vocab.py`, `wardrobe.ts`); patterns in `vocab.py` | Colours (with what each covers) and patterns in `taxonomy.json`       |
| Tab order hard-coded in the web app (`CATEGORY_ORDER`)                    | Tab order = order in the file                                         |
| A new folder appears to Claude at once, to the app only after an import   | A folder the file doesn't list: the import warns and skips its photos |

**Goals**

- One place for the taxonomy, read by Python (tagger, import, label pages, eval) and the web app.
- The first step towards the flat folder (issue 21, spec 2): the folders stop defining anything.

**Out of scope**

- Warmth levels and the subcategory rules text: each already lives in one place.
- Flattening the folder, dropping `folder_*` (specs 2 and 4). The import still walks the folders.

**Constraints and LLM calls**

- No change in calls. The prompts Claude gets stay identical (see 5), so no re-tagging or eval refresh
  is needed.

## 2 High-Level Architecture

```mermaid
flowchart LR
  F["taxonomy.json<br/>categories, subcategories,<br/>colours, patterns"] --> V["vocab.py"]
  F --> W["lib/vocab.ts"]
  V --> T["tagger.py prompt"]
  V --> I["import_wardrobe.py<br/>walks listed folders"]
  V --> L["label / review pages, eval"]
  W --> UI["Wardrobe tabs, Stats"]
  W --> O["outfit-photo prompt"]
```

- `taxonomy.json`: the only list. Order of categories = tab order; colours keep today's order.
- `vocab.py`: loads the file for every Python script (same names as today: `TAXONOMY`, `COLORS`, `PATTERNS`, …).
- `lib/vocab.ts` (web): loads the file; replaces `taxonomy()` from the database and the colour list in `wardrobe.ts`.
- `import_wardrobe.py`: imports only from folders the file lists; warns about others.

## 3 Key Workflows

Adding a subcategory, e.g. `vest`:

```mermaid
sequenceDiagram
  participant U as User
  participant F as taxonomy.json
  participant I as import_wardrobe.py
  participant C as Claude (Haiku)
  U->>I: puts photos in upper_body/vest/, runs the import
  alt vest not in the file
    I-->>U: warning "upper_body/vest is not in taxonomy.json: 2 photos skipped"
  else vest added to the file (and committed)
    I->>C: tag, with vest among the allowed answers
    C-->>I: upper_body / vest
  end
```

After editing the file, the web app shows the new tab once it is deployed (the file is part of the app).

## 4 Component Design & Interfaces

**`closet-agent/web/src/lib/taxonomy.json`: new**

- Does: the taxonomy. `categories`: category → ordered subcategories (a category without subcategories lists only
  itself, e.g. `"dress": ["dress"]`); `colors`: colour → what it covers; `patterns`: pattern → what it means.
- Called by: `vocab.py` (by path, like `subcategoryRules.json` today) and `lib/vocab.ts` (import).

**`closet-agent/pipeline/vocab.py`: changed**

- Change: `TAXONOMY`, `COLOR_FAMILIES`, `PATTERNS`, `PATTERN_TEXT` come from the file instead of the folders and
  constants. `read_taxonomy()` is removed.

**`closet-agent/pipeline/import_wardrobe.py` (`find_images`, `import_all`): changed**

- Change: walks only the folders the file lists; a folder under `wardrobe/` that the file doesn't list → one warning
  with the number of photos skipped.

**`closet-agent/web/src/lib/vocab.ts`: new** (replaces `taxonomy()`, `taxonomyFrom`, `CATEGORY_ORDER`,
`COLOR_FAMILIES` in `wardrobe.ts`)

- In → out: the file → `Taxonomy` (same type as today) and the colour list.
- Change: `listFolders()` in `lib/db/items.ts` is no longer used by the app.

## 5 Design Decisions & Trade-offs

### Core

**1. What the file holds**

- Problem: "one place" must say what counts as the taxonomy.
- Options:
  - Categories and subcategories only: leaves the colours written twice.
  - Every allowed tag value: categories, subcategories, colours (with what each covers), patterns.
  - Everything Claude is told about tags, including warmth levels and the subcategory rules text.
- Choice: every allowed tag value (the user: "taxonomy includes colors and patterns").
- Why: fixes both duplicates; warmth and the rules already live in one place each.
- Cost: the rules text stays in its own file (`subcategoryRules.json`).

**2. When the file and reality disagree**

- Problem: photos and stored items can use a value the file doesn't list.
- Choice (rule: the file decides what may be tagged; nothing stored disappears silently):
  - A Mac folder not in the file: the import warns and skips its photos (Claude couldn't answer it anyway).
  - A stored item whose subcategory is not in the file: still shown, in a tab at the end under its own name (today's
    behaviour of `groupItems`).
  - Claude answers a value not in the file: rejected by the tagger's existing check.

### Good to know

- Tab order comes from the file; subcategories keep today's alphabetical order when the file is first written.
- The import still walks the Mac folders, but only those the file lists, until spec 2 flattens them.
- Changed after review: a subcategory listed in the file but with no folder yet is simply empty (the import and the
  label page used to crash on it). The chat's item picker shows only categories and subcategories that have items
  (`usedTaxonomy`), as before; the Wardrobe already did.
- The prompts stay byte for byte the same (approved by the user). The tagger lists categories alphabetically today and the
  outfit prompt in tab order; each keeps its own order, checked by a test that compares the prompt text before and
  after. So no Claude calls are needed to verify this change.

### Builder's call

- File name `taxonomy.json`, in `web/src/lib/` next to `subcategoryRules.json`.

## 6 Failure Handling & Risks

| What can fail                                  | Effect                                 | How it's handled                             |
| ---------------------------------------------- | -------------------------------------- | -------------------------------------------- |
| The file has a typo or is missing              | Every script and the app fail to start | A test loads it and checks its shape         |
| A folder is renamed but the file isn't updated | Its photos are not imported            | Warning names the folder and the photo count |
| A subcategory is removed from the file         | Its items stay, in a tab at the end    | Accepted; the import warns about the folder  |
| A prompt changes by accident (order, spaces)   | Tag accuracy could shift unnoticed     | Prompt text compared before/after in a test  |

## 7 Code Impact

- New: `web/src/lib/taxonomy.json`, `web/src/lib/vocab.ts`.
- Changed: `pipeline/vocab.py`, `pipeline/import_wardrobe.py`, `web/src/lib/wardrobe.ts`, its callers that use
  `taxonomy()` (Wardrobe, Stats, `/api/items`, `ootd.ts`, `recommend.ts`), `web/src/lib/llm/outfit.ts` (colour
  list), `web/src/lib/db/items.ts` (`listFolders` removed), tests and the e2e seed.
- No SQL changes, no prompt changes, no new dependencies.
