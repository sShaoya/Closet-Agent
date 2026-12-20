"""Wardrobe page: every photo in the flat wardrobe folder, grouped by YOUR labels (manual_labels.json), photos with no
label in their own group. The browsing view of the flat folder: it reads the labels, so it can never drift from them.
Optional ?category=<name> shows one category.

Run:  ../.venv/bin/streamlit run wardrobe_page.py"""

import json
from collections import defaultdict
from pathlib import Path

import streamlit as st
from PIL import Image
from vocab import IMAGE_EXTS, LABELS_PATH, TAXONOMY, WARDROBE_DIR

HERE = Path(__file__).resolve().parent
THUMB_DIR = HERE / ".thumbs"
THUMB_SIDE = 320
COLS = 6


def thumbnail(name: str) -> str:
    """Small JPEG copy of a photo (originals are up to several MB), cached in .thumbs/."""
    src = WARDROBE_DIR / name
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


labels = json.loads(LABELS_PATH.read_text()) if LABELS_PATH.exists() else {}
photos = sorted(p.name for p in WARDROBE_DIR.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)

st.title("👗 My wardrobe (your labels)")
if not photos:
    st.info(f"No photos in {WARDROBE_DIR}.")
    st.stop()

# Group by YOUR label (manual_labels.json), in taxonomy order; photos with no label in their own group at the end.
NO_LABEL = "no label yet"
order = {(c, s): i for i, (c, s) in enumerate((c, s) for c, subs in TAXONOMY.items() for s in subs)}
groups = defaultdict(lambda: defaultdict(list))
for n in photos:
    lab = labels.get(n)
    groups[lab["category"] if lab else NO_LABEL][lab["subcategory"] if lab else NO_LABEL].append(n)
rank = lambda c, s: 10_000 if c == NO_LABEL else order.get((c, s), 999)
categories = sorted(groups, key=lambda c: min(rank(c, s) for s in groups[c]))

options = ["all"] + categories
current = st.query_params.get("category", "all")
choice = st.pills(
    "Category",
    options,
    default=current if current in options else "all",
    format_func=lambda c: f"{c} ({len(photos) if c == 'all' else sum(map(len, groups[c].values()))})",
)
choice = choice or "all"
if choice != current:
    st.query_params["category"] = choice

shown = categories if choice == "all" else [choice]
for cat in shown:
    subs = groups[cat]
    st.header(f"{cat}  ·  {sum(map(len, subs.values()))}")
    for sub in sorted(subs, key=lambda s: rank(cat, s)):
        names = subs[sub]
        if cat != NO_LABEL:
            st.subheader(f"{sub}  ·  {len(names)}", divider="gray")
        for row_start in range(0, len(names), COLS):
            cols = st.columns(COLS)
            for col, n in zip(cols, names[row_start : row_start + COLS]):
                lab = labels.get(n)
                with col:
                    st.image(thumbnail(n), width="stretch")
                    if lab:
                        st.markdown(f"**{lab.get('item_type') or sub}**")
                        st.caption(f"{' · '.join(lab.get('colors', []))} · {lab.get('pattern', '')}")
                    else:
                        st.caption(n)
