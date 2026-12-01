"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import RepoCard from "@/components/RepoCard";
import {
  getRepos,
  getReposMeta,
  parseRepo,
  type RepoItem,
  type ReposMeta,
} from "@/lib/api";

const LEVELS = [
  { id: "beginner", label: "Beginner", color: "bg-emerald-500" },
  { id: "intermediate", label: "Intermediate", color: "bg-amber-400" },
  { id: "advanced", label: "Advanced", color: "bg-rose-500" },
] as const;

type Level = (typeof LEVELS)[number]["id"];

const NAMES: Record<string, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  python: "Python",
};

const label = (l: string) => NAMES[l] ?? l.charAt(0).toUpperCase() + l.slice(1);

const REPO_RE = /^[\w.-]+\/[\w.-]+$/;
const AROUND = 8;

// Cells around the search box on wide screens: 3 above, 1 left, 1 right, 3 below.
const SPOTS = [
  "xl:col-start-1 xl:row-start-1",
  "xl:col-start-2 xl:row-start-1",
  "xl:col-start-3 xl:row-start-1",
  "xl:col-start-1 xl:row-start-2",
  "xl:col-start-3 xl:row-start-2",
  "xl:col-start-1 xl:row-start-3",
  "xl:col-start-2 xl:row-start-3",
  "xl:col-start-3 xl:row-start-3",
];

type Result = { key: string; repos: RepoItem[] };

