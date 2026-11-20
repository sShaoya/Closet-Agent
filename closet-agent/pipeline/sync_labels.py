"""Fix labels after you move photos between wardrobe folders.

Labels (manual_labels.json) and cached predictions (eval_runs/*.json) are keyed by photo path.
When a photo moves, this finds it again by file name, updates the path, and sets the label's
category/subcategory to the new folder (moving a photo = correcting its subcategory).

Usage:  python sync_labels.py          # show what would change
        python sync_labels.py --apply  # write the changes
"""

import argparse
import json
from pathlib import Path

from vocab import DATA_DIR, TAXONOMY, WARDROBE_DIR, folder_of

HERE = Path(__file__).resolve().parent


def folder_tags(path: Path) -> tuple[str, str]:
    for cat, subs in TAXONOMY.items():
        for sub in subs:
            if path.parent == folder_of(cat, sub):
                return cat, sub
    raise ValueError(f"{path} is not in a known wardrobe folder")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()

    by_name = {p.name: p for p in WARDROBE_DIR.rglob("*") if p.is_file()}
    files = [HERE / "manual_labels.json"] + sorted((HERE / "eval_runs").glob("*.json"))
    for f in files:
        if not f.exists() or f.name == "review_status.json":
            continue
        data = json.loads(f.read_text())
        is_labels = f.name == "manual_labels.json"
        changed, lost = [], []
        for key in list(data):
            if (DATA_DIR / key).exists():
                continue
            new = by_name.get(Path(key).name)
            if new is None:
                lost.append(key)
                continue
            new_key = str(new.relative_to(DATA_DIR))
            entry = data.pop(key)
            if is_labels:  # predictions keep what the model said; your label follows the folder
                entry["category"], entry["subcategory"] = folder_tags(new)
            data[new_key] = entry
            changed.append(f"{key.removeprefix('wardrobe/')} → {new_key.removeprefix('wardrobe/')}")
        if changed or lost:
            print(f"{f.relative_to(HERE)}:")
            for c in changed:
                print(f"  moved   {c}")
            for l in lost:
                print(f"  ⚠️ file not found anywhere: {l}")
            if args.apply and changed:
                f.write_text(json.dumps(data, indent=2, ensure_ascii=False))
    if not args.apply:
        print("\n(dry run — add --apply to write)")


if __name__ == "__main__":
    main()
