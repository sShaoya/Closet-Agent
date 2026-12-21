import json

import vocab
from vocab import COLORS, PATTERNS, WARMTH


def _file():
    return json.loads(vocab.TAXONOMY_PATH.read_text())  # a fresh read of the file itself


def test_taxonomy_file_shape():
    data = _file()
    assert set(data) == {"categories", "colors", "patterns", "rules"}
    for cat, subs in data["categories"].items():
        assert subs and len(subs) == len(set(subs)), cat  # at least one subcategory, no repeats
        assert cat not in subs or subs == [cat], cat  # a flat category lists only itself
    assert data["colors"] and all(isinstance(v, str) and v for v in data["colors"].values())
    assert data["patterns"] and all(isinstance(v, str) and v for v in data["patterns"].values())


def test_vocab_comes_from_the_file():
    data = _file()
    # Python keeps its old order (categories and subcategories sorted), so the tagger prompt doesn't change.
    assert vocab.TAXONOMY == {c: sorted(s) for c, s in sorted(data["categories"].items())}
    assert vocab.COLOR_FAMILIES == data["colors"] and COLORS == list(data["colors"])
    assert data["patterns"] == {p: m for p, m in (pair.split(" = ", 1) for pair in vocab.PATTERN_TEXT.split("; "))}
    assert PATTERNS == list(data["patterns"])
    assert not hasattr(vocab, "read_taxonomy")  # the folders no longer define anything


def test_no_folder_helpers_and_labels_by_name():
    # The wardrobe is flat: no folder means anything, so there is nothing to compute a folder from.
    assert not hasattr(vocab, "folder_of")
    assert vocab.LABELS_PATH.name == "manual_labels.json"


def test_vocabulary_values_are_unchanged_by_the_move():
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


def test_rules_live_in_the_taxonomy_file():
    # All of Claude's rules have one home: the subcategory rules and the colour rule sit next to the names they use.
    import tagger

    rules = _file()["rules"]
    assert set(rules) == {"subcategories", "colors"}
    assert vocab.RULES == rules
    assert vocab.COLOR_RULE == rules["colors"]
    assert tagger.read_rules() == rules["subcategories"]
    assert not (vocab.TAXONOMY_PATH.parent / "subcategoryRules.json").exists()
