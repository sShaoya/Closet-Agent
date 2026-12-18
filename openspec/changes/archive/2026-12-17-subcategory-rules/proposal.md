# Proposal: subcategory rules

## Why

Claude chooses a subcategory from folder names alone. When two names both fit, it guesses: the striped fleece
cardigan becomes `sweater`, a sherpa fleece coat becomes `coat`, backless clogs become `leather_shoes`. Today 4 of 204
wardrobe photos are in the wrong subcategory. The outfit-photo step guesses the same way, so a worn piece can be
looked for in the wrong subcategory. Throwaway experiments on all 204 photos found rules that give 204/204
(`experiments.md`), so now they can go into the app.

## What Changes

- One shared rules text, `web/src/lib/subcategoryRules.json`: fabric and function first for tops, shape first for
  shoes, anything short is shorts, plus one-line definitions for names that are easy to confuse (`tops`, `vest`,
  `jeans`, `leather_shoes`, ...). It is the exact text that scored 204/204.
- The wardrobe tagger (`pipeline/tagger.py`) adds the rules to its prompt.
- The outfit-photo analysis (`web/src/lib/llm/prompts/outfit.ts`) adds the same rules to its prompt.
- The import script gets a re-tag option: tag every existing item again with the current prompt, keeping each item's
  id, so saved outfits keep their items. Run once after the change (204 Claude calls, about $0.07).
- The eval cache is refreshed so `npm run eval` scores the new prompt (119 calls, about $0.04).

Out of scope: colour and pattern rules (change `improve-color-pattern-accuracy`), new folders or renames, and the
photo-to-photo matching step (`matchItem`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wardrobe-catalog`: subcategories are chosen with the user's written rules; existing items can be tagged again
  without losing their id.
- `outfit-logging`: each worn piece's type is chosen with the same rules as the wardrobe, so matching looks in the
  right subcategory.

## Impact

- Code: `pipeline/tagger.py`, `pipeline/import_wardrobe.py`, `pipeline/db.py`,
  `web/src/lib/llm/prompts/outfit.ts`, new `web/src/lib/subcategoryRules.json`, tests in both.
- Data: all 204 rows in the cloud `items` table get new tags once (same ids). No schema change.
- Claude calls per user action: unchanged. Each prompt is about 400 tokens longer.
- No new dependencies.

## Learning

Focus: **building with AI**. Questions to answer without looking when the change is done:

1. When Claude and your label disagree, how do you decide which one is wrong?
2. Why write the rules first, then fix the labels, and only then change the prompt?
3. How do you know a prompt change really helped and wasn't luck?
