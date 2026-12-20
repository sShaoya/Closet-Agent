"""Bulk-import wardrobe/<category>/[<subcategory>/]*.png into the cloud, then report tagging accuracy.

Each new photo: a shrunk WebP copy uploaded to Supabase Storage, then tagged by Claude, then its row stored in
Supabase Postgres. If the upload fails, nothing is tagged or stored, so the next run tries that photo again.
Needs closet-agent/.env.cloud.

Usage:
    python import_wardrobe.py --limit 5     # try a few first
    python import_wardrobe.py               # import everything (skips items already in the DB)
    python import_wardrobe.py --report      # only print the accuracy report
    python import_wardrobe.py --retag       # tag every stored item again, e.g. after a prompt change
"""

import argparse
from pathlib import Path

import db
from cloud_storage import UploadError, shrink_wardrobe_photo, upload
from tagger import MODEL, TAG_ERRORS, tag_image
from vocab import DATA_DIR, IMAGE_EXTS, TAXONOMY, WARDROBE_DIR

# USD per million tokens. Check https://platform.claude.com/docs/en/about-claude/pricing
PRICES = {
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-sonnet-5-5": (2.00, 10.00),
}


def find_images(root: Path):
    """Yield (category, subcategory, image) for the folders taxonomy.json lists; the folder is the correct answer.
    A listed subcategory may have no folder yet (added to the file first): it simply has no photos."""
    for cat, subs in TAXONOMY.items():
        for sub in subs:
            folder = root / cat if sub == cat else root / cat / sub
            if not folder.is_dir():
                continue
            for img in sorted(folder.iterdir()):
                if img.suffix.lower() in IMAGE_EXTS:
                    yield cat, sub, img


def unlisted_folders(root: Path) -> list[tuple[str, int]]:
    """Folders under `root` with photos that taxonomy.json doesn't list, with their photo counts, e.g.
    [("upper_body/vest", 2)]. Their photos are not imported: Claude could not answer that subcategory anyway."""
    listed = {root / cat if sub == cat else root / cat / sub for cat, subs in TAXONOMY.items() for sub in subs}
    found = []
    for folder in sorted({p.parent for p in root.rglob("*") if p.suffix.lower() in IMAGE_EXTS}):
        if folder not in listed:
            n = sum(1 for p in folder.iterdir() if p.suffix.lower() in IMAGE_EXTS)
            found.append(("wardrobe/" if folder == root else str(folder.relative_to(root)), n))
    return found


def _upload(path: str, img: Path) -> bool:
    """Shrink and upload one photo under its path (an existing photo with that key is replaced). False if it failed."""
    try:
        upload(path, shrink_wardrobe_photo(img), "image/webp")
    except (UploadError, OSError) as e:
        print(f"❌ {path}: upload failed: {e}")
        return False
    return True


