"""Review page: photos where Claude disagrees with your label on subcategory, pattern or main color.

Run:  .venv/bin/streamlit run review_app.py
Reads model predictions from eval_runs/<model>.json (made by evaluate.py) and edits manual_labels.json.
Your decisions ("kept mine" / "changed") are remembered in eval_runs/review_status.json.
"""

import json
import os
from pathlib import Path

import streamlit as st
from vocab import COLOR_FAMILIES, COLORS, PATTERN_TEXT, PATTERNS, TAXONOMY, WARDROBE_DIR

HERE = Path(__file__).resolve().parent
LABELS_PATH = Path(os.environ.get("LABELS_PATH", HERE / "manual_labels.json"))  # override for testing
RUNS_DIR = Path(os.environ.get("RUNS_DIR", HERE / "eval_runs"))
STATUS_PATH = RUNS_DIR / "review_status.json"
PAIRS = [f"{c}/{s}" for c, subs in TAXONOMY.items() for s in subs]


def read_json(path: Path) -> dict:
    return json.loads(path.read_text()) if path.exists() else {}


def write_json(path: Path, data: dict) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False))
    tmp.replace(path)  # atomic


# Field accessors: how to read a field from a label/prediction, and how to write it back into a label.
def get(field: str, tags: dict) -> str:
    if field == "subcategory":
        return f"{tags['category']}/{tags['subcategory']}"
    if field == "main color":
        return tags["colors"][0]
    return tags[field]


def put(field: str, label: dict, value: str) -> None:
    if field == "subcategory":
        label["category"], label["subcategory"] = value.split("/", 1)
    elif field == "main color":
        rest = [c for c in label["colors"][1:] if c != value]  # keep your second color unless it's now the main
        label["colors"] = [value] + rest
    else:
        label[field] = value


FIELDS = {  # field -> (options, how to display an option)
    "subcategory": (PAIRS, lambda v: v),
    "pattern": (PATTERNS, lambda v: v),
    "main color": (COLORS, lambda v: f"{v}  ({COLOR_FAMILIES[v]})"),
}

st.set_page_config(page_title="Review disagreements", layout="wide")

models = sorted(p.stem for p in RUNS_DIR.glob("*.json") if p.name != "review_status.json")
if not models:
    st.error("No predictions yet. Run `python evaluate.py` first.")
    st.stop()
model = st.sidebar.selectbox("Model", models)
preds = read_json(RUNS_DIR / f"{model}.json")


def build_list() -> list[tuple[str, list[str]]]:
    """(photo, [fields Claude disagrees on]) — computed once, so rows don't vanish as you fix them."""
    labels = read_json(LABELS_PATH)
    out = []
    for path in sorted(labels):
        if not (WARDROBE_DIR / path).exists():
            st.session_state.setdefault("missing", []).append(path)
            continue
        if path in preds:
            diff = [f for f in FIELDS if get(f, labels[path]) != get(f, preds[path])]
            if diff:
                out.append((path, diff))
    return out


list_key = f"review_list::{model}"
if list_key not in st.session_state or st.sidebar.button("↻ Rebuild list"):
    st.session_state["missing"] = []
    st.session_state[list_key] = build_list()
items = st.session_state[list_key]

labels = read_json(LABELS_PATH)
status = read_json(STATUS_PATH).get(model, {})

# ---------- sidebar filters ----------
field_filter = st.sidebar.multiselect("Show disagreements on", list(FIELDS), default=list(FIELDS))
hide_done = st.sidebar.checkbox("Hide photos I've already reviewed", value=False)
n_done = sum(all(f in status.get(p, {}) for f in fs) for p, fs in items)
st.sidebar.progress(n_done / len(items) if items else 1.0, text=f"{n_done}/{len(items)} photos reviewed")
st.sidebar.caption(f"Pattern rule: {PATTERN_TEXT}")


# ---------- actions (button callbacks, run before the page redraws) ----------
def wkey(path: str, field: str) -> str:
    return f"val::{model}::{path}::{field}"


def use_claude(path: str, field: str):
    st.session_state[wkey(path, field)] = get(field, preds[path])


def save(path: str, fields: list[str]):
    labels = read_json(LABELS_PATH)  # re-read: the labeling page may have written in the meantime
    all_status = read_json(STATUS_PATH)
    st_model = all_status.setdefault(model, {}).setdefault(path, {})
    if any(st.session_state[wkey(path, f)] is None for f in fields):
        st.session_state["flash_error"] = f"Not saved: pick a value for every field of {Path(path).name}."
        return
    for f in fields:
        old, new = get(f, labels[path]), st.session_state[wkey(path, f)]
        if new != old:
            put(f, labels[path], new)
        st_model[f] = (
            "kept mine"
            if new == old and old != get(f, preds[path])
            else "agreed with Claude"
            if new == get(f, preds[path])
            else "changed"
        )
    write_json(LABELS_PATH, labels)
    write_json(STATUS_PATH, all_status)
    st.session_state["flash"] = f"Saved {Path(path).name}"


# ---------- page ----------
st.title("Where Claude disagrees with you")
st.caption(
    f"Model: {model} · {len(items)} photos disagree on at least one of: subcategory, pattern, main color. "
    "Pick the right value for each field, then Save. Fields that already agree aren't shown."
)
if "flash" in st.session_state:
    st.success(st.session_state.pop("flash"))
if "flash_error" in st.session_state:
    st.error(st.session_state.pop("flash_error"))
if st.session_state.get("missing"):
    st.warning(
        f"{len(st.session_state['missing'])} labeled photos were moved or deleted and are skipped. "
        "Rename the label back to the photo's file name in manual_labels.json, then click ↻ Rebuild list."
    )

shown = 0
for path, diff in items:
    fields = [f for f in diff if f in field_filter]
    if not fields or (hide_done and all(f in status.get(path, {}) for f in fields)):
        continue
    shown += 1
    label, pred = labels[path], preds[path]
    with st.container(border=True):
        img_col, form_col = st.columns([1, 3])
        img_col.image(str(WARDROBE_DIR / path), width="stretch")
        img_col.caption(f"`{Path(path).name}`")
        with form_col:
            done = status.get(path, {})
            st.markdown(f"**{get('subcategory', label)}** · Claude says: *{pred['item_type']}*")
            for f in fields:
                options, fmt = FIELDS[f]
                mine, theirs = get(f, label), get(f, pred)
                c1, c2, c3, c4 = st.columns([1.1, 2.2, 1.2, 1.3])
                c1.markdown(f"**{f}**")
                c1.caption(f"✔ {done[f]}" if f in done else "not reviewed")
                retired = mine not in options  # e.g. "multicolor", no longer an option
                c2.markdown(f"you: `{mine}`{' (no longer an option — pick one)' if retired else ''}  \nClaude: `{theirs}`")
                k = wkey(path, f)
                if k not in st.session_state:
                    st.session_state[k] = None if retired else mine
                c3.button("Use Claude's", key=f"use::{k}", on_click=use_claude, args=(path, f), width="stretch")
                c4.selectbox(f"{f} value", options, format_func=fmt, key=k, label_visibility="collapsed", placeholder="pick one")
            st.button("💾 Save", key=f"save::{model}::{path}", type="primary", on_click=save, args=(path, fields))

if shown == 0:
    st.info("Nothing to show with these filters. 🎉")
