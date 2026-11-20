from evaluate import METRICS, show

LABEL = {"category": "upper_body", "subcategory": "coat", "colors": ["black"], "pattern": "solid"}


def score(pred):
    return {name: fn(LABEL, pred) for name, fn in METRICS}


def test_all_metrics_pass_for_an_exact_match():
    assert all(score(dict(LABEL)).values())


def test_subcategory_needs_the_right_category_too():
    s = score({**LABEL, "category": "lower_body"})
    assert not s["category"] and not s["subcategory"]


def test_main_colour_in_models_colours():
    s = score({**LABEL, "colors": ["grey", "black"]})
    assert not s["main color"]
    assert s["main color in model's colors"]


def test_show():
    assert show(["black", "white"]) == "black, white"
    assert show(3) == "3"
