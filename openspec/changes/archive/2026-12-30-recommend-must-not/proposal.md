# Proposal: recommend-must-not

## Why

You write "What should I wear today? No jeans." The recommendation tool takes no input, so the rule is lost and the app
can still suggest jeans (#23).

## What Changes

- You can say what you do not want: a type ("no jeans"), a color ("no black"), a pattern ("nothing patterned"), or a mix
  ("no black jeans").
- Code removes these clothes before Claude chooses, so they never appear in the outfit.
- The reply starts with the rules that the app used.
- The rules stay while you improve the same outfit ("no black"). A new question starts with no rules.
- If a word has no tag ("no leather"), the app says so and stops.
- If a rule leaves no complete outfit, the app names the rule and says what is missing.

Cost: still at most 3 Claude calls. Only 1 when the app stops because of a rule.

**Out of scope**

- Pictures: "don't recommend this one", one or more. This is the next change.
- Must-have conditions (#24) and wishes such as "cosy" (#25)
- Changing one piece and keeping the rest of the outfit (#10)

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `outfit-recommendation`: accepts what the user does not want to wear

## Impact

- New: `web/src/lib/itemRules.ts`, a check with 21 real messages in `web/scripts/`
- Changed: `web/src/lib/recommend.ts`, `web/src/lib/llm/chat.ts`, `web/src/lib/llm/prompts/chat.ts`
- No new dependencies and no schema change. It needs a deploy.

## Learning

Focus: AI agent design.

1. What does Claude decide here, and what does the code guarantee?
2. What happens when Claude misunderstands your message?
3. Why do we remove clothes at one step and not at another?
