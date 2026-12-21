# Learning: outfit eval

Learning focus: building with AI. Interview on 2026-12-20.

| Question                                                             | Answer                                                                                                                                       | Where to look                                               |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Why does a score on the tuning photos look better than the real one? | Overfitting: the prompt was changed until those photos' mistakes went away                                                                   | `design.md`, decision 2                                     |
| How does the test stay honest when dev and test share items?         | The 7 app photos go to dev; the test report adds recall for items never seen in dev; the split is made once, balanced, new photos go to test | `web/src/lib/outfitEval.ts`: `splitPhotos`, `scoreSavedRun` |
| Which step do you fix for the wrong jeans?                           | The first step that fails, in order: not seen or wrong subcategory → step 1; not in the look-alikes → step 2; else step 3                    | `web/src/lib/outfitEval.ts`: `scorePhoto`, `pair`           |
| Why measure before the colour rules, and what else to check?         | A baseline to compare with; noise (two runs per side); and every score, not only colour                                                      | `design.md`, results table                                  |

**Fine points**

- A step 2 miss can start in step 1: a wrong colour pushes the right item down the look-alike list.
- Step 3 clues: the item's place in the list, and the confidence line ("medium" was right only 35–57% of the time).

**Weak spot:** check all the scores, not only the one you're improving. Here the colour rules didn't change colour
accuracy, but step 1 saw about 4 fewer pieces (cost) and precision went up (gain).