def import_all(root: Path, limit: int | None, model: str):
    """Bring the cloud up to date with the Mac folder, photo by photo, using each photo's checksum:
    new photo → upload, tag, insert; same checksum → skip; another checksum (photo replaced) → upload, re-tag, same id;
    no checksum stored yet → upload once, record it (no tagging); new path whose checksum belongs to another
    item (moved or renamed) → warn, skip. Then warn about items whose photo is gone from the Mac."""
    conn = db.connect()
    done, tokens_in, tokens_out = 0, 0, 0
    counts = {"new": 0, "retagged": 0, "uploaded": 0, "warned": 0}

    for folder_cat, folder_sub, img in find_images(root):
        if limit is not None and done >= limit:
            break
        path = str(img.relative_to(DATA_DIR))  # stored relative, e.g. wardrobe/shoes/x.png
        checksum = db.checksum_of(img)
        stored = db.item_by_path(conn, path)
        if stored and stored["checksum"] == checksum:
            continue
        if stored and stored["checksum"] is None:
            # Stored before checksums existed: the cloud may hold an older photo. Upload once; tags stay.
            if _upload(path, img):
                db.set_checksum(conn, stored["id"], checksum)
                counts["uploaded"] += 1
                done += 1
            continue
        if stored:
            # Replaced under the same name: upload, then tag, then save checksum + tags together. The id stays, so
            # its outfits keep it. A failed step saves nothing, so the next run sees "changed" again and retries.
            if not _upload(path, img):
                continue
            try:
                tags, usage = tag_image(str(img), model=model)
            except TAG_ERRORS as e:
                print(f"❌ {path}: {e}")
                continue
            db.update_photo(conn, stored["id"], checksum, tags)
            tokens_in += usage.input_tokens
            tokens_out += usage.output_tokens
            counts["retagged"] += 1
            done += 1
            print(f"🔄 {img.name}: new photo for item {stored['id']} → {tags['subcategory']} / {tags['item_type']}")
            continue
        twin = db.item_by_checksum(conn, checksum)
        if twin:
            # Same photo under a new path (moved or renamed): importing it would add a duplicate item. Fix it by hand.
            print(f"⚠️  {path} looks like item {twin['id']} ({twin['image_path']}), same photo: skipped")
            counts["warned"] += 1
            continue
        # Photo first: never store an item whose photo isn't in the cloud, and don't pay for tagging a photo that
        # can't be uploaded. (Uploaded but not tagged is harmless: the next run uploads it again.)
        if not _upload(path, img):
            continue
        try:
            tags, usage = tag_image(str(img), model=model)
        except TAG_ERRORS as e:  # keep going if one image fails
            print(f"❌ {path}: {e}")
            continue

        db.insert_item(conn, path, folder_cat, folder_sub, tags, checksum=checksum)
        tokens_in += usage.input_tokens
        tokens_out += usage.output_tokens
        done += 1
        counts["new"] += 1
        mark = "✅" if (tags["category"], tags["subcategory"]) == (folder_cat, folder_sub) else "❗"
        print(
            f"{mark} {img.name}: {tags['category']} / {tags['subcategory']} / {tags['item_type']} / {', '.join(tags['colors'])}"
        )

    for folder, n in unlisted_folders(root):
        print(f"⚠️  {folder} is not in taxonomy.json: {n} photo{'s' if n != 1 else ''} skipped")
        counts["warned"] += 1

    # The Mac folder is an inbox, the cloud owns the catalog: a photo gone from the Mac only gets a warning.
    for item in db.list_items(conn):
        if not (DATA_DIR / item["image_path"]).exists():
            print(f"⚠️  item {item['id']} ({item['image_path']}): photo not on the Mac (kept in the cloud)")
            counts["warned"] += 1

    p_in, p_out = PRICES.get(model, (0, 0))
    cost = tokens_in / 1e6 * p_in + tokens_out / 1e6 * p_out
    print(
        f"\nImported {counts['new']} new items · re-tagged {counts['retagged']} replaced photos · uploaded {counts['uploaded']} photos again (no tagging) · {counts['warned']} warnings"
        f" · {tokens_in:,} in / {tokens_out:,} out tokens · ≈ ${cost:.4f}"
    )
    conn.close()


def retag_all(model: str):
    """Tag every stored item again with the current prompt (e.g. after the rules change). Each item keeps its id,
    photo and folder, so its outfits keep it; only its tags change. Each item is saved on its own, so a run that stops
    loses nothing; running it again re-tags all items. Photos are not uploaded again: they haven't changed."""
    conn = db.connect()
    items = db.list_items(conn)
    done, tokens_in, tokens_out = 0, 0, 0
    for item in items:
        path = item["image_path"]
        try:
            tags, usage = tag_image(str(DATA_DIR / path), model=model)
        except TAG_ERRORS as e:  # keep the old tags and go on
            print(f"❌ {path}: {e}")
            continue
        db.update_item_tags(conn, item["id"], tags)
        tokens_in += usage.input_tokens
        tokens_out += usage.output_tokens
        done += 1
    p_in, p_out = PRICES.get(model, (0, 0))
    cost = tokens_in / 1e6 * p_in + tokens_out / 1e6 * p_out
    print(f"\nRe-tagged {done} of {len(items)} items · {tokens_in:,} in / {tokens_out:,} out tokens · ≈ ${cost:.4f}")
    conn.close()


def report():
    conn = db.connect()
    rows = conn.execute("SELECT image_path, folder_category, folder_subcategory, category, subcategory FROM items").fetchall()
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
            print(f"  {r['folder_category']}/{r['folder_subcategory']} → {r['category']}/{r['subcategory']}   {r['image_path']}")
    conn.close()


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
