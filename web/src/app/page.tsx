"use client";

import { useEffect, useState } from "react";
import AboutSection from "@/components/AboutSection";
import IssueCard from "@/components/IssueCard";
import Link from "next/link";

import {
  API,
  parseRepo,
  getModel,
  rank,
  sendVote,
  type Issue,
  type ModelMeta,
  type RankResponse,
} from "@/lib/api";

import Image from "next/image";
import RepoFinder from "@/components/RepoFinder";
import AuthButton from "@/components/AuthButton";
import HistoryButton from "@/components/HistoryButton";
import { logActivity } from "@/lib/activity";

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<RankResponse | null>(null);
  const [meta, setMeta] = useState<ModelMeta | null>(null);
  const [votes, setVotes] = useState<Record<string, "up" | "down">>({});

  useEffect(() => {
    getModel()
      .then(setMeta)
      .catch(() => setMeta(null));
  }, []);

  async function run(input: string) {
    const name = parseRepo(input);

    if (!/^[\w\.-]+\/[\w\.-]+$/.test(name)) {
      setError("Enter a repository as owner/name, for example psf/requests.");
      return;
    }

    setLoading(true);
    setSlow(false);
    setError(null);

    const timer = setTimeout(() => setSlow(true), 4000);

    try {
      const res = await rank(name, 10);
      setData(res);
      window.history.replaceState(null, "", `?repo=${res.repo}`);

      try {
        sessionStorage.setItem("lysis:last", JSON.stringify(res));
      } catch {
        /* storage unavailable */
      }

      void logActivity({ kind: "rank", repo: res.repo });
      setVotes({});
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }

  async function vote(issue: Issue, up: boolean) {
    if (!data) return;

    const key = `${data.repo}#${issue.number}`;

    setVotes((v) => ({ ...v, [key]: up ? "up" : "down" }));

    void logActivity({
      kind: "vote",
      repo: data.repo,
      issue_number: issue.number,
      helpful: up,
    });

    try {
      await sendVote({
        repo: data.repo,
        issue_number: issue.number,
        score: issue.score,
        helpful: up,
        model_date: data.model_date,
      });
    } catch {
      setVotes((v) => {
        const next = { ...v };
        delete next[key];
        return next;
      });

      setError("Could not save your vote. Try again.");
    }
  }

  const max = data ? Math.max(...data.issues.map((i) => i.score), 0.0001) : 1;

  const btn =
    "inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-800 text-zinc-300 hover:border-emerald-400 hover:text-emerald-400";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1600px] flex-col px-4 pb-8 pt-4 sm:px-6 sm:pt-6 lg:px-8 bg-[radial-gradient(40rem_26rem_at_50%_46dvh,rgba(16,185,129,0.10),transparent)] bg-no-repeat">
      <header className="shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 font-mono text-sm text-emerald-400">
            <Image
              src="/lysis.svg"
              alt=""
              width={25}
              draggable={false}
              height={25}
              className="pointer-events-none h-8 w-8 select-none rounded-sm"
            />
            lysis
            <span className="text-zinc-600">/</span>
            <span className="text-zinc-500">v0.1</span>
          </div>

          <div className="flex items-center gap-2">
            {/* Architecture diagram link */}
            {data && !loading && (
              <Link
                href={`/diagram?repo=${encodeURIComponent(data.repo)}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Architecture diagram"
                data-tip="Architecture diagram"
                className={btn}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="9" y="3" width="6" height="5" rx="1" />
                  <rect x="3" y="16" width="6" height="5" rx="1" />
                  <rect x="15" y="16" width="6" height="5" rx="1" />
                  <path d="M12 8v3M6 16v-2a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v2" />
                </svg>
              </Link>
            )}

            {/* How it works info icon */}
            {data && !loading && data.insights && (
              <Link
                href="/insights"
                aria-label="How it works"
                data-tip="How it works"
                className={btn}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 11v5M12 8h.01" />
                </svg>
              </Link>
            )}

            <HistoryButton />
            <AuthButton />
          </div>
        </div>

        <h1 className="sr-only">
          Find the issues a beginner can actually finish.
        </h1>
      </header>

      <RepoFinder
        onPick={(name) => void run(name)}
        onClear={() => {
          setData(null);
          setError(null);
          window.history.replaceState(null, "", "/");
        }}
      >
        {loading && (
          <p className="mt-8 font-mono text-sm text-zinc-500">
            {slow
              ? "Waking the API, the first request can take up to a minute..."
              : "Fetching issues and ranking..."}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mt-8 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-300"
          >
            {error}
          </p>
        )}

        {data && !loading && (
          <section className="mt-8">
            {data.issues.length === 0 ? (
              <p className="text-zinc-400">
                No open, unassigned issues found for {data.repo}.
              </p>
            ) : (
              <>
                <div className="flex items-baseline justify-between font-mono text-xs text-zinc-500">
                  <span>
                    {data.issues.length} issues · {data.repo}
                  </span>
                  <span>higher score = better fit</span>
                </div>

                <details className="mt-2 text-sm text-zinc-400">
                  <summary className="cursor-pointer font-mono text-xs text-zinc-500 hover:text-zinc-300">
                    How to read the score
                  </summary>
                  <p className="mt-2 max-w-2xl leading-relaxed">
                    The score (0–1) estimates how likely a first-time
                    contributor is to get a pull request merged for that
                    issue, learned from past issues a newcomer actually
                    closed with a merged PR. Higher is better — but only
                    within this repository: scores are for ranking, not
                    probabilities, and can&apos;t be compared across
                    repositories or languages. Older issues lose score over
                    time (halved after a year), so stale issues sink. A high
                    score is no promise the issue is easy or that a PR will
                    be merged — read the issue and the contributing guide
                    first.
                  </p>
                </details>

                <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {data.issues.map((issue, idx) => (
                    <IssueCard
                      key={issue.number}
                      issue={issue}
                      index={idx}
                      max={max}
                      repo={data.repo}
                      chosen={votes[`${data.repo}#${issue.number}`]}
                      onVote={vote}
                    />
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        <AboutSection />

        <footer className="mt-16 border-t border-zinc-800 pt-6 text-center font-mono text-xs text-zinc-600">
          {meta
            ? `model ${meta.trained_at.slice(0, 10)} · ${meta.n_train.toLocaleString()} issues · CV AP ${meta.cv.ap} · AUC ${meta.cv.auc}`
            : "model info unavailable"}

          <div className="mt-2 flex justify-center gap-4">
            <a
              href="https://github.com/OpenRootdev/Lysis"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-400"
            >
              source
            </a>

            <a
              href={`${API}/docs`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-400"
            >
              api docs
            </a>

            <Link href="/privacy" className="hover:text-zinc-400">
              privacy
            </Link>
          </div>
        </footer>
      </RepoFinder>
    </main>
  );
}