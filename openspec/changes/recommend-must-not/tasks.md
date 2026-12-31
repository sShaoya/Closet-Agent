# Tasks: recommend-must-not

Paths are under `closet-agent/web/`. After each task: `npm run lint && npm run typecheck && npm test`.

## 1. Remove and name

- [x] 1.1 Remove the clothes that match a rule, and write the rules as text (cases 2, 3, 4, 8)
  - Files: new `src/lib/itemRules.ts`, `src/lib/types.ts`, new `tests/itemRules.test.ts`
  - Interfaces: `ItemRule = { types?: string[]; colors?: string[]; pattern?: string }`;
    `removeMatching(items: Item[], rules: ItemRule[]): Item[]`; `rulesText(rules: ItemRule[]): string`
  - Failing tests first: `rulesText([{types:["jeans"]},{colors:["black"]}])` is `"No jeans, no black."`;
    `[{types:["jacket","down","raincoat","fleece"],colors:["blue"]}]` is `"No blue jacket, down, raincoat or fleece."`

## 2. Use the rules

- [x] 2.1 The recommender removes the clothes before Claude chooses (cases 1, 6, 8, 10)
  - Files: `src/lib/recommend.ts`, `tests/recommend.test.ts`
  - Interfaces: `recommendOutfit({ mustNot?: ItemRule[], now?, fetchFn? })`
  - Order: weather, recently worn, `removeMatching`, then the check for a complete outfit
  - If the outfit is already incomplete without the rules, keep today's message
- [x] 2.2 The chat tool takes the rules and checks them (cases 5, 7, 9, 10)
  - Files: `src/lib/llm/chat.ts`, `tests/llm-chat.test.ts`
  - Input: `must_not: ItemRule[]` and `no_tag: string[]`; types, colors and patterns are enums from `taxonomy.json`
  - Check the input with `schemaErrors`, and refuse an empty rule. Join the rules of two calls in one reply.
- [x] 2.3 The chat prompt explains the rules
  - Files: `src/lib/llm/prompts/chat.ts`, `tests/llm-chat.test.ts`
  - Words mean the whole group; "jacket" can mean several types; send the full list each time; when rules end; what
    goes in `no_tag`

## 3. Check with the real Claude

- [x] 3.1 The check with 21 messages (case 11)
  - Files: new `scripts/rules-eval.mts`, `scripts/rules-eval-messages.json`, `src/lib/rulesEval.ts` (scoring), `tests/rulesEval.test.ts`
  - Without `--run` it only lists the messages: 0 calls
  - It calls only the chat step, never the recommendation: 1 Claude call per message. Ask the user before running it.
- [x] 3.3 Fix the review findings of 2026-12-30
  - A missing field is refused; the "couldn't put together" replies show the rules; an unreadable tool call scores as wrong
  - A word with no tag counts only for its own message: prompt, spec, and one more test message
  - Not run: the 21 messages with the real Claude after the prompt change. The user decided to skip it (2026-12-30).
- [x] 3.2 Verify in the app
  - Teach the verify skill's fake Claude one message with a rule, and update `features/recommend-outfit.md`
  - Done: fake data, and "No jeans" with `--real` (before the review fixes)
  - Not run: "No black" and "No leather" with `--real`. The user decided to skip them (2026-12-30).
