# Test plan: recommend-must-have

## For you (approve this layer)

**The question:** when you choose a piece, is it always in the outfit that you see?

**How the tests work:** tests 1 to 12 use fake clothes, a fake Claude and a fake weather service. They are free. Test 13 uses
the real Claude.

The diagram shows only the places where the app can take a different path. Tests 8, 9, 11, 12 and 13 check something else,
so they are not in it:

```mermaid
flowchart TD
  A{Do you own a brown jacket?} -->|no| T6[Not found: test 6]
  A -->|yes| W{Did you add a word that the app can't find in the names?}
  W -->|yes, for example leather| T5[The app tells you: test 5]
  T5 --> T3[You see pictures and click one: test 3]
  W -->|no| N{How many pieces match?}
  N -->|1| T4[It is chosen, no click: test 4]
  N -->|2 or more| T3
  T3 --> B{Did you choose two pairs of shoes?}
  T4 --> B
  B -->|yes| T7{Use both? test 7}
  T7 -->|choose again| T3
  T7 -->|use both| M{Can the app make an outfit?}
  B -->|no| M
  M -->|no weather or an error| T10[You read why and can click again: test 10]
  M -->|yes| C{Is your piece in the outfit?}
  C -->|yes| T1[You see the outfit: test 1]
  C -->|no| R{Claude tries again. Is it there now?}
  R -->|yes| T2[You see the outfit: test 2]
  R -->|no| T2b[The app says it failed: test 2]
```

**1. Test scenario:** After I choose my chore jacket, I get an outfit that has it, and I can also read its name at the start of the reply.

- How we test it: Let the fake Claude leave the jacket out of its shortlist. Check that the jacket still reaches the last step and the outfit.

**2. Test scenario:** When Claude forgets my jacket, I still get an outfit with it, or the app tells me that it failed. I never get an outfit without it.

- How we test it: Let the fake Claude forget the jacket once, then twice. Count the calls: never more than one extra.

**3. Test scenario:** When I write "my brown jacket", I can see all my brown jackets and click one, and the outfit starts.

- How we test it: In a real browser, show several jackets, click one, and check which piece the page sends. Do it again with two pieces: the outfit must wait for the second click.

**4. Test scenario:** When only one piece matches, such as "my brown chore jacket", I can see it before the outfit is ready, and I don't need to click.

- How we test it: Search for "chore" in a wardrobe with two brown jackets: only one may come back. In a real browser, delay the outfit and check that the picture is already there.

**5. Test scenario:** I ask to wear my brown leather jacket. The app says it can't tell which jackets are made of leather. It shows me all my brown jackets and waits for me to choose.

- How we test it: The app looks for "leather" in the short name under each photo. Use names without that word. Do it with two brown jackets, and again with only one. Both times the app must wait for my click.

**6. Test scenario:** When I name a piece that I don't own, the app tells me which one it couldn't find.

- How we test it: Ask for a brown jacket and purple boots, with no purple boots in the wardrobe.

**7. Test scenario:** When I choose two pairs of shoes, the app asks me first, and I can use both or choose again.

- How we test it: In a real browser, choose boots and sneakers. Try both answers. Also check two bottoms, two dresses, and a jacket with shoes, which must not ask.

**8. Test scenario:** When I choose a jacket that I wore yesterday, I get it, and I still don't get other clothes from yesterday.

- How we test it: Save an outfit for yesterday with the jacket and a shirt. Only the jacket may come back.

**9. Test scenario:** When I choose my black jacket and say "no other black", I get that jacket and nothing else that is black.

- How we test it: Put a black jacket, black shoes and brown shoes in the wardrobe. Check what Claude is offered.

**10. Test scenario:** When the outfit fails after my click, I can read why, and I can click again.

- How we test it: In a real browser, let the first request fail and the second work. Also send a piece that no longer exists.

**11. Test scenario:** After I get an outfit with my jacket, I can write "No jeans", and I keep the jacket without choosing it again. I can also reload the page and still see my choice.

- How we test it: Check that the conversation keeps the chosen piece, and that the app starts at once when Claude names it again.

**12. Test scenario:** When I ask without naming a piece, everything works as before.

- How we test it: Run all of today's tests again.

**13. Test scenario:** When I name a piece in my own words, Claude understands it, and it also knows when an old choice ends.

- How we test it: Send 12 new messages and the 21 old ones to the real Claude. For example: "style my brown chore jacket", "我想穿棕色夹克", "my black jacket but no other black", "No jeans" after a choice, and a new question the next morning.

