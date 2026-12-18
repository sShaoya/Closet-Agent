# Proposal: subcategory flow

## Why

The rules from `subcategory-rules` define each subcategory, but they never say which one wins when an item fits two.
A long down vest is `down`, `vest` and `coat` at once; a sleeveless knit top is `sweater` and `tops`. The user
designed an ordered flow per category, where the first "yes" wins. Experiments on all 204 wardrobe photos found a text
for it that scores 204/204 in two runs (`experiments.md`), so it can go into the app.

## What Changes

- New text in `web/src/lib/subcategoryRules.json` (same file, same two readers): step 0 picks the category; then each
  category's numbered steps sit in their own tag, and only that tag's rules apply.
  - Upper body: fabric → occasion → shape → length (judged by the side pockets).
  - Lower body: skirts → shorts (at or above the knee) → jeans (denim) → pants.
  - Shoes: sandal → running_shoes → sneaker → boots → dress_shoes.
  - Accessories and dresses: no rules.
- **BREAKING** (class names): `rainjacket` → `raincoat`, `leather_shoes` → `dress_shoes`, `hoodie` removed (its two
  photos are now `jacket`). Folders, cloud rows, Storage keys and labels were moved during the experiments.
- Re-tag every item once with the new text (204 Claude calls, same ids, outfits keep their items).
- Refresh the eval cache so `npm run eval` scores the new text (about 119 calls).
- Outfit-photo check with the new text (8 saved outfit photos, 32 pieces; 2 runs × 16 calls = 32 Opus calls).

Out of scope: a field where Claude writes its steps before answering (tried; caused refusals; follow-up), rules for
accessories and dresses, colours and pattern (`improve-color-pattern-accuracy`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wardrobe-catalog`: subcategories follow ordered steps per category, and the subcategory names change.

## Impact

- Code: `web/src/lib/subcategoryRules.json` (text), `pipeline/tests/test_tagger.py` (rules check). No other code.
- Data: all 204 cloud `items` rows get new tags once. No schema change.
- Claude calls per user action: unchanged. The rules text is about 250 tokens longer than v3.
- No new dependencies.

## Learning

Focus: **building with AI**. Questions to answer without looking when the change is done:

1. Why does an ordered "first yes wins" flow remove the "which group wins?" problem, and what new decision does it
   force you to make instead?
2. How do you test a rule for clothes you don't own yet?
3. In `subcategory-rules`, a longer prompt made outfit photos miss a backpack; this text is longer again and missed
   nothing new. What does that tell you about adding more rules to a prompt?
