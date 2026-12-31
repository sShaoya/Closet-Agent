# Test plan: recommend-must-not

## For you (approve this layer)

**The question:** when you say what you don't want to wear, is it really never in the outfit?

**How the tests work:** tests 1 to 10 use fake clothes, a fake Claude and a fake weather service. They are free. Test 11
uses the real Claude.

**1. Test scenario:** When I say "no jeans", I never get jeans.

- How we test it: Use a wardrobe with jeans and other clothes. Check that Claude does not get the jeans in its list.

**2. Test scenario:** When I say "no jeans, no black", I get no jeans, and I also get nothing black, not even black shoes or a white shirt with black stripes.

- How we test it: Put these clothes in the wardrobe and check which ones are left.

**3. Test scenario:** When I say "no black jeans", I can still get blue jeans and black shoes.

- How we test it: Put black jeans, blue jeans and black shoes in the wardrobe. Only the black jeans must be gone.

**4. Test scenario:** When I say "no blue jacket", blue puffer, rain and fleece jackets are gone too.

- How we test it: Put one blue item of each type and one green jacket in the wardrobe. Only the green one must stay.

**5. Test scenario:** When I use a word that has no tag, such as "leather", the app tells me, and I get no outfit.

- How we test it: Send "no jeans, no leather". Check the reply, and check that Claude is not asked to choose clothes.

**6. Test scenario:** When my rule leaves no complete outfit, I can see which rule is the problem and what is missing.

- How we test it: Say that you don't want any type of shoes. Do it again when all shoes were worn yesterday: then the app must not blame the rule.

**7. Test scenario:** When Claude sends a rule that makes no sense, the app asks me to try again, and it does not ignore my rule.

- How we test it: Send an empty rule and a type that does not exist, such as "spacesuit".

**8. Test scenario:** When I get an outfit, I can see the rules that the app used at the start of the reply.

- How we test it: Ask with two rules, with one mixed rule and with no rule. Compare the text.

**9. Test scenario:** When Claude starts the tool twice in one reply, all my rules still count.

- How we test it: Send "no jeans" in the first start and "no black" in the second. Check that both are used.

**10. Test scenario:** When I ask without any rule, everything works as before.

- How we test it: Run all of today's recommendation tests again.

**11. Test scenario:** When I write a rule in my own words, Claude understands it, and it also knows when an old rule ends.

- How we test it: Send 21 messages to the real Claude and compare its answer with the expected tags. For example: "I'm tired of denim", "不要牛仔裤", "no black jeans", "No black" after "no jeans", and a new question the next morning, and "No black" after the app stopped at "leather".

### Your decision

Are these the situations you worry about, and is one missing?

**Not tested, and why**

- If the outfit looks good: that is Claude's taste, and it does not change here.
- Every possible sentence: 21 messages are only a sample. The reply shows the rules, so you can see a mistake.

**Manual checks**

- [x] The 20 messages with the real Claude: 20 calls. I ask you before I run them. Result on 2026-12-30: Opus 5.6 20 of 20; Haiku 5.5 17 of 20 before a prompt fix.
- Skipped by the user on 2026-12-30: the 21 messages again after the prompt change for "leather". The new prompt line is not checked with the real Claude.
- [x] In the app with a copy of your clothes: "What should I wear today? No jeans" (3 calls, before the review fixes)
- Skipped by the user on 2026-12-30: "No black", then "No leather" in the same chat
- [ ] After the deploy, on your phone: one request with a rule

## For the builder

Tests go in `web/tests/`. Claude (`askJson`, `create`) and the weather are faked, as in the existing tests.

| #   | Test case                                                                                                               | Requirement                                                       | Where                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------- |
| 1   | `must_not` jeans: call 2's text has no jeans line, and jeans aren't in the allowed ids                                  | Leave out what the user does not want                             | `recommend.test.ts`                      |
| 2   | Two rules: an item goes if one matches; any color tag counts; shoes and accessories too                                 | Leave out what the user does not want                             | `itemRules.test.ts`                      |
| 3   | One rule with type and color: both must match                                                                           | Leave out what the user does not want                             | `itemRules.test.ts`                      |
| 4   | One rule with four types and a color; also a rule with only `patterned`                                                 | Leave out what the user does not want                             | `itemRules.test.ts`                      |
| 5   | A word with no tag, alone and next to a valid rule: the message, `recommendOutfit` not called, 1 Claude call            | Never ignore a rule quietly                                       | `llm-chat.test.ts`                       |
| 6   | No shoes left: names the rule and "shoes", 0 `askJson` calls; shoes worn recently and a rule for jeans: the old message | Never ignore a rule quietly                                       | `recommend.test.ts`                      |
| 7   | Empty rule, unknown type, wrong shape: "try again" message, `recommendOutfit` not called                                | Never ignore a rule quietly                                       | `llm-chat.test.ts`                       |
| 8   | Rule text: two rules, a mixed rule, several types ("or"), `dress_shoes` as "dress shoes", no rules                      | Show the rules that were used                                     | `itemRules.test.ts`, `recommend.test.ts` |
| 9   | Two tool calls with different rules: one recommendation with both, two tool results                                     | Rules last for one request                                        | `llm-chat.test.ts`                       |
| 10  | Existing tests in `recommend.test.ts`, `llm-chat.test.ts` and the e2e tests stay green                                  | Recommend today's outfit when asked                               | existing                                 |
| 11  | 21 messages with the expected input, some with an earlier conversation; order of rules and values doesn't matter        | Rules last for one request; Leave out what the user does not want | `scripts/rules-eval.mts` (paid, by hand) |

Left out: the final outfit is not checked again for a removed item. Claude can only answer with the ids that it was
offered (`outfitSchema`), and an existing test covers that.
