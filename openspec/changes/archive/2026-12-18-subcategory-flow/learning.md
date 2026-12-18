# Learning: subcategory flow

Focus: building with AI. Interview on 2026-12-18, after the change was merged and deployed.

## The three questions, in short

1. **Why does "first yes wins" remove the "which group wins?" problem, and what new decision does it force?** Before,
   all groups were equal, so an item that fit two (long down vest: `down`, `vest`, `coat`) was decided by feel. Now
   the first step that fits decides, and later steps are never read. The new decisions: the order of the steps, and
   the last step as the fallback for everything else (the reviewer found a gap there: long-sleeve tees, sweatshirts
   and polos fell through to `jacket`).
2. **How do you test a rule for clothes you don't own yet?** A text question tests only the rule's logic and order:
   it already contains your words ("woven", "brushed"), so it skips the step where Claude has to see the item and
   name it, which is where the real errors came from ("rain coat" → `coat`). For a real answer, photograph the item,
   tag it twice, and read what Claude called it.
3. **A longer prompt missed a backpack before; this longer one missed nothing new. What does that say?** One piece out
   of 32 is the same size as the noise (the shorter prompt also moved by 2 between runs), and the backpack is a
   partly visible, borderline item. So length is not proven to hurt. Practical rule: add a rule only after a real
   photo gets it wrong (accessories: 51/51 with no rules, so no lines added).

## Summary

| Point              | In one line                                                                                       | Where                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Problem            | An item fit two groups, and Claude picked one by feel                                             | `design.md` 1                                                                        |
| How it works       | Step 0 picks the category; then numbered steps in that category's tag, the first "yes" wins       | `closet-agent/web/src/lib/subcategoryRules.json`                                     |
| Why this approach  | The order is visible on every line; format A kept the sun hoodie right, B didn't                  | `experiments.md`                                                                     |
| How parts interact | Tagger and outfit prompt share one text; matching looks only in the same subcategory              | `pipeline/tagger.py`, `web/src/lib/llm/prompts/outfit.ts`, `web/src/lib/matching.ts` |
| Tests              | Unit test checks the class names in each tag; real photos × 2 check the behaviour                 | `pipeline/tests/test_tagger.py`, `experiments.md` 13                                 |
| Trade-offs         | You must choose the order and the fallback; class names act like rules; length is the weakest cue | `design.md` 5–6                                                                      |

## Weak spots to keep practising

- Text tests vs photo tests: the limit was found after a hint; the closing case (brushed wool overshirt) was right.
- Noise vs a real effect: needed a hint. Before blaming a change, compare it with the run-to-run noise and look at
  which item flipped.
