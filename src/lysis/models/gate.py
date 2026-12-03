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


def finish(result, enough):
    GATE_PATH.write_text(json.dumps(result, indent=1))
    print(GATE_PATH.read_text())
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"ship={'true' if result['ship'] else 'false'}\n")
            f.write(f"enough={'true' if enough else 'false'}\n")


def main():
    if not HOLDOUT_PATH.exists():
        sys.exit("models/holdout.json is missing: run train.py locally and commit it.")
    df = load_dataset()
    holdout = load_holdout(df)
    missing = len(holdout - set(df["repo"]))
    if missing > 0.1 * len(holdout):
        return finish({"ship": False, "reason": f"{missing} holdout repos not fetched yet"}, False)
    new = holdout_scores(df, holdout)
    try:
        old = load_meta().get("holdout")
    except FileNotFoundError:
        old = None
    finish({"ship": passes(new, old), "candidate": new, "current": old}, True)
    
if __name__ == "__main__":
        main()