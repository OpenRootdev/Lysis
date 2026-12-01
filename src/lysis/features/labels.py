"""Build first-timer labels into data/labels.csv. Incremental and time-budgeted."""

import argparse
import csv
import json
import os
import re
import time
from pathlib import Path

import httpx
from dotenv import load_dotenv

from lysis.ingestion.github_client import GitHubClient, RateLimitError

LINK = re.compile(r"(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s*#(\d+)", re.IGNORECASE)
STORE = Path("models/labels_store.csv")  # every label found so far (committed and cached)
OUT = Path("data/labels.csv")


def linked_issues(pr):
    return {int(n) for n in LINK.findall(pr.get("body") or "")}


def is_first_timer(gh, full_name, login, before):
    """True if the author had no commits in the repo before `before`."""
    params = {"author": login, "until": before, "per_page": 1}
    try:
        return len(gh.get(f"/repos/{full_name}/commits", params, cache_first=True)) == 0
    except httpx.HTTPStatusError:
        return False


def load_store(path=STORE):
    if not path.exists():
        return {}
    with open(path, newline="") as f:
        return {(r["repo"], int(r["issue_number"])): int(r["first_timer"]) for r in csv.DictReader(f)}


def write_rows(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["repo", "issue_number", "first_timer"])
        w.writerows(rows)


def main():
    load_dotenv()
    p = argparse.ArgumentParser()
    p.add_argument("--max-minutes", type=float, default=None)
    args = p.parse_args()
    deadline = time.monotonic() + args.max_minutes * 60 if args.max_minutes else None
    gh = GitHubClient()
    gh.deadline = deadline
    known = load_store()
    rows, seen, complete = [], set(), True
    files = sorted(Path("data/raw").glob("*.json"))
    try:
        for i, path in enumerate(files, 1):
            print(f"{i}/{len(files)} {path.stem}", flush=True)
            d = json.loads(path.read_text())
            name = d["repo"]["full_name"]
            closed = {x["number"] for x in d["closed_issues"]}
            for pr in d["merged_prs"]:
                if pr["user"]["type"] == "Bot":
                    continue
                issues = linked_issues(pr) & closed
                need = [n for n in issues if (name, n) not in known]
                if need:
                    if deadline and time.monotonic() > deadline:
                        raise TimeoutError
                    first = int(is_first_timer(gh, name, pr["user"]["login"], pr["created_at"]))
                    for n in need:
                        known[(name, n)] = first
                for n in sorted(issues):
                    if (name, n) not in seen:
                        seen.add((name, n))
                        rows.append((name, n, known[(name, n)]))
    except (TimeoutError, RateLimitError) as e:
        complete = False
        print("stopped early:", type(e).__name__, flush=True)
    write_rows(STORE, [(r, n, v) for (r, n), v in sorted(known.items())])
    if complete:
        write_rows(OUT, rows)
        print(len(rows), "labeled issues;", sum(r[2] for r in rows), "first-timer positives")
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"complete={'true' if complete else 'false'}\n")


if __name__ == "__main__":
    main()