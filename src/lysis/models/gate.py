"""Gate: ship a candidate model only if it is not worse than the current one on a frozen holdout."""

import hashlib
import json
import os
import sys
from pathlib import Path

from lysis.models.artifact import load_meta
from lysis.models.baseline import labels_only_ranker
from lysis.models.evaluate import evaluate, load_dataset
from lysis.models.gbm import make_gbm_ranker

HOLDOUT_PATH = Path("models/holdout.json")
GATE_PATH = Path("models/gate.json")
TOLERANCE = 0.005


def load_holdout(df, path=HOLDOUT_PATH):
    """Frozen once: new repos never join it, so scores stay comparable between runs."""
    if path.exists():
        return set(json.loads(path.read_text()))
    repos = sorted(
        r for r in df["repo"].unique() if int(hashlib.sha1(r.encode()).hexdigest(), 16) % 5 == 0
    )
    path.write_text(json.dumps(repos))
    return set(repos)


def holdout_scores(df, holdout):
    test = df[df["repo"].isin(holdout)]
    train = df[~df["repo"].isin(holdout)]
    return {
        "n": len(test),
        "gbm": evaluate(make_gbm_ranker(train), test, ks=()),
        "labels": evaluate(labels_only_ranker, test, ks=()),
    }


def passes(new, old, tol=TOLERANCE):
    if new["gbm"]["ap"] <= new["labels"]["ap"] or new["gbm"]["auc"] <= new["labels"]["auc"]:
        return False
    if old is None:
        return True
    return new["gbm"]["ap"] >= old["gbm"]["ap"] - tol and new["gbm"]["auc"] >= old["gbm"]["auc"] - tol


def main():
    if not HOLDOUT_PATH.exists():
        sys.exit("models/holdout.json is missing: run train.py locally and commit it.")
    df = load_dataset()
    new = holdout_scores(df, load_holdout(df))
    try:
        old = load_meta().get("holdout")
    except FileNotFoundError:
        old = None
    ship = passes(new, old)
    GATE_PATH.write_text(json.dumps({"ship": ship, "candidate": new, "current": old}, indent=1))
    print(GATE_PATH.read_text())
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"ship={'true' if ship else 'false'}\n")


if __name__ == "__main__":
    main()