export default function RepoFinder({
  onPick,
  onClear,
  children,
}: {
  onPick: (repo: string) => void;
  onClear: () => void;
  children?: ReactNode;
}) {
  const [meta, setMeta] = useState<ReposMeta | null>(null);
  const [metaFailed, setMetaFailed] = useState(false);
  const [language, setLanguage] = useState("");
  const [level, setLevel] = useState<Level>("beginner");
  const [q, setQ] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [ranked, setRanked] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    getReposMeta()
      .then((m) => {
        setMeta(m);
        const p = new URLSearchParams(window.location.search);
        const l = p.get("language");
        const lv = p.get("level");
        if (l && m.languages.includes(l)) setLanguage(l);
        if (lv && LEVELS.some((x) => x.id === lv)) setLevel(lv as Level);
      })
      .catch(() => setMetaFailed(true));
  }, []);

  const key = meta && language ? `${language}|${level}` : "";

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    getRepos(language, level, 50)
      .then((r) => {
        if (cancelled) return;
        setResult({ key, repos: r.repos });
        setFailedKey(null);
      })
      .catch(() => {
        if (!cancelled) setFailedKey(key);
      });
    return () => {
      cancelled = true;
    };
  }, [key, language, level]);

  const idx = LEVELS.findIndex((l) => l.id === level);
  const cur = LEVELS[idx];
  const parsed = parseRepo(q);
  const direct = REPO_RE.test(parsed) ? parsed : null;
  const loading = Boolean(key) && result?.key !== key && failedKey !== key;
  const failed = metaFailed || (Boolean(key) && failedKey === key);

  const browsing = !q.trim();
  const searching = ranked !== null;
  const go = Boolean(direct) && direct !== ranked;

  const rows = result ? result.repos.slice(0, 20) : [];
  const showCards = browsing && Boolean(language) && rows.length > 0;
  const intro = browsing && !language && !searching;
  const around = showCards ? rows.slice(0, AROUND) : [];
  const more = showCards && expanded ? rows.slice(AROUND) : [];
  const max = Math.max(...rows.map((r) => r.score), 0.0001);

  function change(v: string) {
    setQ(v);
    if (!v.trim()) {
      setRanked(null);
      onClear();
    }
  }

  function pick(name: string) {
    setQ(name);
    setRanked(name);
    window.scrollTo({ top: 0, behavior: "smooth" });
    onPick(name);
  }

  function toggleLanguage(l: string) {
    if (language === l) {
      setLanguage("");
      setResult(null);
      setExpanded(false);
    } else {
      setLanguage(l);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (direct) pick(direct);
  }

  return (
    <section className="flex flex-1 flex-col">
      <div
        className={`grid w-full content-center gap-4 transition-[min-height] duration-500 ease-out motion-reduce:transition-none sm:grid-cols-2 lg:grid-cols-3 ${
          searching ? "min-h-0" : "min-h-[calc(100dvh-6rem)]"
        }`}
      >
        <div
          className={`col-span-full mx-auto w-full transition-all duration-500 motion-reduce:transition-none ${
            searching
              ? "max-w-2xl xl:row-start-2"
              : language
                ? "max-w-xl xl:col-span-1 xl:col-start-2 xl:row-start-2 xl:max-w-none xl:self-center"
                : "max-w-xl xl:row-start-2"
          }`}
        >
          <div
            aria-hidden="true"
            className={`overflow-hidden text-center transition-all duration-500 motion-reduce:transition-none ${
              intro ? "mb-8 max-h-48 opacity-100" : "mb-0 max-h-0 opacity-0"
            }`}
          >
            <p className="text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl">
              Find the issues a beginner can actually finish.
            </p>
            <p className="mx-auto mt-3 max-w-md text-sm text-zinc-400">
              Search any GitHub repository, or pick a language to browse.
            </p>
          </div>
          <form
            onSubmit={onSubmit}
            className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 py-2 pl-4 pr-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition-[border-color,box-shadow] duration-300 focus-within:border-emerald-500/60 focus-within:shadow-[0_0_0_4px_rgba(16,185,129,0.10)]"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
              className="shrink-0 text-emerald-400"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>

            <input
              value={q}
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && change("")}
              spellCheck={false}
              autoCapitalize="off"
              enterKeyHint="go"
              placeholder="owner/repo"
              aria-label="Repository, owner/repo"
              className="min-w-0 flex-1 bg-transparent py-3 font-mono text-base text-zinc-100 outline-none placeholder:text-zinc-600"
            />

            <button
              type={go ? "submit" : "button"}
              onClick={go ? undefined : () => change("")}
              aria-label={go ? "Find issues" : "Clear"}
              tabIndex={q ? 0 : -1}
              className={`relative h-9 w-9 shrink-0 rounded-lg transition-all duration-200 ${
                q ? "opacity-100" : "pointer-events-none opacity-0"
              } ${
                go
                  ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
                className={`absolute inset-0 m-auto h-4 w-4 transition-all duration-200 ${
                  go ? "scale-75 opacity-0" : "opacity-100"
                }`}
              >
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={`absolute inset-0 m-auto h-4 w-4 transition-all duration-200 ${
                  go ? "opacity-100" : "scale-75 opacity-0"
                }`}
              >
                <path d="M4 10h12M11 5l5 5-5 5" />
              </svg>
            </button>
          </form>

          {!browsing && !direct && (
            <p className="fade-up mt-3 text-center font-mono text-xs text-zinc-600">
              Enter a repository as owner/repo, for example psf/requests.
            </p>
          )}

          <div
            inert={!browsing}
            className={`grid transition-all duration-300 motion-reduce:transition-none ${
              browsing
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="flex flex-col items-center gap-4 pt-5">
                <div
                  role="group"
                  aria-label="Language"
                  className="flex flex-wrap justify-center gap-2"
                >
                  {!language && (
                    <p className="text-xs text-zinc-500">
                      Try{" "}
                      {["psf/requests", "vercel/next.js"].map((n, i) => (
                        <span key={n}>
                          {i ? " or " : ""}
                          <button
                            type="button"
                            onClick={() => pick(n)}
                            className="font-mono text-zinc-400 underline-offset-4 hover:text-emerald-400 hover:underline"
                          >
                            {n}
                          </button>
                        </span>
                      ))}
                    </p>
                  )}

                  
                  {(meta?.languages ?? []).map((l) => (
                    <button
                      key={l}
                      type="button"
                      aria-pressed={language === l}
                      onClick={() => toggleLanguage(l)}
                      className={`rounded-full border px-3 py-1 text-sm transition-colors duration-200 ${
                        language === l
                          ? "border-emerald-500/70 bg-emerald-500/10 text-emerald-300"
                          : "border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                      }`}
                    >
                      {label(l)}
                    </button>
                  ))}
                </div>

                <div
                  inert={!language}
                  className={`grid w-full transition-all duration-300 motion-reduce:transition-none ${
                    language
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="flex flex-col items-center gap-3">
                      <div
                        role="radiogroup"
                        aria-label="Experience level"
                        data-tip="Level reflects repository size and complexity, not your skill"
                        className="flex items-center gap-3"
                      >
                        <div className="flex gap-1">
                          {LEVELS.map((l, i) => (
                            <button
                              key={l.id}
                              type="button"
                              role="radio"
                              aria-checked={level === l.id}
                              aria-label={l.label}
                              onClick={() => setLevel(l.id)}
                              className={`h-4 w-9 rounded-sm transition-colors duration-300 first:rounded-l-full last:rounded-r-full ${
                                i <= idx
                                  ? l.color
                                  : "bg-zinc-800 hover:bg-zinc-700"
                              }`}
                            />
                          ))}
                        </div>
                        <span className="w-24 font-mono text-xs text-zinc-400">
                          {cur.label}
                        </span>
                      </div>

                      {showCards && rows.length > AROUND && (
                        <button
                          type="button"
                          onClick={() => setExpanded((v) => !v)}
                          className="text-xs text-zinc-500 transition-colors hover:text-emerald-400"
                        >
                          {expanded
                            ? "Show fewer"
                            : `Show ${rows.length - AROUND} more`}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {around.map((r, i) => (
          <RepoCard
            key={`${result?.key}-${r.repo}`}
            r={r}
            max={max}
            index={i}
            dim={loading}
            className={SPOTS[i]}
            onFind={pick}
          />
        ))}
      </div>

      {more.length > 0 && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {more.map((r, i) => (
            <RepoCard
              key={r.repo}
              r={r}
              max={max}
              index={i}
              dim={loading}
              onFind={pick}
            />
          ))}
        </div>
      )}

      {browsing && failed && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-300"
        >
          The repository finder is unavailable right now. You can still enter
          owner/repo above to rank any repository.
        </p>
      )}

      {browsing && Boolean(language) && result && rows.length === 0 && (
        <p className="mt-4 text-center text-sm text-zinc-500">
          No repositories match.
        </p>
      )}

      {children}
    </section>
  );
}
