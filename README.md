<div align="center">

# Closet Agent

### Your wardrobe, remembered.

An AI wardrobe assistant that finds the clothes in an outfit photo among the ones I own.

[What it does](#what-it-does) · [How it works](#how-it-works) · [Evaluation](#evaluation) · [Design decisions](#design-decisions) · [How I built it](#how-i-built-it) · [Try it](#try-it)

|                                                                                         Log an outfit                                                                                         |                                                           Ask what to wear                                                            |                                                              Wardrobe and stats                                                              |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------: |
| <img src="docs/assets/log-outfit.gif" width="240" alt="An outfit photo is sent in the chat. The app finds four of five pieces, the user corrects two, and the outfit is saved as a collage."> | <img src="docs/assets/what-to-wear.gif" width="240" alt="The user asks what to wear today and gets a complete outfit for 2 to 6 °C."> | <img src="docs/assets/wardrobe-stats.gif" width="240" alt="Browsing coats in the wardrobe, then the most and least worn items of the year."> |

<sub>The real app with my own clothes. Waiting time is shortened. In the first clip Claude misses one piece and gets one wrong, and I correct both before saving.</sub>

</div>

I love buying clothes and putting outfits together, and I own more than 200 pieces. I wanted to keep a record of my outfit
of the day (OOTD) and see my own data: what I really wear, and what stays in the closet. But I did not want to type in
every piece every day.

With Closet Agent I send one photo, check the matches it suggests, and save. The app builds the calendar and the wear
statistics from there. I use it regularly on my phone, with my real wardrobe.

It is a full-stack app: Next.js and TypeScript, Claude for vision and tool use, Postgres, a Python data pipeline, and a
Docker deployment on Azure. It is only for me, so it has one account and no sign-up. The live app is private
because it holds my own photos, but you can [run it on sample data](#try-it) in a few minutes.

## Results at a glance

On 16 outfit photos that I kept apart for testing, the app finds **81%** of the clothes I wore, out of a wardrobe of more
than 200 items. When it suggests an item, it is right **86%** of the time. I correct the rest before saving.
[How I measured this](#evaluation).

## What it does

| Feature              | What happens                                                                                                                        |
| :------------------- | :---------------------------------------------------------------------------------------------------------------------------------- |
| **Log an outfit**    | Send a photo in the chat, review the suggested matches, and save the outfit with a collage                                          |
| **Ask what to wear** | Get one complete outfit from my own clothes, for today's weather, without recently worn clothes or anything I rule out ("no jeans") |
| **Wardrobe**         | Browse by category, with wear counts and last-worn dates                                                                            |
| **Stats**            | See the most and least worn items by week, month or year                                                                            |
| **Calendar**         | Look back at each day's outfits                                                                                                     |

## How it works

```mermaid
flowchart LR
    Phone[Phone or desktop browser] --> App[Next.js app<br/>Azure Container Apps]
    App --> Claude[Claude API]
    App --> Weather[Open-Meteo]
    App --> DB[(Supabase<br/>Postgres, photos, sign-in)]
    Import[Python import on my Mac] --> Claude
    Import --> DB
    DB --> Backup[Daily backup on my Mac]
```

**Built with:** Next.js, React, TypeScript, Tailwind CSS, Claude API, Postgres (Supabase, PGlite), Python, Docker, Azure
Container Apps, GitHub Actions, Vitest, Playwright, pytest.

### From photo to saved outfit

Two things make this hard. The photos do not look alike: most of my wardrobe images are clean product photos from the shops,
but in an outfit photo the clothes are worn, creased and partly hidden. And many items look alike: I have more than 200,
several of them near-twins.

Sending every wardrobe photo with every request would be slow and expensive, so the work is split into steps:

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 600, "rankSpacing": 25}}}%%
flowchart TB
    Photo[Outfit photo] --> See["1. Claude lists the worn pieces"]
    See --> Narrow["2. Code picks up to 16 look-alikes per piece"]
    Narrow --> Match["3. Claude compares photos: which one is it, or none?"]
    Match --> Review["4. I review"]
    Review --> Save["5. Collage and save"]
