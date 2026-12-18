"""Send one clothing image to Claude and get structured tags back."""

import base64
import io
import json
import os
from pathlib import Path

import anthropic
from dotenv import load_dotenv
from PIL import Image
from vocab import (
    CATEGORIES,
    COLOR_RULE,
    COLORS,
    COLORS_TEXT,
    PATTERN_TEXT,
    PATTERNS,
    SUBCATEGORIES,
    TAXONOMY,
    WARMTH,
    WARMTH_RULE,
)

load_dotenv()

MODEL = os.getenv("TAG_MODEL", "claude-haiku-5-5")
MAX_SIDE = 800  # resize before sending: fewer pixels = fewer tokens

# The user's subcategory rules: one file, also read by the web app's outfit-photo prompt, so both pick subcategories
# the same way. It lives in web/ because the deployed web app is built from web/ only.
RULES_PATH = Path(__file__).resolve().parent.parent / "web" / "src" / "lib" / "subcategoryRules.json"


def read_rules(path: Path = RULES_PATH) -> str:
    """The rules text. Stops if the file can't be read: tags made without the rules would be quietly worse."""
    try:
        return json.loads(path.read_text())["rules"]
    except (OSError, ValueError, KeyError) as e:
        raise SystemExit(f"Can't read the subcategory rules from {path}: {e}") from e


TAXONOMY_TEXT = "; ".join(f"{c}: {', '.join(subs)}" for c, subs in TAXONOMY.items())
WARMTH_TEXT = "; ".join(f"{k} = {v}" for k, v in WARMTH.items()) + ". " + WARMTH_RULE

# Forcing Claude to "call" this tool guarantees we get JSON in exactly this shape.
TAG_TOOL = {
    "name": "save_tags",
    "description": "Save structured tags for one clothing item.",
    "strict": True,  # guarantees every value comes from the enums below
    "input_schema": {
        "type": "object",
        "additionalProperties": False,
        "properties": {
            "category": {"type": "string", "enum": CATEGORIES},
            "subcategory": {
                "type": "string",
                "enum": SUBCATEGORIES,
                "description": f"Must belong to the chosen category. Category -> subcategories: {TAXONOMY_TEXT}",
            },
            "item_type": {
                "type": "string",
                "description": "the specific item in a few words, e.g. oversized "
                "graphic t-shirt, wide-leg jeans, chelsea boots, midi wrap dress",
            },
            "colors": {
                "type": "array",
                "items": {"type": "string", "enum": COLORS},
                "description": f"1 or 2 entries. {COLOR_RULE} Families: {COLORS_TEXT}",
            },
            "pattern": {"type": "string", "enum": PATTERNS, "description": PATTERN_TEXT},
            "warmth": {"type": "integer", "enum": list(WARMTH), "description": WARMTH_TEXT},
            "description": {
                "type": "string",
                "description": "One sentence with distinguishing details (collar, buttons, fit, logos) "
                "that would help recognise this exact item in an outfit photo.",
            },
        },
        "required": ["category", "subcategory", "item_type", "colors", "pattern", "warmth", "description"],
    },
}

PROMPT = (
    "This is a product photo of one clothing item or accessory from my wardrobe. "
    "Tag it by calling save_tags. Choose the single best category and a subcategory that belongs to it."
    "\n\n" + read_rules()
)

client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY from .env

# What tag_image can raise for one photo: the API call failed, the image could not be read,
# or the reply had no tags / a missing field. Callers skip that photo and go on.
TAG_ERRORS = (anthropic.APIError, OSError, ValueError, KeyError)


def load_image_b64(path: str) -> str:
    img = Image.open(path)
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGB", img.size, "white")  # transparent PNGs -> white background
        bg.paste(img, mask=img.split()[-1])
        img = bg
    else:
        img = img.convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return base64.standard_b64encode(buf.getvalue()).decode()


def clean_tags(tags: dict) -> dict:
    """Fix what the strict schema can't enforce: at most 2 distinct colours, and a subcategory that belongs
    to the category (flagged with subcategory_mismatch if not). Returns a new dict."""
    tags = dict(tags)
    tags["colors"] = list(dict.fromkeys(tags["colors"]))[:2]
    if tags["subcategory"] not in TAXONOMY.get(tags["category"], []):
        tags["subcategory_mismatch"] = True
    return tags


def tag_image(path: str, model: str = MODEL):
    """Return (tags_dict, usage) for one image."""
    response = client.messages.create(
        model=model,
        max_tokens=1024,
        tools=[TAG_TOOL],
        tool_choice={"type": "tool", "name": "save_tags"},
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": load_image_b64(path)}},
                    {"type": "text", "text": PROMPT},
                ],
            }
        ],
    )
    for block in response.content:
        if block.type == "tool_use":
            return clean_tags(block.input), response.usage
    raise ValueError(f"No tags returned for {path}")


if __name__ == "__main__":
    import json
    import sys

    tags, usage = tag_image(sys.argv[1])
    print(json.dumps(tags, indent=2))
    print(f"tokens: {usage.input_tokens} in / {usage.output_tokens} out")
