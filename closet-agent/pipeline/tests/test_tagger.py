import re

import pytest
from PIL import Image
from tagger import MAX_SIDE, PROMPT, clean_tags, load_image_b64, read_rules
from vocab import TAXONOMY

CATEGORY = next(iter(TAXONOMY))
SUBCATEGORY = TAXONOMY[CATEGORY][0]


def test_clean_tags_dedupes_and_caps_colours():
    tags = clean_tags({"category": CATEGORY, "subcategory": SUBCATEGORY, "colors": ["black", "black", "white", "red"]})
    assert tags["colors"] == ["black", "white"]
    assert "subcategory_mismatch" not in tags


def test_clean_tags_flags_a_subcategory_from_another_category():
    tags = clean_tags({"category": CATEGORY, "subcategory": "not-a-subcategory", "colors": ["black"]})
    assert tags["subcategory_mismatch"] is True


def test_clean_tags_does_not_change_its_input():
    original = {"category": CATEGORY, "subcategory": SUBCATEGORY, "colors": ["red", "red"]}
    clean_tags(original)
    assert original["colors"] == ["red", "red"]


def test_load_image_b64_flattens_transparency_and_shrinks(tmp_path):
    import base64
    import io

    path = tmp_path / "item.png"
    Image.new("RGBA", (2000, 1000), (0, 0, 0, 0)).save(path)
    img = Image.open(io.BytesIO(base64.b64decode(load_image_b64(str(path)))))
    assert img.format == "JPEG"
    assert max(img.size) == MAX_SIDE
    assert img.getpixel((0, 0))[0] > 240  # transparent -> white


def test_read_rules_returns_the_text(tmp_path):
    path = tmp_path / "r.json"
    path.write_text('{"rules": {"subcategories": "a\\nb", "colors": "c"}}')
    assert read_rules(path) == "a\nb"


def test_read_rules_missing_file_names_it(tmp_path):
    with pytest.raises(SystemExit, match="nope.json"):
        read_rules(tmp_path / "nope.json")


def test_shared_rules_cover_every_group():
    # Step 0 picks the category; each category's steps sit in its own tag. Inside a tag, the answers (the names after
    # "→") must be exactly that category's subcategories in taxonomy.json: one renamed there but not in the rules (or the reverse)
    # would tell Claude to pick a name it can't use.
    rules = read_rules()
    assert "Step 0: choose the category" in rules
    for category in ["upper_body", "lower_body", "shoes"]:
        assert f"<{category}>" in rules and f"</{category}>" in rules
        section = rules.split(f"<{category}>")[1].split(f"</{category}>")[0]
        answers = set(re.findall(r"→ (?!go to step)([a-z_-]+)", section))
        assert answers == set(TAXONOMY[category]), category


def test_prompt_ends_with_the_shared_rules():
    assert PROMPT.startswith("This is a product photo of one clothing item")
    assert PROMPT.endswith(read_rules())


def test_every_category_has_rules_or_is_named_as_having_none():
    # A new category in taxonomy.json (e.g. outerwear) must get its own tag or be named in the "no rules" line on purpose.
    assert_rules_cover(read_rules(), TAXONOMY)


def test_a_category_missing_from_the_rules_fails_the_check():
    with pytest.raises(AssertionError, match="outerwear"):
        assert_rules_cover(read_rules(), {**TAXONOMY, "outerwear": ["cape"]})


def assert_rules_cover(rules: str, taxonomy: dict) -> None:
    no_rules_line = next(line for line in rules.splitlines() if "no rules" in line).lower()
    for category in taxonomy:
        has_tag = f"<{category}>" in rules
        assert has_tag or category.replace("_", " ") in no_rules_line, f"{category} has no rules and isn't named"


def test_tagger_prompt_unchanged():
    """The prompt and tool text, saved before the taxonomy moved to taxonomy.json: the move must not change a single
    character, or tag accuracy could shift without anyone re-running the eval."""
    import json
    from pathlib import Path

    import tagger

    saved = (Path(__file__).parent / "fixtures" / "tagger_prompt.txt").read_text()
    assert tagger.PROMPT + "\n---\n" + json.dumps(tagger.TAG_TOOL, indent=2, ensure_ascii=False) + "\n" == saved
