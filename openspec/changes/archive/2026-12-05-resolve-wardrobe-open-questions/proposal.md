# Proposal

## Why

`wardrobe-browsing` ends with three open questions. All three are now decided, and one of them is a visible defect:
the Jeans tile in the real wardrobe has one item and reads "1 items".

## What Changes

- **Grouping:** the Wardrobe groups items by the category and subcategory Claude tagged them with, not by their
  folder. This is already how the page works; it becomes a requirement. Reason: outfit-photo matching uses the same
  labels, so the Wardrobe shows items where the agent looks for them. (The 4 photos whose folder disagreed were moved
  on 2026-12-05, so folders and labels now agree; keeping them aligned is the user's practice, not an app rule.)
- **Cover photo:** each tile shows a photo of one of its items. Picking it at random is allowed, not required.
- **Count wording (defect fix):** a one-item tile reads "1 item"; any other count reads "N items".
- The spec's "Open questions" section is removed.

0 Claude API calls.

**Out of scope**

- Count wording on other pages (e.g. Stats' "M of N items not worn").
- A fresh tagging eval after adding the `vest` folder.
- `wardrobe-catalog`: it still records each photo's folder next to Claude's label; unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wardrobe-browsing`: new requirement for grouping by tagged category; "Subcategory tiles with counts" now says
  what the cover photo is and how the count reads for one item.

## Impact

- `web/src/lib/format.ts` (a count-wording helper) and its test; `web/src/components/wardrobe/SubcategoryTiles.tsx`.
- `openspec/specs/wardrobe-browsing/spec.md` (open questions removed).
