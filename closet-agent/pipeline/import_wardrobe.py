"""Import the photos in the flat wardrobe/ folder into the cloud, then report Claude's tags against your hand labels.

A photo is known by its file name. Each new photo: a shrunk WebP copy uploaded to Supabase Storage (key
wardrobe/<name>), then tagged by Claude, then its row stored in Supabase Postgres. If the upload fails, nothing is
tagged or stored, so the next run tries that photo again. Your own labels live only in manual_labels.json (set them in
label_app.py); a photo without a label is imported anyway. Needs closet-agent/.env.cloud.

Usage:
    python import_wardrobe.py --limit 5     # try a few first
    python import_wardrobe.py               # import everything (skips photos already in the cloud and unchanged)
    python import_wardrobe.py --report      # only print the report (Claude vs. your labels)
    python import_wardrobe.py --retag       # tag every stored item again, e.g. after a prompt change
"""

import argparse
import json
from pathlib import Path

import db
from cloud_storage import UploadError, shrink_wardrobe_photo, upload, wardrobe_key
from tagger import MODEL, TAG_ERRORS, tag_image
from vocab import IMAGE_EXTS, LABELS_PATH, WARDROBE_DIR

# USD per million tokens. Check https://platform.claude.com/docs/en/about-claude/pricing
PRICES = {
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-sonnet-5-5": (2.00, 10.00),
}


def find_photos(root: Path) -> list[Path]:
    """The photos lying directly in the flat wardrobe folder."""
    return sorted(p for p in root.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)


def subfolder_photos(root: Path) -> list[tuple[str, int]]:
    """Subfolders of the wardrobe folder that hold photos, with their counts, e.g. [("old", 2)]. Not imported: the
    folder is flat, and a folder must never act as a label."""
    found = []
    for d in sorted(p for p in root.iterdir() if p.is_dir()):
        n = sum(1 for p in d.rglob("*") if p.suffix.lower() in IMAGE_EXTS)
        if n:
            found.append((d.name, n))
    return found


def load_labels(path: Path = LABELS_PATH) -> dict[str, dict]:
    """Your hand labels by file name; empty if the file doesn't exist."""
    return json.loads(path.read_text()) if path.exists() else {}


def _upload(name: str, img: Path) -> bool:
    """Shrink and upload one photo to wardrobe/<name> (an existing photo with that key is replaced). False if it failed."""
    try:
        upload(wardrobe_key(name), shrink_wardrobe_photo(img), "image/webp")
    except (UploadError, OSError) as e:
        print(f"❌ {name}: upload failed: {e}")
        return False
    return True


def _mark(tags: dict, label: dict | None) -> str:
    """✅ Claude agrees with your label, ❗ it doesn't, · no label yet."""
    if label is None:
        return "·"
    return "✅" if (tags["category"], tags["subcategory"]) == (label["category"], label["subcategory"]) else "❗"


def import_all(root: Path, limit: int | None, model: str, labels_path: Path = LABELS_PATH):
    """Bring the cloud up to date with the flat folder, photo by photo, using each photo's checksum:
    new photo → upload, tag, insert; same checksum → skip; another checksum (photo replaced) → upload, re-tag, same id;
    no checksum stored yet → upload once, record it (no tagging); new name whose checksum belongs to another item
    (renamed) → warn, skip. Then warn about photos in subfolders and items whose photo is gone from the Mac."""
    conn = db.connect()
    labels = load_labels(labels_path)
    done, tokens_in, tokens_out = 0, 0, 0
    counts = {"new": 0, "retagged": 0, "uploaded": 0, "warned": 0}

    for img in find_photos(root):
        if limit is not None and done >= limit:
            break
        name = img.name
        checksum = db.checksum_of(img)
        stored = db.item_by_name(conn, name)
        if stored and stored["checksum"] == checksum:
            continue
        if stored and stored["checksum"] is None:
            # Stored before checksums existed: the cloud may hold an older photo. Upload once; tags stay.
            if _upload(name, img):
                db.set_checksum(conn, stored["id"], checksum)
                counts["uploaded"] += 1
                done += 1
            continue
        if stored:
            # Replaced under the same name: upload, then tag, then save checksum + tags together. The id stays, so
            # its outfits keep it. A failed step saves nothing, so the next run sees "changed" again and retries.
            if not _upload(name, img):
                continue
            try:
                tags, usage = tag_image(str(img), model=model)
            except TAG_ERRORS as e:
                print(f"❌ {name}: {e}")
                continue
            db.update_photo(conn, stored["id"], checksum, tags)
            tokens_in += usage.input_tokens
            tokens_out += usage.output_tokens
            counts["retagged"] += 1
            done += 1
            print(f"🔄 {name}: new photo for item {stored['id']} → {tags['subcategory']} / {tags['item_type']}")
            continue
        twin = db.item_by_checksum(conn, checksum)
        if twin:
            # Same photo under a new name: importing it would add a duplicate item. Fix it by hand.
            print(f"⚠️  {name} looks like item {twin['id']} ({twin['name']}), same photo: skipped")
            counts["warned"] += 1
            continue
        # Photo first: never store an item whose photo isn't in the cloud, and don't pay for tagging a photo that
        # can't be uploaded. (Uploaded but not tagged is harmless: the next run uploads it again.)
        if not _upload(name, img):
            continue
        try:
            tags, usage = tag_image(str(img), model=model)
        except TAG_ERRORS as e:  # keep going if one image fails
            print(f"❌ {name}: {e}")
            continue

        db.insert_item(conn, name, tags, checksum=checksum)
        tokens_in += usage.input_tokens
        tokens_out += usage.output_tokens
        done += 1
        counts["new"] += 1
        print(
            f"{_mark(tags, labels.get(name))} {name}: {tags['category']} / {tags['subcategory']} / {tags['item_type']}"
            f" / {', '.join(tags['colors'])}"
        )

    for folder, n in subfolder_photos(root):
        print(f"⚠️  {folder}/ is a subfolder: {n} photo{'s' if n != 1 else ''} skipped (put photos directly in wardrobe/)")
        counts["warned"] += 1

    # The Mac folder is an inbox, the cloud owns the catalog: a photo gone from the Mac only gets a warning.
    for item in db.list_items(conn):
        if not (root / item["name"]).exists():
            print(f"⚠️  item {item['id']} ({item['name']}): photo not on the Mac (kept in the cloud)")
            counts["warned"] += 1

    p_in, p_out = PRICES.get(model, (0, 0))
    cost = tokens_in / 1e6 * p_in + tokens_out / 1e6 * p_out
    print(
        f"\nImported {counts['new']} new items · re-tagged {counts['retagged']} replaced photos · uploaded"
        f" {counts['uploaded']} photos again (no tagging) · {counts['warned']} warnings"
        f" · {tokens_in:,} in / {tokens_out:,} out tokens · ≈ ${cost:.4f}"
    )
    conn.close()


