"""Score the tagger against your manual labels (manual_labels.json).

Usage:
    python evaluate.py                              # default model (TAG_MODEL in .env)
    python evaluate.py --model claude-sonnet-5-5    # compare another model
    python evaluate.py --refresh                    # re-tag instead of using cached predictions

Model predictions are cached in eval_runs/<model>.json, so re-running the report costs nothing.
Only photos you labeled are tagged. Mismatches are written to eval_runs/<model>_mismatches.csv.
"""

import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

from import_wardrobe import PRICES
from tagger import MODEL, TAG_ERRORS, tag_image
from vocab import DATA_DIR

HERE = Path(__file__).resolve().parent
LABELS_PATH = HERE / "manual_labels.json"
RUNS_DIR = HERE / "eval_runs"


def predict(paths: list[str], model: str, refresh: bool) -> dict:
    RUNS_DIR.mkdir(exist_ok=True)
    cache_path = RUNS_DIR / f"{model}.json"
    cache = {} if refresh or not cache_path.exists() else json.loads(cache_path.read_text())
    todo = [p for p in paths if p not in cache]
    tokens_in = tokens_out = 0
    for n, p in enumerate(todo, 1):
        try:
            tags, usage = tag_image(str(DATA_DIR / p), model=model)
        except TAG_ERRORS as e:  # keep going; the photo is reported as missing
            print(f"❌ {p}: {e}")
            continue
        cache[p] = tags
        tokens_in += usage.input_tokens
        tokens_out += usage.output_tokens
        print(f"  tagged {n}/{len(todo)}  {p}", end="\r")
        cache_path.write_text(json.dumps(cache, indent=2))  # save as we go
    if todo:
        p_in, p_out = PRICES.get(model, (0, 0))
        cost = tokens_in / 1e6 * p_in + tokens_out / 1e6 * p_out
        print(f"\nTagged {len(todo)} photos · {tokens_in:,} in / {tokens_out:,} out tokens · ≈ ${cost:.4f}")
    return cache


# Each metric: (name, function(label, pred) -> True/False, or None to skip this photo)
METRICS = [
    ("category", lambda l, p: l["category"] == p["category"]),
    ("subcategory", lambda l, p: (l["category"], l["subcategory"]) == (p["category"], p["subcategory"])),
    ("main color", lambda l, p: l["colors"][0] == p["colors"][0]),
    ("main color in model's colors", lambda l, p: l["colors"][0] in p["colors"]),
    ("pattern", lambda l, p: l["pattern"] == p["pattern"]),
]
FIELD_OF = {"category": "category", "subcategory": "subcategory", "main color": "colors", "pattern": "pattern"}


def show(v):
    return ", ".join(v) if isinstance(v, list) else str(v)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=MODEL)
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()

    labels = json.loads(LABELS_PATH.read_text())
    preds = predict(sorted(labels), args.model, args.refresh)
    pairs = [(path, labels[path], preds[path]) for path in sorted(labels) if path in preds]
    if len(pairs) < len(labels):
        print(f"⚠️  {len(labels) - len(pairs)} labeled photos have no prediction (see errors above)")

    print(f"\nModel: {args.model} · {len(pairs)} labeled photos\n")
    print(f"{'field':30s} {'accuracy':>9s}   correct/scored")
    mismatches = []
    for name, fn in METRICS:
        results = [(path, l, p, fn(l, p)) for path, l, p in pairs]
        scored = [r for r in results if r[3] is not None]
        ok = sum(r[3] for r in scored)
        print(f"{name:30s} {ok / len(scored):>8.1%}   {ok}/{len(scored)}")
        if name in FIELD_OF:
            f = FIELD_OF[name]
            for path, l, p, good in scored:
                if not good:
                    mine = f"{l['category']}/{l['subcategory']}" if f == "subcategory" else show(l[f])
                    model = f"{p['category']}/{p['subcategory']}" if f == "subcategory" else show(p[f])
                    mismatches.append({"field": name, "photo": path, "you": mine, "model": model})

    # Most common disagreements per field: tells you whether the model or the label scheme is the problem.
    print("\nMost common disagreements (you → model):")
    by_field = defaultdict(Counter)
    for m in mismatches:
        by_field[m["field"]][(m["you"], m["model"])] += 1
    for field, counts in by_field.items():
        top = ", ".join(f"{a} → {b} ×{n}" for (a, b), n in counts.most_common(4))
        print(f"  {field:20s} {top}")

    # Subcategory accuracy per subcategory, worst first
    per = defaultdict(lambda: [0, 0])
    for _, l, p in pairs:
        key = f"{l['category']}/{l['subcategory']}"
        per[key][0] += (l["category"], l["subcategory"]) == (p["category"], p["subcategory"])
        per[key][1] += 1
    weak = sorted(per.items(), key=lambda kv: kv[1][0] / kv[1][1])
    print("\nSubcategory accuracy, worst first:")
    print("  " + " · ".join(f"{k} {ok}/{n}" for k, (ok, n) in weak if ok < n) or "  all correct")

    # Warmth isn't hand-labeled; show the model's average per subcategory as a sanity check.
    warmth = defaultdict(list)
    for _, l, p in pairs:
        warmth[l["subcategory"]].append(p["warmth"])
    avg = sorted(((sum(v) / len(v), k) for k, v in warmth.items()), reverse=True)
    print("\nModel warmth, average per subcategory (not scored; check the order makes sense):")
    print("  " + " > ".join(f"{k} {a:.1f}" for a, k in avg))

    out = RUNS_DIR / f"{args.model}_mismatches.csv"
    with out.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["field", "photo", "you", "model"])
        w.writeheader()
        w.writerows(mismatches)
    print(f"\n{len(mismatches)} mismatches written to {out.relative_to(HERE)}")


if __name__ == "__main__":
    main()
