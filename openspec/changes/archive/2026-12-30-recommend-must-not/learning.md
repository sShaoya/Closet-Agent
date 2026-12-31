# Learning: recommend-must-not

Learning focus: AI agent design. Interview on 2026-12-30, before the merge.

| Question                                                                  | Your answer                                                                                             | One thing to remember                                                                                                        | Where to look                      |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| What does Claude decide here, and what does the code guarantee?           | Claude returns a rule in our format and calls the tool; our code leaves out the matching items          | The rule is the **input** of the tool call. Code removes the items **before** Claude chooses, so Claude never sees them      | `recommendTool.ts`, `recommend.ts` |
| What happens when Claude misunderstands your message?                     | You didn't know at first; with a hint: the reply says "No black.", and you compare it with your message | Code can check that a rule is **valid**, not that it is what you **meant**. So the reply shows the rule that was really used | `itemRules.ts`: `rulesText`        |
| Why remove the clothes at the start, and not in the prompt or at the end? | In the prompt, nothing guarantees it. At the end, the calls are wasted                                  | If a rule must always hold, apply it in code before the AI chooses                                                           | `design.md`, decision 1            |

**Weak spot:** reading a mistake from the first line of the reply. "No blue jacket." means that only the tag `jacket` was
removed. A blue puffer has the tag `down`, so it can still be in the outfit. The correct line is "No blue jacket, down,
raincoat or fleece."

**Not discussed enough during the design:** question 2. It was only mentioned inside other decisions.