```

Only steps 1 and 3 call Claude: one call for the photo, then at most one per piece, in parallel. Step 2 is plain code,
so it is free, predictable and easy to test. The collage is made on the server, with a small local model that crops the
photo to the person.

### Recommending an outfit

The chat is an agent with one tool, `recommend_outfit`. For "What should I wear today? No jeans.":

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 600, "rankSpacing": 25}}}%%
flowchart TB
    Ask["My message"] --> Read["1. Claude calls the tool with my rule: no jeans"]
    Read --> Filter["2. Code gets the weather, removes jeans and recently worn clothes"]
    Filter --> Short["3. Claude picks up to 16 candidates from a text list"]
    Short --> Pick["4. Claude picks the outfit from their photos"]
    Pick --> Show["5. Code makes the collage"]
```

Claude never sees the removed clothes, so it cannot suggest them by mistake. After steps 2, 3 and 4, code checks that a
complete outfit is possible: a top and a bottom, or a dress, plus shoes. If not, the app says so and stops. One
recommendation takes at most three Claude calls.

## Evaluation

I did not want to choose models and prompts by feel, so both AI tasks are measured against labels I made by hand.

### Finding worn items in outfit photos

I labeled 31 outfit photos and split them once: 15 for development and 16 for testing. I used the development photos to try
ideas, and the test photos only to check the final choices.

I score each step of the [photo flow](#from-photo-to-saved-outfit), so I can see where items get lost:

| Step                                        | What is counted                           | Test photos (62 items) | Development photos (69 items) |
| :------------------------------------------ | :---------------------------------------- | ---------------------: | ----------------------------: |
| 1. Claude lists the worn pieces             | A piece of the right category was noticed |              62 (100%) |                     69 (100%) |
| 2. Code picks look-alikes from the wardrobe | The right item is among the look-alikes   |              62 (100%) |                      66 (96%) |
| 3. Claude compares photos                   | **The app suggests the right item**       |           **50 (81%)** |                  **57 (83%)** |

These are the scores for Claude Opus 5.6: one run on the test photos, and the average of two runs on the development photos.
On the test photos, every miss happens in step 3. When the app suggests an item, it is right 86% of the time on the test
photos and 92–94% on the development photos.

33 of the 62 worn items in the test photos never appear in a development photo. The app found 25 of those (76%).

I made a small simplification to step 2 after the test run. It scored the same on the development photos, and I did not
run the test photos again.

#### Which model is worth paying for?

Same 15 development photos, same prompts and same code for step 2, two runs each:

| Model        | Items found of 69 | Average |  Precision | Cost per photo | Time per photo |
| :----------- | ----------------: | ------: | ---------: | -------------: | -------------: |
| Haiku 5.5    |            43, 43 |     62% |        72% |         $0.004 |            7 s |
| Sonnet 5.6   |            45, 45 |     65% |     88–92% |          $0.08 |            9 s |
| Sonnet 5.5   |            50, 51 |     73% |        85% |          $0.07 |            7 s |
| Opus 5.5     |            56, 54 |     80% |     90–92% |          $0.14 |           10 s |
| **Opus 5.6** |        **57, 57** | **83%** | **92–93%** |      **$0.15** |        **7 s** |

I chose Opus 5.6. Its accuracy is a tie with Opus 5.5 (2 items apart, inside the noise), but it answered faster at about
the same price. For a few photos a day, the price matters less than having fewer matches to correct. A newer model was not
always better: Sonnet 5.6 found about 5 items fewer than Sonnet 5.5.

What the experiments taught me:

- **Measure the noise first.** Early runs of the same setup differed by up to about 4 items. I run every setup twice and
  ignore smaller differences.
- **Find the step that fails.** Most misses are in step 3, often between near-identical items such as two white T-shirts.
  So the next gain has to come from telling similar items apart, not from better candidates.
- **Plan for the model's mistakes.** In two photos Claude called my boots "dress shoes". Step 2 also offers other shoes, so
  step 3 could still find them.
- **Reasonable ideas often fail.** Cropping to the person, enlarging each piece and filtering by color gave no clear gain,
  so I left them out. All the experiments are [written up](openspec/changes/archive/2026-12-20-outfit-experiments/experiments.md).

### Tagging wardrobe photos

Each new item is tagged once by Claude Haiku 5.5. On 204 hand-labeled photos:

| Category | Subcategory | Main color | Pattern |
| -------: | ----------: | ---------: | ------: |
|     100% |        100% |      91.2% |   95.1% |

**How far to trust these numbers.** The data is one person's wardrobe, so this is not a general benchmark. The tagging
rules were tuned on the same photos they are scored on, so those scores are optimistic. The outfit test set is small, and
I have used it for two model and setup decisions. Recommendation quality is not measured yet.

## Design decisions

| Decision                                  | Why                                                                                                  | Trade-off                                                                 |
| :---------------------------------------- | :--------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------ |
| **A person confirms every match**         | A wrong match would quietly corrupt the wear history                                                 | A few extra taps per outfit                                               |
| **Rules in code, judgement in the model** | "Not worn in the last 3 days" must always hold; "these go well together" needs taste                 | More steps than one large prompt                                          |
| **Model output is never trusted**         | Claude can only answer with item ids it was given, and each answer is checked against a JSON schema  | An unusable answer becomes an error to retry, not a guess                 |
| **Saving is safe to repeat**              | A phone may send the same request twice; a unique draft id means one outfit, even for two at once    | A lost race can leave unused image files behind                           |
| **Postgres everywhere**                   | PGlite runs Postgres inside the local app, so tests use the same schema and SQL dialect as the cloud | One process per local database                                            |
| **The app sleeps when idle**              | Hosting stays within free plans for a single user                                                    | The first visit after a quiet period is slow (I measured about 24 s once) |

Sign-in is checked twice, before the request reaches a page and again in each API route. The app refuses to start in
the cloud if a required setting is missing, so it cannot run unprotected by mistake.

## How I built it

I built this project to learn how to design AI systems, working with Claude Code as the coding agent. I make the design
decisions; the agent writes most of the code. This is the process for a new feature:

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 600, "rankSpacing": 25}}}%%
flowchart TB
    Design["1. Design: I choose between options"] --> Spec["2. Spec and test plan: I approve"]
    Spec --> Build["3. Build: the agent writes tests first, then code"]
    Build --> Review["4. Review: a second agent, plus automatic checks"]
    Review --> Learn["5. Learn: I explain it back"]
