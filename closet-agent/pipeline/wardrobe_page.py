"""Wardrobe page: every item, grouped by category and subcategory (using Claude's tags in closet.db).
Optional ?category=<name> shows one category."""

from collections import defaultdict
from pathlib import Path

import db
import streamlit as st
from PIL import Image
from vocab import DATA_DIR, TAXONOMY, WARMTH

HERE = Path(__file__).resolve().parent
THUMB_DIR = HERE / ".thumbs"
THUMB_SIDE = 320
COLS = 6


def thumbnail(image_path: str) -> str:
    """Small JPEG copy of a photo (originals are up to several MB), cached in .thumbs/."""
    src = DATA_DIR / image_path
    dst = THUMB_DIR / f"{src.stem}.jpg"
    if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
        THUMB_DIR.mkdir(exist_ok=True)
        img = Image.open(src)
        if img.mode in ("RGBA", "LA", "P"):
            img = img.convert("RGBA")
            bg = Image.new("RGB", img.size, "white")  # transparent PNGs -> white background
            bg.paste(img, mask=img.split()[-1])
            img = bg
        else:
            img = img.convert("RGB")
        img.thumbnail((THUMB_SIDE, THUMB_SIDE))
        img.save(dst, "JPEG", quality=85)
    return str(dst)


conn = db.connect()
items = db.list_items(conn)
conn.close()

st.title("👗 My wardrobe")
if not items:
    st.info("No items yet. Run `python import_wardrobe.py` to tag your photos.")
    st.stop()

# Group by category -> subcategory, in taxonomy order (unknown ones at the end)
order = {(c, s): i for i, (c, s) in enumerate((c, s) for c, subs in TAXONOMY.items() for s in subs)}
groups = defaultdict(lambda: defaultdict(list))
for it in items:
    groups[it["category"]][it["subcategory"]].append(it)
categories = sorted(groups, key=lambda c: min(order.get((c, s), 999) for s in groups[c]))

options = ["all"] + categories
current = st.query_params.get("category", "all")
choice = st.pills(
    "Category",
    options,
    default=current if current in options else "all",
    format_func=lambda c: f"{c} ({len(items) if c == 'all' else sum(map(len, groups[c].values()))})",
)
choice = choice or "all"
if choice != current:
    st.query_params["category"] = choice

shown = categories if choice == "all" else [choice]
for cat in shown:
    subs = groups[cat]
    st.header(f"{cat}  ·  {sum(map(len, subs.values()))}")
    for sub in sorted(subs, key=lambda s: order.get((cat, s), 999)):
        sub_items = subs[sub]
        st.subheader(f"{sub}  ·  {len(sub_items)}", divider="gray")
        for row_start in range(0, len(sub_items), COLS):
            cols = st.columns(COLS)
            for col, it in zip(cols, sub_items[row_start : row_start + COLS]):
                t = it["tags"]
                with col:
                    st.image(thumbnail(it["image_path"]), width="stretch")
                    st.markdown(f"**{t['item_type']}**")
                    st.caption(
                        f"{' · '.join(t['colors'])} · {t['pattern']} · warmth {t['warmth']}",
                        help=f"{t['description']}\n\nWarmth {t['warmth']}: {WARMTH.get(t['warmth'], '')}",
                    )
