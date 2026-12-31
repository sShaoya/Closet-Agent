---
name: verify
description: Use when checking that a change to Closet Agent works by running the real app or script - the chat, outfit photo (OOTD) flow, Wardrobe, Stats or Calendar pages, the menu, an API route, a pipeline script or a hook - beyond unit tests. Also for "verify this", "check it works in the app", "run it and show me", "prove it works", on the user's Mac, in a cloud session or in a fresh clone.
---

# Verify a change by running it

Run the code the way a user does and show what happened. Tests, lint and type checks are not verification; they run
separately (root `AGENTS.md`, Checks).

New clone or cloud session: do [setup.md](setup.md) first. Run every command from the repo root.

## 1. Pick the data

|          | `launch` (default)                                                    | `launch --real`                                       |
| -------- | --------------------------------------------------------------------- | ----------------------------------------------------- |
| Wardrobe | 11 fake clothes, 5 fake outfits (`closet-agent/web/e2e/fixtures.mts`) | A copy of the user's local data, frozen on 2026-12-14 |
| Claude   | Fake: fixed answers, free                                             | Real: every chat message and photo costs money        |
| Weather  | Always 3 to 9 °C                                                      | Today's, from Open-Meteo                              |
| Works on | Any machine                                                           | The user's Mac                                        |

Use `--real` when the change affects Claude's judgement (a prompt, a model, item matching, outfit choice) or needs real
photos (cropping, how a collage looks). Before the first paid step, tell the user how many Claude calls it will make;
each recipe in `features/` gives the number. Use the default for everything else.

Neither mode shows sign-in, the cloud database, or clothes added since 2026-12-14: those need the live app.

## 2. Launch

```bash
bash .claude/skills/verify/scripts/verify.sh launch     # or: launch --real
bash .claude/skills/verify/scripts/verify.sh doctor     # no line may be "FAIL"
```

Continue only after `verify: ready`. After every code change, `cleanup` and launch again: the server serves the build
made at launch. If launch says a run is up that you didn't start, another session is using it: wait.
Run `doctor` again whenever something looks off.

Each run has its own folder, `closet-agent/.verify/latest/`: `data/`, `evidence/`, `logs/`. The app never uses the
user's dev server (:3000) or `closet-agent/database/`.

## 3. Go through the part that changed

Start each shell command with these two lines (they don't carry over between tool calls):

```bash
RUN=$PWD/closet-agent/.verify/latest; V=.claude/skills/verify/scripts/verify.sh
b() { bash "$V" browser "$@"; }
```

Example on fake data, logging an outfit photo:

```bash
b goto /
b upload "$RUN/data/outfit.jpg"
b click "Send" --role button
b wait-text "I spotted"
b shot photo/review.png                          # -> closet-agent/.verify/latest/evidence/photo/review.png
b click "Confirm" --role button                  # the coat
b click "Confirm" --role button                  # the jeans
b click "Remove" --role button --nth 3           # the sneakers (not found)
b click "Make collage" --role button
b wait-text "Saved your outfit for" --timeout 60000
b shot photo/collage.png
bash "$V" db "SELECT id, worn_on FROM outfits ORDER BY id DESC LIMIT 1"   # a second look: it really was saved
```

Pick the route by what changed:

| Changed                    | Go through                                                                                         |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| A page or component        | That page, on `b viewport desktop` and `b viewport phone`: `/`, `/wardrobe`, `/stats`, `/calendar` |
| `src/lib/` or an API route | The page action that calls it                                                                      |
| Chat                       | Send any text; the fake answers `Fake Claude heard: …`                                             |
| Recommendation             | Send `what should I wear today?`; the fake picks a midi dress and leather boots                    |
| Outfit photo, collage      | The example above                                                                                  |
| A prompt, model, matching  | `--real`, with the feature's recipe                                                                |
| `pipeline/` or tags        | `evaluate.py` (section 6)                                                                          |
| A hook or script           | Run it with one input it should accept and one it should refuse                                    |
| Only docs or comments      | Nothing to run: say so and stop                                                                    |

Before driving a page, read [features/README.md](features/README.md) and that page's recipe: the exact names to click,
what counts as proof, and what differs on fake data. All browser commands: top of `scripts/browser.mjs`.

- Names are exact and case-sensitive unless you add `--contains`. If a click finds nothing, the error lists the names on
  the page: pick from that list.
- Use the app as a user does: no curl in place of a click, no writing to localStorage or the database to set things up.
- Check every save in a second place: `bash "$V" db "…"`, or the files in `$RUN/data/outfits/`.

## 4. Try something that should fail

At least one per change, aimed at what changed. The app should show a clear message and save nothing. On fake data:

| Try                                                                   | Expect                                   |
| --------------------------------------------------------------------- | ---------------------------------------- |
| `echo error > "$RUN/claude-mode"`, then send a message                | `⚠️ Claude API error (400)`              |
| `echo garbage > "$RUN/claude-mode"`, then send a photo                | `Claude sent an answer I couldn't read.` |
| `echo not-outfit > "$RUN/claude-mode"`, then send a photo             | A reply and no review card               |
| `echo x > "$RUN/data/bad.jpg"`, then upload and send it               | `I couldn't open that image.`            |
| `curl -s -w '\n%{http_code}\n' http://127.0.0.1:3123/api/photos/9999` | `404`                                    |

`echo ok > "$RUN/claude-mode"` goes back to normal. To prove nothing was saved, run
`bash "$V" db "SELECT COUNT(*)::int AS n FROM outfits"` before and after.

If the change fixes a bug, also show the bug on the old code: `git stash -u`, launch, reproduce, `git stash pop`, launch
(with `cleanup` before each launch). This works only while the fix is uncommitted: if `git stash` says there is nothing
to save, don't run `git stash pop`, it would bring back an older stash.

## 5. Show it, then clean up

Open every screenshot with the Read tool and look at it before you report. `evidence/console.log` lists the page's own
errors; no file means none. Use a new evidence folder name for each change: old screenshots are kept.

Report in this shape:

1. **Works / Doesn't work / Couldn't check**, on fake or real data, and what changed, in one line.
2. What you did → what the app showed, one line per step, with the real output or the screenshot.
3. What you tried that should fail → what happened.
4. Not checked, and anything odd or slow you noticed. On fake data, Claude's judgement is always "not checked".

```bash
bash .claude/skills/verify/scripts/verify.sh cleanup    # always, also after a failed run
```

Never stop processes by name (`pkill node`): that also stops the user's dev server.

## 6. Python (`pipeline/`)

The tagging eval scores saved answers: free, no key.

```bash
(cd closet-agent/pipeline && ../.venv/bin/python evaluate.py)                  # expect "204 labeled photos" and scores
(cd closet-agent/pipeline && ../.venv/bin/python evaluate.py --nope)           # should fail: unrecognized arguments
```

Never pass `--refresh` or a `--model` without saved answers in `eval_runs/` (that tags all 204 photos), and don't run `import_wardrobe.py`: they call the paid API or write to the live database.

Keep [features/](features/README.md) current when the app's pages, names or flows change.
