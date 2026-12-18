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
    path.write_text('{"rules": "a\\nb"}')
    assert read_rules(path) == "a\nb"


def test_read_rules_missing_file_names_it(tmp_path):
    with pytest.raises(SystemExit, match="nope.json"):
        read_rules(tmp_path / "nope.json")


def test_shared_rules_cover_every_group():
    rules = read_rules()
    for word in ["UPPER BODY", "LOWER BODY", "SHOES", "fleece", "shorts", "sandal"]:
        assert word in rules


def test_prompt_ends_with_the_shared_rules():
    assert PROMPT.startswith("This is a product photo of one clothing item")
    assert PROMPT.endswith(read_rules())
