# Proposal: recommend-must-have

## Why

You write "I want to wear my brown jacket." The app has no way to receive this wish, so the jacket appears only by luck (#24).

## What Changes

- You can name one or more pieces that you want to wear.
- If several clothes match, the app shows their pictures and you click one. If only one matches, the app shows it and starts.
- Every piece that you chose is in the outfit. Code checks this, and asks Claude one more time if a piece is missing.
- If your pieces can't be worn together, such as two pairs of shoes, the app asks "Use both?" You decide.
- A piece that you chose is used even if you wore it yesterday, and even if "no black" would remove it.
- Your pieces stay when you add a rule such as "no jeans". A new question starts without them.

Cost: 3 Claude calls for one outfit, as today. 4 only when Claude forgets a piece. Only 1 if you never click.

**Out of scope**

- Choosing a piece with a photo, or from the Wardrobe page
- "Not this one" with a picture (#27), and wishes such as "cosy" (#25)

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `outfit-recommendation`: accepts the pieces that the user wants to wear, and guarantees them
- `chat-assistant`: an outfit around a named piece is in scope, and an outfit can use 4 Claude calls

## Impact

- New: `web/src/lib/findPieces.ts`, `web/src/lib/pieceChoice.ts`, `web/src/components/chat/choice/`,
  `web/src/app/api/recommendations/route.ts`
- Changed: `web/src/lib/recommend.ts`, `web/src/lib/llm/` (chat, tool, recommendation, 2 prompts), the chat page
- No new dependencies and no schema change. It needs a deploy.

## Learning

Focus: AI agent design.

1. Why is a must-have harder to guarantee than "no jeans"?
2. When should the app ask you, and when should it choose?
3. What does code check after Claude answers, and why?