def retag_all(model: str, root: Path = WARDROBE_DIR):
    """Tag every stored item again with the current prompt (e.g. after the rules change). Each item keeps its id and
    photo, so its outfits keep it; only its tags change. Each item is saved on its own, so a run that stops
    loses nothing; running it again re-tags all items. Photos are not uploaded again: they haven't changed."""
    conn = db.connect()
    items = db.list_items(conn)
    done, tokens_in, tokens_out = 0, 0, 0
    for item in items:
        try:
            tags, usage = tag_image(str(root / item["name"]), model=model)
        except TAG_ERRORS as e:  # keep the old tags and go on
            print(f"❌ {item['name']}: {e}")
            continue
        db.update_item_tags(conn, item["id"], tags)
        tokens_in += usage.input_tokens
        tokens_out += usage.output_tokens
        done += 1
    p_in, p_out = PRICES.get(model, (0, 0))
    cost = tokens_in / 1e6 * p_in + tokens_out / 1e6 * p_out
    print(f"\nRe-tagged {done} of {len(items)} items · {tokens_in:,} in / {tokens_out:,} out tokens · ≈ ${cost:.4f}")
    conn.close()


def report_lines(items: list[dict], labels: dict[str, dict]) -> list[str]:
    """Claude's category and subcategory vs. your hand labels, for the items you labeled, and how many have no label."""
    scored = [(i, labels[i["name"]]) for i in items if i["name"] in labels]
    unlabeled = len(items) - len(scored)
    lines = []
    if scored:
        n = len(scored)
        cat_ok = sum(i["category"] == lab["category"] for i, lab in scored)
        sub_ok = sum(i["subcategory"] == lab["subcategory"] for i, lab in scored)
        lines += [
            f"Category vs. your labels:    {cat_ok}/{n} = {cat_ok / n:.1%}",
            f"Subcategory vs. your labels: {sub_ok}/{n} = {sub_ok / n:.1%}",
        ]
        wrong = [(i, lab) for i, lab in scored if (i["category"], i["subcategory"]) != (lab["category"], lab["subcategory"])]
        if wrong:
            lines.append("Mismatches (your label → Claude):")
            lines += [
                f"  {lab['category']}/{lab['subcategory']} → {i['category']}/{i['subcategory']}   {i['name']}" for i, lab in wrong
            ]
    lines.append(f"{unlabeled} photo{'s' if unlabeled != 1 else ''} have no label yet (label them in label_app.py)")
    return lines


def report(labels_path: Path = LABELS_PATH):
    with db.connect() as conn:
        items = db.list_items(conn)
    print("\n" + "\n".join(report_lines(items, load_labels(labels_path))) if items else "No items yet.")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    ap = argparse.ArgumentParser()
    ap.add_argument("--wardrobe", type=Path)
    ap.add_argument("--limit", type=int)
    ap.add_argument("--model", default=MODEL)
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--retag", action="store_true", help="tag every stored item again (1 Claude call each)")
    args = ap.parse_args(argv)
    if args.retag and (args.limit is not None or args.wardrobe is not None):
        ap.error("--retag re-tags every stored item; it can't be combined with --limit or --wardrobe")
    args.wardrobe = args.wardrobe or WARDROBE_DIR
    return args


if __name__ == "__main__":
    args = parse_args()
    if args.retag:
        retag_all(args.model)
    elif not args.report:
        import_all(args.wardrobe, args.limit, args.model)
    report()
