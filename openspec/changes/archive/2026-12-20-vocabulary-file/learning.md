# Learning: taxonomy file

Focus: building with AI. Interview on 2026-12-20; answers from memory, then compared with the code.

| Question                                                                                            | The user's answer                                                                                                         | Gap fixed in the follow-ups                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Why is the list of subcategories part of the prompt, and what must you re-run after changing it? | Claude answers only from the subcategories it is given. Compare accuracy before and after, overall and for the new label. | Stored tags don't move by themselves: re-tag (`import_wardrobe.py --retag`). First update the hand labels and refresh the eval's saved answers (`evaluate.py --refresh`), or "after" equals "before". Check the neighbours too (a new label can take correct answers from them), and usually add a rule. |
| 2. What could go wrong when Python read the folders and the web app read the database?              | Deleting a subfolder on the Mac while the database keeps it.                                                              | The two Claude prompts then disagree (the tagger can't answer it, the outfit prompt still offers it), so matching looks in the wrong subcategory, and nothing warns.                                                                                                                                     |
| 3. Why a plain file in git, not a database table?                                                   | Version control.                                                                                                          | The taxonomy changes together with the rules, the answer key and the tests, in one tested commit; a diff shows the change and a revert undoes it; the deployed app contains exactly the tested version. Any reader could use a table too, so that isn't the reason.                                      |

Principles

- The list of allowed answers is part of the prompt: changing it means re-tagging, updating the answer key and
  re-measuring. Keeping the prompt byte-identical (snapshot tests) is what made this change need 0 Claude calls.
- Two copies of a list that must agree will drift silently: keep one, and warn where reality differs.
- Whatever the prompt depends on is part of the prompt: version it with the prompt.

Files: `closet-agent/web/src/lib/taxonomy.json`, `closet-agent/pipeline/vocab.py` (`TAXONOMY` sorted on purpose),
`closet-agent/pipeline/tests/test_tagger.py` (`test_tagger_prompt_unchanged`), `closet-agent/web/src/lib/vocab.ts`.
