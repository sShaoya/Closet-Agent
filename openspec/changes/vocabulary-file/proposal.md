# Proposal: taxonomy file

## Why

The taxonomy (categories, subcategories, colours, patterns) is defined in several places: Python reads the Mac
folders, the web app reads the database, and the colours are written twice. They can disagree, and the folders can't
be flattened while they define the categories. Issue 21, spec 1.

## What Changes

- New `web/src/lib/taxonomy.json`: categories → subcategories (in tab order), colours with what each covers,
  patterns with what each means. The only place they are defined.
- Python (`vocab.py`: tagger, import, label pages, eval) and the web app (Wardrobe, Stats, outfit photos,
  recommendations) read it.
- The import imports only from folders the file lists, and warns about any other folder.
- The Wardrobe tab order comes from the file instead of a hard-coded list.
- The prompts Claude gets stay identical, so no re-tagging or eval refresh.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `wardrobe-catalog`: the taxonomy file, not the folders, defines categories, subcategories, colours and patterns;
  the import warns about folders the file doesn't list.
- `wardrobe-browsing`: tab order comes from the taxonomy file.

## Impact

- Code: `pipeline/vocab.py`, `pipeline/import_wardrobe.py`; web `lib/wardrobe.ts`, new `lib/vocab.ts`,
  `lib/llm/outfit.ts`, `lib/db/items.ts`, the pages that call `taxonomy()`; tests and the e2e seed.
- No database change, no prompt change, no Claude calls, no new dependencies.

**Out of scope:** warmth levels and the subcategory rules text (each already in one place); flattening the folder and
dropping `folder_*` (issue 21 specs 2 and 4).

## Learning

Focus: **building with AI**. Questions to answer without looking when the change is done:

1. Why does the list of subcategories count as part of the prompt, and what must you re-run after changing it?
2. Before this change, what could go wrong because Python read the folders and the web app read the database?
3. Why a plain file in git, and not a table in the database?
