# Tasks: recommend-must-have

Paths are under `closet-agent/web/`. After each task: `npm run lint && npm run typecheck && npm test`.

## 1. Find the piece

- [x] 1.1 Find the clothes for one wanted piece (case 5); verify with `npm test -- findPieces`
  - Files: new `src/lib/findPieces.ts`, `src/lib/types.ts`, `src/lib/itemRules.ts`, new `tests/findPieces.test.ts`
  - Interfaces: `WantedPiece = ItemRule & { name: string; words?: string[]; item_id?: number }`;
    `findPieces(wanted: WantedPiece, items: Item[]): { items: Item[]; isExact: boolean }`. Export `matches` from `itemRules.ts`.
  - Rules: `item_id` finds that item only. Else tags, then every word must start a word of `tags.item_type`, in any case.
    Words that no name has: all tag matches with `isExact: false`. Words without tags: search all names, no fallback.
  - Failing tests first: 2 brown jackets, "workwear zip-front chore jacket" and "waxed field jacket":
    words `["chore"]` gives the first with `isExact: true`; words `["leather"]` gives both with `isExact: false`

## 2. Keep the piece

- [x] 2.1 Claude is told which pieces must be in the outfit (case 1); verify with `npm test -- llm-recommend`
  - Files: `src/lib/llm/recommend.ts`, `src/lib/llm/prompts/recommend.ts`, `tests/llm-recommend.test.ts`
  - Interfaces: `chooseCandidates(weather, closet, allowed, mustHave: Item[] = [])`;
    `pickOutfit(weather, candidates, mustHave: Item[] = [], forgotten: Item[] = [])`
  - Code puts `mustHave` first in the candidates and cuts the list at 16. With no `mustHave`, both prompts stay exactly as today.
  - The pick prompt: use all of them, also if the combination is unusual, and say it in `reason` if one doesn't suit the weather
  - Failing test first: Claude answers 16 other ids; the candidates are the chosen piece plus the first 15
- [x] 2.2 The recommender keeps the chosen pieces, checks them and asks once more (cases 1, 2, 8, 9, 12); verify with `npm test -- tests/recommend.test.ts`
  - Files: `src/lib/recommend.ts`, `tests/recommend.test.ts`
  - Interfaces: `recommendOutfit({ mustHave?: Item[], mustNot?, now?, fetchFn? })`
  - Chosen pieces skip the "recently worn" and `removeMatching` steps, and count for the complete-outfit checks
  - Retry only when a chosen piece is missing, and only `pickOutfit`. After the last answer, run the complete-outfit check as today.
  - Texts: the reply starts "With your white shirt and brown boots." before the rules line. Missing twice:
    "I couldn't make an outfit with your white shirt. Please try again."

## 3. Ask and start

- [x] 3.1 The choice as data: pick, remove, clash, complete (cases 3, 7); verify with `npm test -- pieceChoice`
  - Files: new `src/lib/pieceChoice.ts`, `src/lib/types.ts`, new `tests/pieceChoice.test.ts`
  - Interfaces: `PieceRow = { name: string; options: ItemSummary[]; pickedId: number | null }`;
    `PieceChoice = { rows: PieceRow[]; mustNot: ItemRule[]; status: "choosing" | "working" | "done" }`;
    `pickPiece(choice, rowIndex, itemId)`, `removeRow(choice, rowIndex)`, `chooseAgain(choice)` (clears the clashing rows),
    `chosenItems(choice): ItemSummary[]` (each item once), `isChoiceComplete(choice): boolean`, `clashText(choice): string | null`
  - Failing test first: boots and sneakers give `"You chose two pairs of shoes"`; the same boots in two rows give `null`
- [x] 3.2 The chat tool takes the wanted pieces and answers with the choice (cases 5, 6, 11, 12); verify with `npm test -- llm-chat`
  - Files: `src/lib/llm/recommendTool.ts`, `src/lib/llm/chat.ts`, `tests/llm-chat.test.ts`
  - Input: required `must_have: WantedPiece[]`; an entry with no tags, words or `item_id` is refused. Existing test inputs get
    `must_have: []`; their assertions don't change.
  - `chat()` also returns `choice?: PieceChoice`. Order: unclear input, word with no tag, piece not found, choice. An empty
    `must_have` recommends directly, as today.
  - `pickedId` is set only when one item matches and `isExact` is true
  - Texts: "Which one?"; with every row picked, "I found your brown chore jacket."; not found: "I couldn't find purple boots. Can you describe it in
    other words?"; no name has the word: `I can't tell if any of these is "leather". Which one do you mean?`
