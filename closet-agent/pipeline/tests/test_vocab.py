from vocab import COLORS, PATTERNS, WARMTH, folder_of, read_taxonomy


def test_read_taxonomy_uses_subfolders_or_the_category_itself(tmp_path):
    (tmp_path / "upper_body" / "coat").mkdir(parents=True)
    (tmp_path / "upper_body" / "blazer").mkdir()
    (tmp_path / "shoes").mkdir()
    (tmp_path / "notes.txt").write_text("not a folder")
    assert read_taxonomy(tmp_path) == {"shoes": ["shoes"], "upper_body": ["blazer", "coat"]}


def test_folder_of(tmp_path):
    assert folder_of("shoes", "shoes", tmp_path) == tmp_path / "shoes"
    assert folder_of("upper_body", "coat", tmp_path) == tmp_path / "upper_body" / "coat"


def test_vocabulary_matches_the_web_app():
    # web/src/lib/wardrobe.ts COLOR_FAMILIES must list the same colours in the same order
    assert COLORS == [
        "black",
        "white",
        "grey",
        "brown",
        "blue",
        "green",
        "red",
        "pink",
        "purple",
        "yellow",
        "orange",
        "metallic",
        "multicolor",
    ]
    assert PATTERNS == ["solid", "patterned"]
    assert sorted(WARMTH) == [0, 1, 2, 3, 4, 5]
