"""Shared vocabulary: the allowed values for every tag.

The taxonomy (categories, subcategories, colour families, patterns) and the rules Claude follows to choose a
subcategory and colours come from one file, web/src/lib/taxonomy.json, also read by the web app: edit it there and
every script and the app pick up the change. Warmth levels are defined here (Python only).
"""

import json
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "database"  # original photos (the pipeline's input)
WARDROBE_DIR = DATA_DIR / "wardrobe"
CLOUD_ENV = DATA_DIR.parent / ".env.cloud"  # cloud keys (DATABASE_URL, Supabase) for the pipeline; see DEPLOY.md
# The wardrobe folder is flat: every photo lies directly in it and is known by its file name everywhere (database,
# cloud key wardrobe/<name>, labels, eval caches). No folder means anything.
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
# Your hand labels (category, subcategory, colours, pattern, ...) by file name: the only place they are kept.
LABELS_PATH = Path(__file__).resolve().parent / "manual_labels.json"


# In web/ because the deployed web app is built from web/ only.
TAXONOMY_PATH = Path(__file__).resolve().parent.parent / "web" / "src" / "lib" / "taxonomy.json"
_FILE = json.loads(TAXONOMY_PATH.read_text())


# Categories and subcategories sorted, as when they were read from the folders: the tagger's prompt lists them in this
# order, and changing it would change the prompt. (The file's order is the app's tab order.)
TAXONOMY = {c: sorted(subs) for c, subs in sorted(_FILE["categories"].items())}
CATEGORIES = list(TAXONOMY)
SUBCATEGORIES = sorted({s for subs in TAXONOMY.values() for s in subs})

# Broad colour families: shade differences (navy vs light blue) all count as the same family.
COLOR_FAMILIES = _FILE["colors"]
# The rules Claude follows: "subcategories" (the step-by-step subcategory rules) and "colors" (the colour rule).
RULES = _FILE["rules"]
COLOR_RULE = RULES["colors"]
COLORS = list(COLOR_FAMILIES)
COLORS_TEXT = "; ".join(f"{c} = {d}" for c, d in COLOR_FAMILIES.items())

# Only solid vs patterned: fine pattern names are too hard to label consistently.
PATTERNS = list(_FILE["patterns"])
PATTERN_TEXT = "; ".join(f"{p} = {meaning}" for p, meaning in _FILE["patterns"].items())

# Warmth = the weather the item is comfortable in on its own (not layered). Tagged by the model.
WARMTH = {
    0: "no warmth role: bags, belts, jewellery",
    1: "hot, above 25°C / 77°F: tank tops, linen shorts, sundresses, sandals",
    2: "warm, 18–25°C / 64–77°F: t-shirts, shirts, jerseys, light dresses, skirts, shorts, sneakers",
    3: "mild, 12–18°C / 54–64°F: hoodies, light sweaters, blazers, light jackets, jeans, light scarves",
    4: "cool, 3–12°C / 37–54°F: wool sweaters, fleece, wool coats, leather boots, wool hats and scarves",
    5: "cold, below 3°C / 37°F: down jackets, parkas, snow boots, heavy knit hats and scarves",
}
WARMTH_RULE = (
    "Rate the item alone, not the outfit it might be layered in. If between two levels, decide by fabric weight (thick vs thin)."
)
