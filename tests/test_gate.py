import pandas as pd

from lysis.models.gate import load_holdout, passes


def scores(g_ap, g_auc, l_ap=0.1, l_auc=0.6):
    return {"n": 100, "gbm": {"ap": g_ap, "auc": g_auc}, "labels": {"ap": l_ap, "auc": l_auc}}


def test_passes_rules():
    old = scores(0.25, 0.78)
    assert passes(scores(0.26, 0.79), old)
    assert passes(scores(0.246, 0.776), old)
    assert not passes(scores(0.24, 0.78), old)
    assert not passes(scores(0.30, 0.80, l_ap=0.31), old)
    assert passes(scores(0.2, 0.7), None)


def test_holdout_is_frozen(tmp_path):
    p = tmp_path / "h.json"
    first = load_holdout(pd.DataFrame({"repo": [f"o/r{i}" for i in range(200)]}), p)
    assert 20 < len(first) < 60
    assert load_holdout(pd.DataFrame({"repo": [f"o/r{i}" for i in range(400)]}), p) == first