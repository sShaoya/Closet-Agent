"""The labelling page on a temp flat wardrobe and a temp labels file (Streamlit AppTest, no browser, no cloud)."""

import json
from pathlib import Path

import pytest
import vocab
from PIL import Image
from streamlit.testing.v1 import AppTest

APP = str(Path(__file__).resolve().parent.parent / "label_app.py")


@pytest.fixture
def flat(tmp_path, monkeypatch):
    """A flat wardrobe with 2 photos: a.png labeled as a coat, b.png with no label yet."""
    wardrobe = tmp_path / "wardrobe"
    wardrobe.mkdir()
    for i, n in enumerate(["a.png", "b.png"]):
        Image.new("RGB", (20 + i, 20), "navy").save(wardrobe / n)
    labels = tmp_path / "labels.json"
    a = {"category": "upper_body", "subcategory": "coat", "item_type": "", "colors": ["blue"], "pattern": "solid"}
    labels.write_text(json.dumps({"a.png": a}))
    monkeypatch.setattr(vocab, "WARDROBE_DIR", wardrobe)
    monkeypatch.setenv("LABELS_PATH", str(labels))
    return labels


def test_starts_with_the_photos_that_have_no_label(flat):
    at = AppTest.from_file(APP, default_timeout=30).run()
    assert not at.exception
    assert at.selectbox(key="group").value == ("", "no label yet")
    assert "b.png" in at.markdown[0].value or any("b.png" in m.value for m in at.markdown)


def test_saving_a_photo_with_no_label_writes_its_category_under_its_name(flat):
    at = AppTest.from_file(APP, default_timeout=30).run()
    at.selectbox(key="catsub::b.png").set_value(("shoes", "boots"))
    at.selectbox(key="main_color::b.png").set_value("black")
    next(b for b in at.button if "Save" in b.label).click()
    at.run()
    saved = json.loads(flat.read_text())  # a fresh read of the file
    assert saved["b.png"]["category"] == "shoes" and saved["b.png"]["subcategory"] == "boots"
    assert saved["b.png"]["colors"] == ["black"]
    assert set(saved) == {"a.png", "b.png"}  # keyed by file name, nothing else