- [x] 3.3 The chat prompt explains wanted pieces (part of case 13); verify with `npm test -- llm-chat`
  - Files: `src/lib/llm/prompts/chat.ts`, `tests/llm-chat.test.ts`
  - One entry for each piece; a word that no tag has goes in `words`; `item_id` only from a note in the conversation; pieces stay
    while the outfit is improved and end with a new question; "style my jacket" is in scope
- [x] 3.4 The request that starts the outfit after the click (case 10); verify with `npm test -- recommendRoute`
  - Files: new `src/app/api/recommendations/route.ts`, `src/lib/llm/recommendTool.ts`, new `tests/recommendRoute.test.ts`
  - Interfaces: `POST /api/recommendations { itemIds: number[], mustNot: ItemRule[] }` gives `{ text, image? }`, behind `withAuth`.
    Export `isRuleList(value: unknown): value is ItemRule[]` from `recommendTool.ts`.
  - 400 for bad input; a missing item says "That piece isn't in your wardrobe any more."; Claude errors as in `api/chat/route.ts`

## 4. Show it

- [x] 4.1 The browser keeps the choice and the note for Claude (case 11); verify with `npm test -- chatHistory apiClient`
  - Files: `src/lib/types.ts`, `src/lib/chatHistory.ts`, `src/lib/apiClient.ts`, `tests/chatHistory.test.ts`, `tests/apiClient.test.ts`
  - Interfaces: `Attachment` gets `{ type: "choice"; choice: PieceChoice }`; `setChoice(index, choice)`;
    `startOutfit(choice: PieceChoice): Promise<{ text: string; image?: string }>`;
    `choiceNote(choice): string` gives `"[I chose: #151 workwear zip-front chore jacket]"`
- [x] 4.2 The pictures, the click and "Use both?" (cases 3, 4, 7, 10, 11); verify with `npm run test:e2e`
  - Files: new `src/components/chat/choice/PieceChoice.tsx` and `PieceRow.tsx`, `message/AssistantMessage.tsx`,
    `message/ChatMessageView.tsx`, `Chat.tsx`, `useChatActions.ts`, `useChatHistory.ts`, new `e2e/piece-choice.spec.ts`
  - Reuse `ItemTile`. A picture is a button with the item's name, at least 44 px high. No `useEffect`: `sendText` starts the
    outfit itself when the choice arrives complete with no clash.
  - Status: "choosing", then "working" (buttons off), then "done" when an image comes back. An error or a reply with no image
    goes back to "choosing".
  - Only a finished outfit adds `choiceNote` and the reply text to the API messages

## 5. Check the whole flow

- [x] 5.1 Messages for the real Claude (case 13); verify with `npm test -- rulesEval` and the list without `--run`
  - Files: `scripts/rules-eval-messages.json`, `scripts/rules-eval.mts`, `src/lib/rulesEval.ts`, `tests/rulesEval.test.ts`
  - 12 new messages; `Expected` gets `mustHave?: WantedPiece[]`; `name` is not compared. Ask the user before `--run` (33 calls).
- [x] 5.2 Verify in the app with the verify skill
  - Files: `.claude/skills/verify/scripts/fake-claude.mjs` (a message with "my …"), `.claude/skills/verify/features/recommend-outfit.md`
  - Fake data first: click, one match, two pairs of shoes, not found, then "No jeans". On a phone-size screen too.
  - Then ask the user before `--real` (6 calls, 8 at most)
- [x] 5.3 Fix the review findings of 2026-12-31; verify with all unit and e2e tests
  - "Use both?" is not asked again for pieces that were chosen before
  - "New chat" is off while a reply is on its way; the chat stays busy when the user visits another page
  - At most 8 chosen pieces
  - Left open: "my brown leather chore jacket" shows all brown jackets, although one name has "chore"

`npm run eval` is not needed: tagging and outfit-photo matching don't change.
