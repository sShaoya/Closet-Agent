# Learning: subcategory rules

Focus: building with AI. Interview on 2026-12-17, after the change was merged and deployed.

## The three questions, in short

1. **When Claude and your label disagree, who is wrong?** Compare both with the written rule, not with each other.
   The one that breaks the rule is wrong: the waistcoat in `tops` and the sherpa coat in `coat` were folder mistakes.
   If no rule covers the item, or two rules clash, neither is wrong: you decide the rule first (denim shorts led to
   "short = shorts").
2. **Why rules → labels → prompt, in that order?** Change one thing at a time. If the prompt changes while the labels
   still follow the old rules, a correct answer counts as a mistake (sherpa coat: label `coat`, Claude `fleece`), the
   score drops, and you might throw away a good rule.
3. **Did the prompt help, or was it luck?** Compare the size of the change with the noise you measured, per field, and
   check which photos changed. Colour: +1 photo, noise 4 photos, not targeted: noise. Subcategory: +2 photos, noise 0,
   exactly the targeted photos, same in both runs: real.

## Summary

| Point              | In one line                                                                          | Where                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Problem            | Claude saw only folder names; when two fit (fleece vs sweater), it guessed           | `experiments.md`: 200/204                                                                                              |
| How it works       | One rules text, added to both prompts                                                | `closet-agent/web/src/lib/subcategoryRules.json`, `pipeline/tagger.py` (`PROMPT`), `web/src/lib/llm/prompts/outfit.ts` |
| Why this approach  | Experiment first; ship the exact text that scored 204/204                            | `experiments.md`, v1 → v3                                                                                              |
| How parts interact | Tagger and outfit photos must agree, or matching looks in the wrong subcategory      | `web/src/lib/matching.ts` (`candidatesFor`)                                                                            |
| Trade-offs         | Longer outfit prompt: a partly visible backpack is missed; rules fit today's clothes | issue #20                                                                                                              |

## Weak spots to keep practising

- Read the rule text before deciding who is wrong (twice a conclusion came before the check: denim shorts, down vest).
- Noise is per field: "it could be noise" needs the measured number behind it.

## What the interview found

The user noticed that v3 never says which upper-body group wins when an item fits both (long down vest: `down`,
`vest` or `coat`?). New design, a decision flow where the first "yes" wins: material/fill → occasion/use → shape, then
length. Lower body, shoes and accessories need the same. Recorded in issue #11; not live yet.
