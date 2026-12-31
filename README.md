<div align="center">

# Closet Agent

### Your wardrobe, remembered.

An AI wardrobe assistant that finds the clothes in an outfit photo among the ones I own.

[What it does](#what-it-does) · [How it works](#how-it-works) · [Design decisions](#design-decisions) · [Evaluation](#evaluation) · [Try it](#try-it)

|                                                                                         Log an outfit                                                                                         |                                                           Ask what to wear                                                            |                                                              Wardrobe and stats                                                              |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------: |
| <img src="docs/assets/log-outfit.gif" width="240" alt="An outfit photo is sent in the chat. The app finds four of five pieces, the user corrects two, and the outfit is saved as a collage."> | <img src="docs/assets/what-to-wear.gif" width="240" alt="The user asks what to wear today and gets a complete outfit for 2 to 6 °C."> | <img src="docs/assets/wardrobe-stats.gif" width="240" alt="Browsing coats in the wardrobe, then the most and least worn items of the year."> |

<sub>The real app with my own clothes. Waiting time is shortened. In the first clip Claude misses one piece and gets one wrong, and I correct both before saving.</sub>

</div>

I wanted to know which of my clothes I actually wear, without typing in every piece every day. With Closet Agent I send
one photo, check the matches it suggests, and save. The app builds the calendar and the wear statistics from there.

It is a full-stack app: Next.js and TypeScript, Claude for vision and tool use, Postgres, a Python data pipeline, and a
Docker deployment on Azure. I built it for myself and use it from my phone, so it has one account and no sign-up. The
live app is private because it holds my own photos, but you can [run it on sample data](#try-it) in a few minutes.

**Results at a glance**

- **Checked on test photos:** **81%** of worn items found, and 86% of suggestions right, on photos I did not use for tuning
  ([details](#evaluation)).
- **Better by measurement:** worn items found went from **72% to 83%** on development photos, after I located the failing
  step, widened the search and compared models.

## What it does

| Feature              | What happens                                                                                               |
| :------------------- | :--------------------------------------------------------------------------------------------------------- |
| **Log an outfit**    | Send a photo in the chat, review the suggested matches, and save the outfit with a collage                 |
| **Ask what to wear** | Get one complete outfit from my own clothes, for today's weather, without anything worn in the last 3 days |
| **Wardrobe**         | Browse by category, with wear counts and last-worn dates                                                   |
| **Stats**            | See the most and least worn items by week, month or year                                                   |
| **Calendar**         | Look back at each day's outfits                                                                            |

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

### From photo to saved outfit

The hard part is telling apart similar items: the wardrobe has around 200, several of them near-twins. Sending every
wardrobe photo with every request would be slow and expensive, so the work is split into steps:

```mermaid
flowchart LR
    Photo[Outfit photo] --> See["1. Claude lists<br/>the worn pieces"]
    See --> Narrow["2. Code picks up to 16<br/>look-alikes per piece"]
    Narrow --> Match["3. Claude compares photos:<br/>which one is it, or none?"]
    Match --> Review[4. I review]
    Review --> Save[5. Collage and save]
```

Only steps 1 and 3 call Claude: one call for the photo, then at most one per piece, in parallel. Step 2 is plain code,
so it is free, predictable and easy to test. The collage is made on the server, with a small local model that crops the
photo to the person.

### Recommending an outfit

The chat is an agent with one tool, `recommend_outfit`. The tool gets the weather, removes recently worn clothes, asks
Claude for up to 16 candidates from a text list, then asks it to pick an outfit from their photos. Code checks that the
outfit is complete (a top and a bottom, or a dress, plus shoes) at each stage. One recommendation takes at most three
Claude calls.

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

## Evaluation

I did not want to choose models and prompts by feel, so both AI tasks are measured against labels I made by hand.

### Finding worn items in outfit photos

31 labeled photos, split once into 15 for development and 16 for testing. I used the development photos to try ideas, and
the test photos only to check the final choices.

| Claude Opus 5.6                              | Development (15 photos) |   Test (16 photos) |
| :------------------------------------------- | ----------------------: | -----------------: |
| Recall: worn items the app found             |          57 of 69 (83%) | 50 of 62 (**81%**) |
| Precision: suggestions that were right       |                  92–93% |            **86%** |
| Recall for clothes never seen in development |                       – |     25 of 33 (76%) |

These scores used the previous look-alike rule. The current, simpler rule tied with it on the development photos and was not
run on the test photos ([details below](#which-items-should-claude-compare)).

#### Which model is worth paying for?

Same 15 development photos, same prompts and same look-alike rule (the third one in
the next table), two runs each:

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

#### Which items should Claude compare?

Step 2 of the photo flow picks the look-alikes. Same photos, all with Opus 5.5:

| Look-alike list                                                         | Items found of 69 | Average |
| :---------------------------------------------------------------------- | ----------------: | ------: |
| First: only the piece's own subcategory, up to 16 items                 |            50, 49 |     72% |
| Wider: own subcategory, then the rest of the category, always cut at 12 |            54, 52 |     77% |
| Third: up to 16 of the own subcategory, filled up to 12 from the rest   |            56, 54 |     80% |

Most of this gain is noise, plus one photo that failed with the first list and cost about 3 items. The clear effect is on
single items: with Opus 5.6, 3 of the 57 items it found were missing from the first list.

I later simplified the rule to one number: **up to 16 items, own subcategory first, then the rest of the category.** With
Opus 5.6 on the development photos, the average stayed at 57 of 69 (58 and 56). The model table and the Opus 5.6
scores at the top were measured before this change, with the third list.

On the 16 test photos, one run each: Opus 5.5 with the wider list found 47 of 62 (76%), and Opus 5.6 with the third list
found 50 (81%).

What the experiments taught me:

- **Measure the noise first.** Early runs of the same setup differed by up to about 4 items. I run every setup twice and
  ignore smaller differences.
- **Find the step that fails.** The report shows where each item was lost. Most of Opus's misses were in step 3, between
  near-identical items such as two white T-shirts.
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

## How I built it

I built this project to learn how to design AI systems, working with Claude Code as the coding agent. I made the design
decisions; the agent wrote most of the code. The repository shows the process:

1. **Spec first.** Each feature starts as a written change with its options and trade-offs. The
   [specs](openspec/specs/) describe current behavior, and the [archive](openspec/changes/archive/) keeps the history.
2. **Tests before code.** Most tests trace back to a scenario in a spec. A bug fix starts with a failing test.
3. **Guardrails for the agent.** [Hooks](.claude/hooks/) block writes to my real data and ask before paid AI calls.
4. **Checks before release.** CI runs lint, type checks and all tests. A deploy also starts the finished Docker image and
   tests it before it is published.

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
blocks.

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

## Where to look in the code

| To see                              | Start here                                                       |
| :---------------------------------- | :--------------------------------------------------------------- |
| The photo flow and safe saving      | [`ootd.ts`](closet-agent/web/src/lib/ootd.ts)                    |
| Choosing look-alikes                | [`matching.ts`](closet-agent/web/src/lib/matching.ts)            |
| The chat agent and its tool loop    | [`llm/chat.ts`](closet-agent/web/src/lib/llm/chat.ts)            |
| The recommendation steps            | [`recommend.ts`](closet-agent/web/src/lib/recommend.ts)          |
| How the outfit evaluation is scored | [`outfitEval.ts`](closet-agent/web/src/lib/outfitEval.ts)        |
| Import and tagging                  | [`import_wardrobe.py`](closet-agent/pipeline/import_wardrobe.py) |

**Built with:** Next.js, React, TypeScript, Tailwind CSS, Claude API, Postgres (Supabase, PGlite), Python, Docker, Azure
Container Apps, GitHub Actions, Vitest, Playwright, pytest.

## What's next

- **Recommendations that listen:** "no jeans", "use my brown jacket", "something more formal".
- **Measure recommendations,** the one AI feature without an evaluation.
- **Help with near-twins:** when the model is unsure, show the two closest items instead of choosing one.
