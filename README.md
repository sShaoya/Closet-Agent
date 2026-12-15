<div align="center">

# Closet Agent

### Your wardrobe, remembered.

A personal wardrobe assistant that turns outfit photos into a visual history of what you wear.

**Snap an outfit → review the matches → save the collage.**

[The experience](#the-experience) · [Under the hood](#under-the-hood) · [Evaluation](#evaluation) · [Run locally](#run-locally)

![Closet Agent workflow illustration: an outfit photo becomes reviewed wardrobe matches and a saved outfit collage.](docs/assets/closet-agent.svg)

<sub>Workflow illustration. Personal wardrobe photos and the local database are not included in this repository.</sub>

</div>

## The idea

I built Closet Agent to connect the clothes I own with the outfits I actually wear. Instead of manually logging every piece, I send an outfit photo, check the suggested wardrobe matches, and save it. Over time, those small interactions become a browsable outfit calendar and a record of which pieces get worn most.

## The experience

| | What you can do |
| :--- | :--- |
| **Log an outfit** | Attach a photo in chat. The assistant identifies visible pieces and suggests items from your wardrobe. |
| **Keep the final say** | Confirm a match, replace it, remove a piece, or add something the assistant missed before saving. |
| **Build a visual journal** | Save a collage of the outfit and its confirmed pieces, then revisit it in the calendar. |
| **Explore your wardrobe** | Browse categories and subcategories, filter items, and see wear counts and last-worn dates. |
| **Spot your habits** | Compare most- and least-worn items across the week, month, or year. |
| **Ask what to wear** | Get an outfit from your own wardrobe using today's Vancouver weather, excluding pieces worn in the last three days. |

The interface supports desktop navigation and a phone-sized layout. Chat history stays in the browser across reloads and page changes.

## Under the hood

```mermaid
flowchart LR
    User[Outfit photo] --> Web[Next.js · React · TypeScript]
    Web --> AI[Claude vision + structured output]
    AI --> Review[User reviews wardrobe matches]
    Review --> Save[Local crop + collage]
    Save --> DB[(SQLite + photo files)]
    DB --> Views[Wardrobe · Stats · Calendar]
    Import[Python import + tagging] --> DB
    Weather[Open-Meteo] --> Outfit[Outfit recommendation]
    DB --> Outfit
    Outfit --> Web
```

| Layer | Built with |
| :--- | :--- |
| Application | Next.js App Router, React, TypeScript, Tailwind CSS |
| AI | Claude vision, structured JSON output, schema validation |
| Storage | SQLite through `node:sqlite`, local photo storage |
| Images | Sharp; optional local U²-Net person detection through ONNX Runtime |
| Data pipeline | Python, Pillow, shared tag vocabulary, hand-labeled evaluation data |
| Verification | Vitest, Playwright, pytest, ESLint, TypeScript |

### Decisions that matter

- **Confirm before saving.** Model suggestions remain editable. Every remaining piece must be confirmed before an outfit can be saved, so a wrong match doesn't silently enter the wear history.
- **Bound the AI work.** Photo analysis uses one call to identify pieces and at most one matching call per detected piece. Recommendations use at most three calls and sixteen wardrobe photos. Saving a collage makes no AI calls.
- **Validate model output.** Structured responses are checked against schemas. Refusals, truncated replies, and malformed output become explicit errors.
- **Process collages locally.** Person detection and cropping run on the application's server. If the optional segmentation model is missing or cropping fails, the original photo is used.
- **Keep suggestions separate from history.** A recommended outfit doesn't change wear counts or appear in the calendar. Only an outfit the user saves becomes part of the record.
- **Test away from personal data.** Unit and end-to-end tests use temporary or synthetic data. Manual browser verification runs against an isolated copy.

## Evaluation

The wardrobe tagger is evaluated against **107 manually labeled photos** using checked-in cached predictions for `claude-haiku-5-5`.

| Tagging metric | Correct / scored | Accuracy |
| :--- | ---: | ---: |
| Category | 107 / 107 | **100.0%** |
| Subcategory | 106 / 107 | **99.1%** |
| Primary color | 95 / 107 | **88.8%** |
| Solid vs. patterned | 102 / 107 | **95.3%** |

These are results on a small, personal wardrobe dataset, not a general benchmark. They measure **item tagging**, not outfit-photo matching or recommendation quality. Warmth is model-assigned and is not scored against manual labels.

The numbers above are calculated from the [manual labels](closet-agent/pipeline/manual_labels.json) and [cached predictions](closet-agent/pipeline/eval_runs/claude-haiku-5-5.json), using the comparisons in the [evaluation script](closet-agent/pipeline/evaluate.py). Reading those files to calculate the scores requires no API calls. The evaluation script tags missing predictions if its cache is incomplete; `--refresh` explicitly re-tags photos and incurs API costs.

## Run locally

This is a functional, single-user application designed to run locally. It is not a hosted multi-user service. The repository does not include my wardrobe photos or populated database.

### Prerequisites

- Node.js 24+ and npm, with support for `node:sqlite`.
- Python 3.11+ for wardrobe import, tagging, and pipeline tests.
- An Anthropic API key for live chat, photo analysis, and wardrobe tagging.
- Google Chrome for the Playwright end-to-end suite.

### Install

```bash
git clone https://github.com/sShaoya/Closet-Agent.git
cd Closet-Agent/closet-agent

python3 -m venv .venv
.venv/bin/python -m pip install -r pipeline/requirements.txt

cd web
npm ci
```

Create a local `closet-agent/.env` file containing `ANTHROPIC_API_KEY=your-key`. Both the web app and Python pipeline read this file. Keep it out of version control.

### Explore with synthetic data

From `closet-agent/web/`:

```bash
# Creates synthetic wardrobe items and outfit history in ../.e2e/data.
node e2e/seed.mts

# Point the app at the synthetic data, separate from your personal wardrobe.
CLOSET_DATA_DIR="$PWD/../.e2e/data" \
CLOSET_CACHE_DIR="$PWD/../.e2e/cache" \
npm run dev
```

Open [localhost:3000](http://localhost:3000). Wardrobe, Stats, and Calendar can be explored without AI calls; synthetic images are simple placeholders. Live chat and photo analysis require the API key and incur costs. The seed command replaces its synthetic dataset each time it runs.

<details>
<summary><strong>Use your own wardrobe</strong></summary>

Create `closet-agent/database/wardrobe/` and arrange clothing photos in category folders, with optional subcategory folders:

```text
database/wardrobe/
├── upper-body/
│   ├── t-shirts/
│   └── sweaters/
├── lower-body/
│   └── jeans/
└── shoes/
```

The Python pipeline derives its tag taxonomy from this folder structure. Importing makes **one Claude call per new photo**; start with a small batch. From `closet-agent/`:

```bash
.venv/bin/python pipeline/import_wardrobe.py --limit 5
```

This imports up to five new items and initializes the SQLite schema. Then start the web app without the synthetic-data overrides:

```bash
cd web
npm run dev
```

Original photos, saved collages, and the database stay in the git-ignored `closet-agent/database/` directory. Outfit photos and candidate wardrobe images are sent to Anthropic for AI analysis; local storage does not mean inference runs offline. The optional person-cropping model is not bundled; saving falls back to the full photo when it is absent.

</details>

## Checks

From `closet-agent/web/`:

```bash
npm run lint          # ESLint
npm run typecheck     # Next.js route types + TypeScript
npm test              # Vitest unit tests
npm run test:py       # Python pipeline tests
npm run test:e2e      # Playwright against its own synthetic data
```

The end-to-end suite builds and starts a separate instance on port `3124`. AI responses in automated browser tests are mocked; those tests make no paid Claude calls.

## Find your way around

```text
closet-agent/
├── web/
│   ├── src/app/           Pages and API routes
│   ├── src/components/    Chat, wardrobe, stats, and calendar UI
│   ├── src/lib/           Matching, storage, image processing, and AI
│   ├── tests/             Unit tests
│   └── e2e/               Browser tests and synthetic fixtures
└── pipeline/              Import, tagging, manual labels, and evaluation
openspec/                  Behavior specifications and change history
```

Start with the [outfit logging flow](closet-agent/web/src/lib/ootd.ts), [matching logic](closet-agent/web/src/lib/matching.ts), [recommendation flow](closet-agent/web/src/lib/recommend.ts), or [tagger evaluation](closet-agent/pipeline/evaluate.py).
