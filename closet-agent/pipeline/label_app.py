"""Manual labeling page: tag wardrobe photos by hand to build an evaluation set.

Run:  .venv/bin/streamlit run label_app.py
Photos come from the flat wardrobe folder; labels are saved to manual_labels.json, keyed by file name (the only
place your labels live). The sidebar groups photos by your labels, photos with no label first.
"""

import json
import os
from pathlib import Path

import streamlit as st
from vocab import COLOR_FAMILIES, COLOR_RULE, COLORS, IMAGE_EXTS, PATTERN_TEXT, PATTERNS, TAXONOMY, WARDROBE_DIR

HERE = Path(__file__).resolve().parent
LABELS_PATH = Path(os.environ.get("LABELS_PATH", HERE / "manual_labels.json"))  # override for testing
TARGET_PER_SUB = 3


# ---------- data ----------
def load_labels() -> dict:
    if LABELS_PATH.exists():
        return json.loads(LABELS_PATH.read_text())
    return {}


def save_labels(labels: dict) -> None:
    tmp = LABELS_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(labels, indent=2, ensure_ascii=False))
    tmp.replace(LABELS_PATH)  # atomic: never leaves a half-written file


UNLABELED = ("", "no label yet")


def photo_groups(labels: dict) -> dict[tuple[str, str], list[str]]:
    """The photos of the flat wardrobe folder (file names), grouped by YOUR label: photos with no label first, then
    each category / subcategory in taxonomy order. Labels live only in the labels file; no folder means anything."""
    photos = sorted(p.name for p in WARDROBE_DIR.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)
    out: dict[tuple[str, str], list[str]] = {UNLABELED: [n for n in photos if n not in labels]}
    for cat, subs in TAXONOMY.items():
        for s in subs:
            out[(cat, s)] = []
    for n in photos:
        if n in labels:
            out.setdefault((labels[n]["category"], labels[n]["subcategory"]), []).append(n)
    return {g: ns for g, ns in out.items() if ns}


st.set_page_config(page_title="Wardrobe labeling", layout="wide")
groups = photo_groups(load_labels())
if not groups:
    st.write(f"No photos in {WARDROBE_DIR}.")
    st.stop()
keys = list(groups)
name = lambda g: g[1] if g == UNLABELED else f"{g[0]}/{g[1]}"
by_name = {name(g): g for g in keys}


def n_labeled(g, labels) -> int:
    return sum(p in labels for p in groups[g])


def needed(g) -> int:
    return min(TARGET_PER_SUB, len(groups[g]))


# ---------- navigation ----------
# All moves go through these functions, which run as button callbacks (before the page is redrawn).
# State: st.session_state["group"] (the dropdown) and st.session_state["idx::<group>"] (photo index).
def idx_key(g) -> str:
    return f"idx::{name(g)}"


def move_to(g, i: int, msg: str | None = None):
    st.session_state["group"] = g
    st.session_state[idx_key(g)] = i % len(groups[g])
    if msg:
        st.session_state["flash"] = ("info", msg)


def step(g, i: int, delta: int):
    move_to(g, i + delta)


def next_unlabeled(g, i: int):
    """Next unlabeled photo in this subcategory; if none are left, the next subcategory that has one."""
    labels = load_labels()
    paths = groups[g]
    for d in range(1, len(paths) + 1):
        j = (i + d) % len(paths)
        if paths[j] not in labels:
            return move_to(g, j)
    start = keys.index(g)
    for d in range(1, len(keys)):
        g2 = keys[(start + d) % len(keys)]
        for j, p in enumerate(groups[g2]):
            if p not in labels:
                return move_to(g2, j, f"No unlabeled photos left in {name(g)} → moved to {name(g2)}.")
    st.session_state["flash"] = ("success", "Every photo is labeled 🎉")


def next_needed_sub(g):
    """First unlabeled photo in the next subcategory that has fewer than the target number of labels."""
    labels = load_labels()
    start = keys.index(g)
    for d in range(1, len(keys) + 1):
        g2 = keys[(start + d) % len(keys)]
        if g2 != UNLABELED and n_labeled(g2, labels) < needed(g2):
            j = next(j for j, p in enumerate(groups[g2]) if p not in labels)
            return move_to(g2, j, f"Moved to {name(g2)} ({n_labeled(g2, labels)}/{needed(g2)} labeled).")
    st.session_state["flash"] = ("success", f"Every subcategory has at least {TARGET_PER_SUB} labels 🎉")


def on_group_change():
    g = st.session_state["group"]
    if idx_key(g) not in st.session_state:  # first visit: start at its first unlabeled photo
        labels = load_labels()
        st.session_state[idx_key(g)] = next((j for j, p in enumerate(groups[g]) if p not in labels), 0)


def save_current(g, i: int, path: str):
    """Form submit callback: read the form's widget values, save, optionally move on."""
    k = lambda f: f"{f}::{path}"
    ss = st.session_state
    main_color, second_color = ss[k("main_color")], ss[k("second_color")]
    if main_color is None or ss[k("catsub")] is None:
        ss["flash"] = ("error", "Not saved: pick a category / subcategory and a main color.")
        return
    cat, sub = ss[k("catsub")]
    labels = load_labels()  # re-read so a second open tab can't overwrite newer labels
    labels[path] = {
        "category": cat,
        "subcategory": sub,
        "item_type": ss[k("item_type")].strip(),
        "colors": [main_color] + ([second_color] if second_color not in ("(none)", main_color) else []),
        "pattern": ss[k("pattern")],
    }
    save_labels(labels)
    ss["flash"] = ("success", f"Saved ✓  {Path(path).name}")
    if ss.get("auto_next"):
        next_unlabeled(g, i)


