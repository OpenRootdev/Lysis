"use client";

import { useEffect, useRef, useState } from "react";
import AboutSection from "@/components/AboutSection";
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

import RepoFinder from "@/components/RepoFinder";
import AuthButton from "@/components/AuthButton";
import HistoryButton from "@/components/HistoryButton";
import IssueCard from "@/components/IssueCard";
import { logActivity } from "@/lib/activity";

const CELL = 12;
const LIFE = 1100;

type Dot = { cx: number; cy: number; born: number };

/** Hover pixels: the cursor leaves a fading trail of pixels. Only runs while the home screen is idle. */
function PixelField({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    let lastKey = "";
    let trail: Dot[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const frame = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      trail = trail.filter((d) => now - d.born < LIFE);
      trail.forEach((d, i) => {
        const a = 1 - (now - d.born) / LIFE;
        ctx.fillStyle =
          i >= trail.length - 3 ? `rgba(16,185,129,${a * 0.5})` : `rgba(113,113,122,${a * 0.3})`;
        ctx.fillRect(d.cx * CELL + 1, d.cy * CELL + 1, CELL - 2, CELL - 2);
      });
      raf = trail.length ? requestAnimationFrame(frame) : 0;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const cx = Math.floor(e.clientX / CELL);
      const cy = Math.floor(e.clientY / CELL);
      const key = `${cx},${cy}`;
      if (key === lastKey) return;
      lastKey = key;
      const now = performance.now();
      trail.push({ cx, cy, born: now });
      if (Math.random() < 0.35) {
        trail.push({
          cx: cx + Math.round(Math.random() * 2 - 1),
          cy: cy + Math.round(Math.random() * 2 - 1),
          born: now,
        });
      }
      if (trail.length > 60) trail = trail.slice(-60);
      if (!raf) raf = requestAnimationFrame(frame);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, w, h);
    };
  }, [active]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  );
}

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<RankResponse | null>(null);
  const [meta, setMeta] = useState<ModelMeta | null>(null);
  const [votes, setVotes] = useState<Record<string, "up" | "down">>({});
  const [idle, setIdle] = useState(true);

  useEffect(() => {
    getModel()
      .then(setMeta)
      .catch(() => setMeta(null));
  }, []);

  async function run(input: string) {
    const name = parseRepo(input);

    if (!/^[\w.-]+\/[\w.-]+$/.test(name)) {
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
  const navLink =
    "rounded-full px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-zinc-800/60 hover:text-zinc-100";

  return (
    <main
      id="main"
      className="relative z-0 mx-auto flex min-h-dvh w-full max-w-[1360px] flex-col px-4 pb-8 pt-0 sm:px-6 lg:px-8"
    >
      <PixelField active={idle} />

      <header className="sticky top-4 z-40 mx-auto mt-4 w-full max-w-3xl">
        <div className="flex h-14 items-center justify-between gap-3 rounded-full border border-zinc-800 bg-zinc-950/60 pl-5 pr-2 backdrop-blur-md">
          <div className="flex items-center gap-1.5 font-mono text-sm text-emerald-400">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="7" cy="6" r="2.5" />
              <circle cx="7" cy="18" r="2.5" />
              <path d="M7 8.5v7" />
              <path d="M7 13c0-2 2-3 4-3h3c1.7 0 2.5-1 2.5-2.5" />
              <circle cx="17" cy="6" r="2" fill="currentColor" />
            </svg>
            lysis
            <span className="text-zinc-600">/</span>
            <span className="text-zinc-500">v0.1</span>
          </div>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            <a href="#how-it-works" className={navLink}>
              How it works
            </a>
            <Link href="/guides/find-good-first-issues" className={navLink}>
              Guides
            </Link>
            <a
              href="https://github.com/OpenRootdev/Lysis"
              target="_blank"
              rel="noopener noreferrer"
              className={navLink}
            >
              Source <span aria-hidden="true">↗</span>
            </a>
          </nav>

          <div className="nav-actions flex items-center gap-1">
            {data && !loading && (
              <Link
                href={`/diagram/${data.repo}`}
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

            {data && !loading && Boolean(data.insights) && (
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

        <h1 className="sr-only">Find the issues a beginner can actually finish.</h1>
      </header>

      <RepoFinder
        onPick={(name) => void run(name)}
        onIdle={setIdle}
        onClear={() => {
          setData(null);
          setError(null);
          window.history.replaceState(null, "", "/");
        }}
      >
        {loading && (
          <p className="mt-8 text-center font-mono text-sm text-zinc-500">
            {slow
              ? "Waking the API, the first request can take up to a minute..."
              : "Fetching issues and ranking..."}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mx-auto mt-8 w-full max-w-3xl rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-300"
          >
            {error}
          </p>
        )}

        {data && !loading && (
          <section className="mt-8">
            {data.issues.length === 0 ? (
              <p className="text-center text-zinc-400">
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

                <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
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

        <footer className="mt-16 border-t border-dashed border-zinc-800 py-8">
          <div className="flex flex-col items-center justify-between gap-4 font-mono text-xs text-zinc-500 sm:flex-row">
            <span>
              <span className="text-emerald-400">lysis</span> · free and open source
            </span>
            {meta && (
              <span className="text-center">
                model {meta.trained_at.slice(0, 10)} · {meta.n_train.toLocaleString()} issues · AP{" "}
                {meta.cv.ap} · AUC {meta.cv.auc}
              </span>
            )}
            <div className="flex gap-5">
              <a
                href="https://github.com/OpenRootdev/Lysis"
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-zinc-200"
              >
                source
              </a>
              <a
                href={`${API}/docs`}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-zinc-200"
              >
                api docs
              </a>
              <Link href="/privacy" className="transition-colors hover:text-zinc-200">
                privacy
              </Link>
            </div>
          </div>
        </footer>
      </RepoFinder>
    </main>
  );
}