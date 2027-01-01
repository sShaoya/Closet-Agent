# Design: recommend-must-have

Learning focus: AI agent design. Issue #24.

## 1. Context & Scope

You write "I want to wear my brown jacket."

|                                | Today                              | After                                            |
| ------------------------------ | ---------------------------------- | ------------------------------------------------ |
| "My brown jacket"              | the jacket can appear only by luck | you see your 6 brown jackets and click one       |
| "My brown chore jacket"        | the same                           | only one fits: you see it, and the outfit starts |
| "Brown jacket, white sneakers" | the same                           | one row of pictures for each piece               |
| You wore the jacket yesterday  | it is removed                      | it is used, because you asked for it             |

**Goals**

- Every piece that you choose is in the outfit. Code guarantees it: you get an outfit with your pieces, or no outfit.
- You always see which piece the app uses, before the outfit arrives.

**Out of scope**

- Choosing a piece with a photo, or from the Wardrobe page
- "Not this one" with a picture (#27), and wishes such as "cosy" (#25)

**Constraints**

- Claude calls for one outfit: 3, as today. 4 only when Claude forgets your piece. Only 1 if you never click.
- No schema change and no new dependency.

## 2. High-Level Architecture

```mermaid
flowchart LR
  U[You write a message] --> C[Claude turns your words into tags]
  C --> F[Code finds the pieces]
  F --> P[You click one]
  P --> S[Claude shortlists clothes]
  S --> K[Claude picks the outfit]
  K --> V[Code checks your piece is there]
  V --> O[Outfit]
  classDef new fill:#d3f9d8,stroke:#2b8a3e,color:#000
  classDef changed fill:#fff3bf,stroke:#e67700,color:#000
  class F,P,V new
  class C,S,K changed
```

Green = new, yellow = changed.

- **Claude turns your words into tags**: "brown chore jacket" becomes the color brown, 4 jacket types, and the extra word "chore".
- **Code finds the pieces**: it searches by tags, then by the extra word in the names of your clothes.
- **You click one**: from here, the app knows the exact piece. It no longer depends on your words.
- **Claude shortlists and picks**: as today, but Claude is told which pieces must be in the outfit.
- **Code checks**: it compares Claude's outfit with the pieces that you chose.

## 3. Key Workflows

```mermaid
sequenceDiagram
  participant You
  participant B as Chat page
  participant C as Claude (chat)
  participant F as findPieces
  participant R as recommendOutfit
  participant K as Claude (choose)
  You->>B: I want to wear my brown jacket
  B->>C: your message
  C->>F: must have: brown, jacket types
  F-->>B: 6 pieces
  B-->>You: 6 pictures. Which one?
  You->>B: click the chore jacket
  B->>R: piece 151
  R->>K: make an outfit with 151 (2 calls)
  K-->>R: an outfit
  opt 151 is missing
    R->>K: you forgot 151, pick again (1 call)
  end
  R-->>You: With your chore jacket. The outfit and the reason.
```

With only one match, the page shows the piece and sends it at once. You don't click.

**What you see in each case**

```mermaid
flowchart TD
  A{Do you own a brown jacket?} -->|no| A0[I couldn't find it. Use other words.]
  A -->|yes| W{Did you add a word that the app can't find in the names?}
  W -->|yes, for example leather| A3[The app tells you]
  A3 --> A2[Pictures: you click one]
  W -->|no| N{How many pieces match?}
  N -->|1| A1[The piece is shown]
  N -->|2 or more| A2
  A1 --> B{Two pairs of shoes, two bottoms or two dresses?}
  A2 --> B
  B -->|yes| B1[Use both?]
  B1 -->|Choose again| A2
  B1 -->|Yes| C{Are your pieces in Claude's outfit?}
  B -->|no| C
  C -->|yes| D[The outfit]
  C -->|no| E{Claude tries again: are they there now?}
  E -->|yes| D
  E -->|no| F[I couldn't make an outfit with it. Try again.]
```

**The next message.** You write "No jeans." The conversation has a note with the number of the piece that you chose. Claude
sends this number again, so the app keeps the jacket and doesn't ask you again.

## 4. Component Design & Interfaces

**`web/src/lib/llm/recommendTool.ts` (`recommend_outfit` tool): changed**

- Does: tells Claude how to describe the pieces that you want
- In → out: "my brown chore jacket" → `must_have: [{ types: [jacket, down, raincoat, fleece], colors: [brown], words: ["chore"] }]`
- Change: new `must_have` list with one entry for each piece. An entry can also be the number of a piece that you already chose.

**`web/src/lib/findPieces.ts` (`findPieces`): new**

- Does: finds the pieces for one entry, first by tags and then by the extra words in the names
- Called by: the chat tool, in `web/src/lib/llm/chat.ts`
- In → out: an entry and all your clothes → the matching clothes. If no name has the extra word, all tag matches come back.
- It makes no Claude call.

**`web/src/components/chat/choice/PieceChoice.tsx`: new**

- Does: shows one row of pictures for each piece, and the question "Use both?"
- Called by: `AssistantMessage`
- In → out: the matches → the numbers of the pieces that you clicked

**`web/src/app/api/recommendations/route.ts`: new**

- Does: starts the outfit after your click. The chat Claude is not called again.
- In → out: the chosen numbers and the "no jeans" rules → the outfit. It checks that the pieces exist and the rules are valid.

**`web/src/lib/recommend.ts` (`recommendOutfit`): changed**

- Does: weather → remove → shortlist → outfit → check
- Called by: the new route, and the chat tool when you name no piece
- Change: your pieces skip the removal steps, and code itself puts them on the shortlist. At the end, code checks them and
  asks Claude one more time if one is missing.

## 5. Design Decisions & Trade-offs

**Core**

**1. Which piece do your words mean?**

- Problem: "my brown jacket" matches 6 pieces.
- Options:
  - Show the matches, and you click one
  - The app chooses: faster, but it can be the wrong jacket
- Choice: you click. With only one match, the app shows it and starts.
- Why: a wrong guess wastes an outfit, and a click is cheap. So the app asks.
- Cost: one more step for you.

**2. How does your piece stay until the end?**

- Problem: Claude can leave it out of the shortlist or out of the outfit.
- Options when it is missing:
  - Code adds it: the outfit was not planned for it, so you can get two jackets
  - Code asks Claude one more time
  - The app says "try again"
- Choice: ask one more time. If Claude forgets again, say so.
- Why: a prompt is a request, not a guarantee. The check in code is the guarantee (**validate and retry**: check Claude's
  answer, and send the mistake back once).
- Cost: sometimes one more Claude call and a longer wait. Today the app never tries again.

**3. What if your pieces can't go together?**

- Problem: you chose boots and sneakers.
- Options: refuse, warn, or say nothing
- Choice: code warns you, and you decide. "Yes" makes the outfit with both.
- Why: it can be a wrong click, but it is your outfit. Code sees it from the categories, so it needs no Claude call.
- Cost: only clear cases are found: two pairs of shoes, two bottoms or two dresses.

**4. Who finds the piece from your words?**

- Problem: no tag knows "chore". Only the name of the piece has it.
- Options:
  - Tags only: you always see all 6
  - Claude reads all 224 names: it understands more, but every chat message costs more
  - Claude gives tags and extra words, and code searches
- Choice: Claude gives tags and words, and code searches.
- Why: Claude understands language, and code searches exactly and for free.
- Cost: code needs the same word. If no name has it, you see all the tag matches.

**Good to know**

- A piece that you chose is used even if you wore it in the last 3 days. The other pieces still follow the 3-day rule.
- If it doesn't suit the weather, it is used, and the reply tells you.
- "My black jacket, but no other black": your jacket stays, and all other black pieces are out.
- "My brown leather jacket", but the name under each photo doesn't say "leather": the app says that it can't tell, and shows all brown jackets. You click, even if there is
  only one.
- If one of your pieces isn't found, the app names it and stops.
- You can choose at most 8 pieces, so there is room for the other clothes. (Added on 2026-12-31, after the review.)
- A color matches any color of a piece, so "white sneakers" also shows sneakers that are only partly white.
- "Something red" also shows pictures. There is one rule: more than one match means that you click.
- Your pieces stay when you add "no jeans". A new question starts without them, as with the rules in #23.

**Builder's call:** field names, wording, the size of the pictures, the route, how the number is noted in the conversation,
"Choose again" also lets you remove a piece.

## 6. Failure Handling & Risks

| What can fail                              | Effect                            | How it's handled                                                |
| ------------------------------------------ | --------------------------------- | --------------------------------------------------------------- |
| Claude misunderstands your words           | wrong pictures                    | you see them before the outfit starts; test messages check this |
| Claude forgets your piece                  | an outfit without it              | code checks, asks one more time, then says that it failed       |
| Claude doesn't mention the weather problem | you wear a wool coat on a hot day | accepted: the reply always shows the temperature                |
| Claude sends the number of the wrong piece | an outfit with the wrong piece    | the reply names the piece, so you can see it                    |
| The outfit request fails after your click  | no outfit                         | an error message, and the pictures stay so you can click again  |

The test messages use the real Claude, 1 call each. They run only by hand, and I ask you first.

## 7. Code Impact

- `web/src/lib/findPieces.ts`: new. The search by tags and words
- `web/src/lib/recommend.ts`: keeps your pieces, checks them, asks again
- `web/src/lib/llm/recommendTool.ts`, `chat.ts`: the `must_have` input, and the matches as the chat's answer
- `web/src/lib/llm/recommend.ts`: tells Claude which pieces must be in the outfit
- `web/src/lib/llm/prompts/chat.ts`, `recommend.ts`: both prompts change
- `web/src/app/api/recommendations/route.ts`: new. Starts the outfit after your click
- `web/src/components/chat/`: the pictures, and what happens when you click
- `web/src/lib/types.ts`, `apiClient.ts`: the new message type and request
- `web/scripts/`: more test messages for the chat prompt
- Tests: `web/tests/`

No new dependencies and no SQL.