### Your decision

Are these the situations you worry about, and is one missing?

**Not tested, and why**

- If the outfit looks good around your piece: that is Claude's taste.
- If Claude warns you about the weather: it is Claude's own text. The temperature is always there.
- Every possible sentence: 33 messages are only a sample. You see the pictures, so you can see a mistake.

**Manual checks**

- [x] The 33 messages with the real Claude: 33 calls. Result on 2026-12-31 with Haiku 5.5: Claude understood all 33. Our code refused 1 of them (a piece number without a name); fixed, with a test that uses that answer. Not run with Opus 5.6, the model that the app uses.
- [x] In the app with a copy of your clothes: "my brown jacket", a click, then "No jeans" (6 calls). Done on 2026-12-31 with Haiku 5.5: both outfits have the chosen jacket.
- [ ] After the deploy, on your phone: choose one piece

## For the builder

Unit tests go in `web/tests/`, browser tests in `web/e2e/`. Claude and the weather are faked; the e2e tests answer
`/api/chat` and `/api/recommendations` with `page.route`.

| #   | Test case                                                                                                                                                      | Requirement                                                                     | Where                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | Call 2 omits the piece: it is still in call 3's candidates, at most 16 in total; the reply starts "With your …"; 2 `askJson` calls                             | Chosen pieces are always in the outfit; Keep Claude calls bounded               | `recommend.test.ts`, `llm-recommend.test.ts`                          |
| 2   | Missing once: 3 `askJson` calls, the last one names the piece, outfit shown. Missing twice: 3 calls, message, no image. Incomplete but piece present: no retry | Chosen pieces are always in the outfit; Keep Claude calls bounded               | `recommend.test.ts`                                                   |
| 3   | Click sends the right id; with two rows nothing is sent until both are chosen                                                                                  | The user chooses the exact piece                                                | new `pieceChoice.test.ts`, new `e2e/piece-choice.spec.ts`             |
| 4   | Tags + word gives one match; picture visible while `/api/recommendations` is pending; sent once, with no click                                                 | The user chooses the exact piece                                                | `findPieces.test.ts`, `e2e/piece-choice.spec.ts`                      |
| 5   | Word in no name = all tag matches and no automatic choice, also with one match; words without tags; recently worn clothes included                             | Find the pieces the user wants to wear                                          | new `findPieces.test.ts`, `llm-chat.test.ts`                          |
| 6   | One of two pieces has 0 matches: names it, no choice returned, 1 Claude call                                                                                   | Find the pieces the user wants to wear                                          | `llm-chat.test.ts`                                                    |
| 7   | Clash for 2 shoes, 2 lower_body, 2 dresses; none for 2 upper_body or the same id twice; both answers in the browser                                            | Ask before using pieces that can't be worn together                             | `pieceChoice.test.ts`, `e2e/piece-choice.spec.ts`                     |
| 8   | Chosen piece worn yesterday is offered; another item worn yesterday is not; the only unworn shoes rule still works                                             | A chosen piece wins over the other rules; Leave out recently worn items         | `recommend.test.ts`                                                   |
| 9   | Chosen black jacket with `must_not` black: the jacket stays, black shoes go                                                                                    | A chosen piece wins over the other rules; Leave out what the user does not want | `recommend.test.ts`                                                   |
| 10  | Route: no ids, wrong types, unknown id, invalid rule = 400 and no Claude call. Browser: an error, or a reply with no image, lets the user click again          | The user chooses the exact piece                                                | new `recommendRoute.test.ts`, `e2e/piece-choice.spec.ts`              |
| 11  | After an outfit, the API messages have the piece's number; `item_id` in the input = chosen already; an unknown `item_id` = not found; the card survives reload | Chosen pieces last for one request                                              | `chatHistory.test.ts`, `llm-chat.test.ts`, `e2e/piece-choice.spec.ts` |
| 12  | Existing tests in `recommend.test.ts`, `llm-chat.test.ts` and the e2e tests stay green                                                                         | Recommend today's outfit when asked                                             | existing                                                              |
| 13  | 33 messages with the expected input, some with an earlier conversation                                                                                         | Chosen pieces last for one request; Stay within the app's scope                 | `scripts/rules-eval.mts` (paid, by hand)                              |

Left out: a component test for the card. The project has no component test setup, and the e2e tests cover the card.

SPEC GAPs: none left. Two were found and added to the spec: a word that no name has never starts an outfit by itself, and the
pictures can be used again after a failure.