```

I choose the design and approve the test plan before any code is written. The agent builds with tests first, and a second
agent reviews the change.

**The last step is learning.** Each change starts with a few questions that I want to be able to answer at the end, such as
"What does Claude decide here, and what does the code guarantee?" When the change is built, the agent interviews me on
them, and I answer without looking at the code. If I cannot explain something, I go back and study it.

**A real example:** for "What should I wear? No jeans.", see the
[proposal](openspec/changes/archive/2026-12-30-recommend-must-not/proposal.md),
[design](openspec/changes/archive/2026-12-30-recommend-must-not/design.md) and
[test plan](openspec/changes/archive/2026-12-30-recommend-must-not/test-plan.md).

**Guardrails for the agent.** [Hooks](.claude/hooks/) block shell commands that write to my real data, and ask me before
paid evaluation runs. A deploy starts only by hand, and tests the finished Docker image before it is published.

## Try it

You need Node.js 22.18 or newer. Sample data is generated for you, and browsing needs no API key.

```bash
git clone https://github.com/sShaoya/Closet-Agent.git
cd Closet-Agent/closet-agent/web
npm ci
node e2e/seed.mts        # creates 11 sample items and 5 outfits

CLOSET_DATA_DIR="$PWD/../.e2e/data" CLOSET_CACHE_DIR="$PWD/../.e2e/cache" npm run dev
```

Open [localhost:3000](http://localhost:3000) and look at Wardrobe, Stats and Calendar. The sample photos are plain color
blocks: my wardrobe images are not in this repository, because the shops own most of them.

To use the chat and outfit photos, put `ANTHROPIC_API_KEY=your-key` in `closet-agent/.env`. These features make paid
Claude calls and send the photos to Anthropic. To set up your own copy in the cloud, see
[DEPLOY.md](closet-agent/DEPLOY.md).

<details>
<summary><strong>Run the tests</strong></summary>

From `closet-agent/web/`:

```bash
npm run lint
npm run typecheck
npm test                 # unit tests
npm run test:e2e         # browser tests; needs Google Chrome
```

The Python tests need Python 3.10 or newer:

```bash
python3 -m venv ../.venv && ../.venv/bin/pip install -r ../pipeline/requirements.txt
npm run test:py
```

</details>

## What's next

- **Recommendations that listen more:** "use my brown jacket", "something more formal".
- **Measure recommendations,** the one AI feature without an evaluation.
- **Help with near-twins:** when the model is unsure, show the two closest items instead of choosing one.