def delete_current(path: str):
    labels = load_labels()
    labels.pop(path, None)
    save_labels(labels)
    st.session_state["flash"] = ("info", "Label deleted.")


# ---------- initial position (restored from the URL, so a refresh keeps your place) ----------
qp = st.query_params
if st.session_state.get("group") not in groups:  # first visit, or its group emptied (e.g. all labeled)
    g0 = by_name.get(qp.get("g"), keys[0])
    st.session_state["group"] = g0
    i0 = qp.get("i", "")
    if str(i0).isdigit():
        st.session_state[idx_key(g0)] = int(i0)
    else:
        on_group_change()

labels = load_labels()

# ---------- sidebar ----------
with st.sidebar:
    done_subs = sum(n_labeled(g, labels) >= needed(g) for g in keys)
    st.header("Progress")
    st.progress(done_subs / len(keys), text=f"{done_subs}/{len(keys)} subcategories done · {len(labels)} photos labeled")
    st.selectbox("Your label", keys, format_func=name, key="group", on_change=on_group_change)
    st.dataframe(
        {
            "": ["✅" if n_labeled(g, labels) >= needed(g) else "⬜" for g in keys],
            "subcategory": [name(g) for g in keys],
            "labeled": [f"{n_labeled(g, labels)}/{needed(g)}" for g in keys],
            "photos": [len(groups[g]) for g in keys],
        },
        hide_index=True,
        height=35 * len(keys) + 38,
    )

group = st.session_state["group"]
paths = groups[group]
if idx_key(group) not in st.session_state:
    on_group_change()
idx = st.session_state[idx_key(group)] % len(paths)
path = paths[idx]
existing = labels.get(path, {})
st.query_params.update({"g": name(group), "i": str(idx)})

# ---------- main ----------
st.subheader(f"{group[0]} / {group[1]} — photo {idx + 1} of {len(paths)}")
nav = st.columns([1, 1, 1.6, 2, 3])
nav[0].button("◀ Prev", on_click=step, args=(group, idx, -1), width="stretch")
nav[1].button("Next ▶", on_click=step, args=(group, idx, 1), width="stretch")
nav[2].button("Next unlabeled ⏭", on_click=next_unlabeled, args=(group, idx), width="stretch")
nav[3].button(f"Next subcategory under {TARGET_PER_SUB} ⏩", on_click=next_needed_sub, args=(group,), width="stretch")
nav[4].markdown(f"{'✅ **already labeled**' if existing else '⬜ **not labeled yet**'}  \n`{Path(path).name}`")

if "flash" in st.session_state:
    kind, msg = st.session_state.pop("flash")
    getattr(st, kind)(msg)

img_col, form_col = st.columns([1, 1])
img_col.image(str(WARDROBE_DIR / path), width="stretch")

with form_col:
    k = lambda f: f"{f}::{path}"  # per-photo widget keys, so each photo keeps its own values

    # One form: no reruns while you fill it in, and Enter = Save.
    with st.form(key=k("form"), border=False, enter_to_submit=True):
        pairs = [(c, s) for c, subs in TAXONOMY.items() for s in subs]
        cur = (existing.get("category", group[0]), existing.get("subcategory", group[1]))
        st.selectbox(
            "Category / subcategory",
            pairs,
            index=pairs.index(cur) if cur in pairs else None,
            format_func=lambda p: f"{p[0]} / {p[1]}",
            key=k("catsub"),
        )
        st.text_input(
            "Item type (optional)",
            existing.get("item_type", ""),
            placeholder="e.g. wide-leg jeans, chelsea boots",
            key=k("item_type"),
        )
        c3, c4 = st.columns(2)
        old_colors = [c for c in existing.get("colors", []) if c in COLORS]  # drop values no longer offered
        c3.selectbox(
            "Main color",
            COLORS,
            index=COLORS.index(old_colors[0]) if old_colors else None,
            help=COLOR_RULE,
            format_func=lambda c: f"{c}  ({COLOR_FAMILIES[c]})",
            placeholder="pick one",
            key=k("main_color"),
        )
        second = ["(none)"] + COLORS
        c4.selectbox(
            "Second color (optional)",
            second,
            index=second.index(old_colors[1]) if len(old_colors) > 1 else 0,
            format_func=lambda c: c if c == "(none)" else f"{c}  ({COLOR_FAMILIES[c]})",
            key=k("second_color"),
        )
        st.radio(
            "Pattern",
            PATTERNS,
            horizontal=True,
            help=PATTERN_TEXT,
            index=PATTERNS.index(existing.get("pattern", "solid")),
            key=k("pattern"),
        )
        st.form_submit_button("💾 Save  (Enter)", type="primary", width="stretch", on_click=save_current, args=(group, idx, path))

    st.checkbox("After saving, go to the next unlabeled photo", key="auto_next")
    if existing:
        st.button("🗑 Delete this label", on_click=delete_current, args=(path,))
