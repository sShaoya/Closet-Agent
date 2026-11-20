"""Bulk-import wardrobe/<category>/[<subcategory>/]*.png into SQLite, then report tagging accuracy.

Usage:
    python import_wardrobe.py --limit 5     # try a few first
    python import_wardrobe.py               # import everything (skips items already in the DB)
    python import_wardrobe.py --report      # only print the accuracy report
"""
import argparse
from pathlib import Path

import db
from tagger import IMAGE_EXTS, MODEL, TAXONOMY, WARDROBE_DIR, tag_image
from vocab import DATA_DIR

# USD per million tokens. Check https://platform.claude.com/docs/en/about-claude/pricing
PRICES = {
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-sonnet-5-5": (2.00, 10.00),
}


def find_images(root: Path):
    """Yield (category, subcategory, image) using the folder tree as the correct answer."""
    for cat, subs in TAXONOMY.items():
        for sub in subs:
            folder = root / cat if sub == cat else root / cat / sub
            for img in sorted(folder.iterdir()):
                if img.suffix.lower() in IMAGE_EXTS:
                    yield cat, sub, img


def import_all(root: Path, limit: int | None, model: str):
    conn = db.connect()
    done, tokens_in, tokens_out = 0, 0, 0

    for folder_cat, folder_sub, img in find_images(root):
        if limit is not None and done >= limit:
            break
        path = str(img.relative_to(DATA_DIR))  # stored relative, e.g. wardrobe/shoes/x.png
        if db.item_exists(conn, path):
            continue
        try:
            tags, usage = tag_image(str(img), model=model)
        except Exception as e:  # keep going if one image fails
            print(f"❌ {path}: {e}")
            continue

        db.insert_item(conn, path, folder_cat, folder_sub, tags)
        tokens_in += usage.input_tokens
        tokens_out += usage.output_tokens
        done += 1
        mark = "✅" if (tags["category"], tags["subcategory"]) == (folder_cat, folder_sub) else "❗"
        print(f"{mark} {img.name}: {tags['category']} / {tags['subcategory']} / {tags['item_type']} / "
              f"{', '.join(tags['colors'])}")

    p_in, p_out = PRICES.get(model, (0, 0))
    cost = tokens_in / 1e6 * p_in + tokens_out / 1e6 * p_out
    print(f"\nImported {done} items · {tokens_in:,} in / {tokens_out:,} out tokens · ≈ ${cost:.4f}")
    conn.close()


def report():
    conn = db.connect()
    rows = conn.execute("SELECT image_path, folder_category, folder_subcategory, category, subcategory "
                        "FROM items").fetchall()
    if not rows:
        print("No items yet.")
        return
    n = len(rows)
    cat_ok = sum(r["folder_category"] == r["category"] for r in rows)
    sub_ok = sum(r["folder_subcategory"] == r["subcategory"] for r in rows)
    print(f"\nCategory accuracy:    {cat_ok}/{n} = {cat_ok / n:.1%}")
    print(f"Subcategory accuracy: {sub_ok}/{n} = {sub_ok / n:.1%}")
    wrong = [r for r in rows if (r["folder_category"], r["folder_subcategory"]) != (r["category"], r["subcategory"])]
    if wrong:
        print("Mismatches (folder → model):")
        for r in wrong:
            print(f"  {r['folder_category']}/{r['folder_subcategory']} → {r['category']}/{r['subcategory']}"
                  f"   {r['image_path']}")
    conn.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--wardrobe", default=WARDROBE_DIR, type=Path)
    ap.add_argument("--limit", type=int)
    ap.add_argument("--model", default=MODEL)
    ap.add_argument("--report", action="store_true")
    args = ap.parse_args()

    if not args.report:
        import_all(args.wardrobe, args.limit, args.model)
    report()
