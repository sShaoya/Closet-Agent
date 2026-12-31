# Design: recommend-must-not

Learning focus: AI agent design. Issue #23.

## 1. Context & Scope

You write "What should I wear today? No jeans."

|                          | Today                              | After                                              |
| ------------------------ | ---------------------------------- | -------------------------------------------------- |
| "No jeans"               | the rule is lost, jeans can appear | the outfit never has jeans                         |
| "No blue jacket"         | the rule is lost                   | all blue jackets are out, puffer and rain ones too |
| "No leather"             | the rule is lost                   | the app says it has no tag for leather, and stops  |
| Next message: "No black" | the rule is lost                   | "no jeans" and "no black" both count               |

**Goals**

- A rule about type, color or pattern always holds. Code guarantees it.
- You can see which rules the app used.
- A new way to name clothes (a picture) can be added later without changing the recommender.

**Out of scope**

- Pictures: "don't recommend this one". This is the next change. It will accept more than one picture.
- Must-have conditions (#24) and wishes such as "cosy" (#25)
- Keeping the rest of the outfit: after "no black" you get a new outfit, not the same one with one piece changed (#10)

**Constraints**

- Still at most 3 Claude calls for one recommendation. Only 1 when the app stops because of a rule.
- No schema change and no new dependency.

## 2. High-Level Architecture

```mermaid
flowchart LR
  U[Your message] --> C[Claude: identify]
  C -->|rules| R[Code: remove]
  R -->|clothes that are left| K[Claude: choose]
  K --> O[Outfit and the rules used]
```

- **Identify (Claude)**: turns your words into rules made of our tags. People write in many ways, so this needs judgment.
- **Remove (code)**: takes every matching item out of the list. This is exact, so code does it.
- **Choose (Claude)**: works as today, but never sees the removed clothes.

## 3. Key Workflows

```mermaid
sequenceDiagram
  participant You
  participant C as Claude (chat)
  participant R as recommendOutfit
  participant K as Claude (choose)
  You->>C: What should I wear today? No jeans.
  C->>R: must not: type jeans
  alt a word has no tag
    R-->>You: I have no tag for "leather", so I can't leave it out.
  else no complete outfit is left
    R-->>You: With no shoes, I can't make a complete outfit.
  else
    R->>K: the clothes without jeans (2 calls, as today)
    K-->>R: an outfit
    R-->>You: No jeans. The outfit and the reason.
  end
```

**The next message.** You write "No black." Claude gets the whole chat, so it can read the earlier rule. It sends the
**full list** again: no jeans, no black. Our code stores nothing between messages.

## 4. Component Design & Interfaces

**`web/src/lib/itemRules.ts` (`removeMatching`, `rulesText`): new**

- Does: `removeMatching` takes out every item that matches a rule. `rulesText` writes the rules in words.
- Called by: `recommendOutfit`
- In → out: clothes and rules → the clothes that are left; rules → "No jeans, no black."
- One rule can have a type, a color and a pattern. All of them must match: "no black jeans" keeps blue jeans.
- Several rules: one match is enough to remove an item.

**`web/src/lib/llm/recommendTool.ts` and `chat.ts` (`recommend_outfit` tool): new and changed**

- Does: lets Claude start the recommendation (this is chat call 1, not an extra call)
- Input for "no black": `must_not: [{ colors: ["black"] }]`. The name says that black is **not** wanted. Claude reads the name
  too, so a neutral name such as `rules` could confuse it.
- Change: the tool takes `must_not`, and a list of words that have no tag. Before, it took no input. Code checks the
  input against our tags before it uses it.

**`web/src/lib/llm/prompts/chat.ts`: changed**

- Change: tells Claude how to turn words into rules ("jacket" can mean `jacket`, `down`, `raincoat` and `fleece`), and
  when the rules end

**`web/src/lib/recommend.ts` (`recommendOutfit`): changed**

- Does: weather → remove → candidates → outfit
- Called by: the chat tool
- Change: takes the rules, removes the matching clothes before Claude chooses, and starts the reply with the rules

## 5. Design Decisions & Trade-offs

**Core**

**1. Where is the rule applied?**

- Problem: the rule must never fail, but Claude can forget an instruction.
- Options:
  - Remove at the start: Claude never sees the clothes
  - Tell Claude: works for any words, but nothing guarantees it
  - Check at the end: jeans never appear, but you can get an error and no outfit
- Choice: remove at the start.
- Why: it is safe, and it is **open to extension**: words today and pictures later can both end in the same removal.
- Cost: it works only for things that we have a tag for.

**2. Which clothes do your words mean?**

- Problem: "not the blue jacket" matches 8 blue clothes, under 4 different tags.
- Options:
  - Remove all of them
  - Ask which one: exact, but one more message
  - Guess one: fast, but the guess can be wrong
- Choice: remove all of them. Words mean the whole group. A picture will mean one exact item.
- Why: the rule is easy to remember, and you get an outfit immediately.
- Cost: until the picture change is built, you can't leave out only one of several similar clothes.

**3. What if a word has no tag?**

- Problem: "no leather" can't be checked. The descriptions mention leather, but not reliably.
- Options:
  - Say it and stop
  - Say it and try: an outfit that can still have leather
  - Search the descriptions: misses some leather, and removes a tote bag with leather handles
- Choice: say it and stop.
- Why: the app never shows an outfit that can break your rule.
- Cost: one such word stops the whole request, also when the other rules are clear.
- The next message goes on without that word: "No jeans, no leather", then "No black" gives an outfit with no jeans and no
  black. You were already told that leather can't be checked. (Added on 2026-12-30, after the review.)

**4. How long does a rule stay?**

- Problem: a chat goes on for days, and rules are meant for one moment (**memory scope**).
- Options:
  - Until a new question
  - One message only: you repeat every rule
  - Until you cancel it: you forget it, and jeans never come back
- Choice: until a new question. "No black" improves the same outfit. "What should I wear today?" starts with no rules.
- Why: this is how people talk.
- Cost: Claude can misjudge when a new question starts. The reply shows the rules, so you can see it.

**Good to know**

- If a rule leaves no complete outfit, the app stops, names the rule and says what is missing.
- "No black" removes every item with black in its color tags, also a white shirt with black stripes, and also
  shoes and bags. This follows from decision 2.
- The rules in the reply are written by code from the tags that it used, not by Claude. So the reply shows
  what really happened: "No blue jacket, down, raincoat or fleece."

**Builder's call:** field names, wording of the replies, two tool calls in one reply (their rules are joined).

## 6. Failure Handling & Risks

| What can fail                                 | Effect                        | How it's handled                                                         |
| --------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------ |
| Claude misunderstands your words              | the wrong clothes are removed | the reply shows the rules; 21 test messages check this                   |
| Claude forgets a rule from an earlier message | jeans can appear again        | the same: you see that "No jeans" is missing                             |
| Claude sends a tag that we don't have         | the code can't apply the rule | the app stops and asks you to try again; it never ignores a rule quietly |
| Claude sends an empty rule                    | it would remove all clothes   | refused, the same message                                                |

The 21 test messages use the real Claude, 1 call each. They run only by hand, and I ask you first.

## 7. Code Impact

- `web/src/lib/itemRules.ts`: new. The removal and the text of the rules
- `web/src/lib/recommend.ts`: uses the rules
- `web/src/lib/llm/recommendTool.ts`: new. What Claude is told about the tool, and the check of its input
- `web/src/lib/llm/chat.ts`: runs the tool with the rules
- `web/src/lib/llm/prompts/chat.ts`: how to read rules
- `web/scripts/`: the check with 21 messages
- Tests: `web/tests/`

No new dependencies and no SQL. No extra LLM call. The only prompt that changes is the chat prompt.
