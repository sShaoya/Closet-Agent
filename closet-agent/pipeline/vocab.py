"""Shared vocabulary: the allowed values for every tag.

Used by tagger.py (what Claude may answer) and label_app.py (what you may answer),
so model tags and your manual labels can be compared directly.
Edit the lists here; both sides pick up the change.
"""

from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "database"  # original photos (the pipeline's input)
WARDROBE_DIR = DATA_DIR / "wardrobe"
CLOUD_ENV = DATA_DIR.parent / ".env.cloud"  # cloud keys (DATABASE_URL, Supabase) for the pipeline; see DEPLOY.md
# Photo paths stored anywhere (DB, labels, eval caches) are relative to DATA_DIR, e.g. "wardrobe/shoes/x.png".
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def read_taxonomy(root: Path = WARDROBE_DIR) -> dict[str, list[str]]:
    """Read categories and subcategories from the folder tree.

    wardrobe/<category>/<subcategory>/*.png  -> category with subcategories
    wardrobe/<category>/*.png                -> category with no subfolders (subcategory = category)
    """
    taxonomy = {}
    for cat in sorted(p for p in root.iterdir() if p.is_dir()):
        subs = sorted(p.name for p in cat.iterdir() if p.is_dir())
        taxonomy[cat.name] = subs or [cat.name]
    return taxonomy


def folder_of(cat: str, sub: str, root: Path = WARDROBE_DIR) -> Path:
    return root / cat if sub == cat else root / cat / sub


TAXONOMY = read_taxonomy()
CATEGORIES = list(TAXONOMY)
SUBCATEGORIES = sorted({s for subs in TAXONOMY.values() for s in subs})

# Broad colour families: shade differences (navy vs light blue) all count as the same family.
COLOR_FAMILIES = {
    "black": "black, charcoal-black",
    "white": "white, off-white, cream, ivory",
    "grey": "light grey to charcoal",
    "brown": "brown, beige, camel, tan, khaki",
    "blue": "navy, blue, light blue, denim",
    "green": "green, olive, mint",
    "red": "red, burgundy, wine",
    "pink": "pink, rose, blush",
    "purple": "purple, lilac, lavender",
    "yellow": "yellow, mustard",
    "orange": "orange, rust",
    "metallic": "silver, gold",
    "multicolor": "several colours, none dominant",
}
COLOR_RULE = (
    "Main colour family first, then a second one only if it clearly covers a large part of the item. "
    "Use multicolor only if no colour dominates."
)
COLORS = list(COLOR_FAMILIES)
COLORS_TEXT = "; ".join(f"{c} = {d}" for c, d in COLOR_FAMILIES.items())

# Only solid vs patterned: fine pattern names are too hard to label consistently.
PATTERNS = ["solid", "patterned"]
PATTERN_TEXT = (
    "solid = one colour or plain fabric (texture like ribbing or cable knit, and a small logo, "
    "still count as solid); patterned = stripes, checks, prints, graphics or a large logo"
)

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
