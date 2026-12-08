"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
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
const AROUND = 9;
const EXAMPLES = ["psf/requests", "vercel/next.js"];

type Result = { key: string; repos: RepoItem[] };

export default function RepoFinder({
  onPick,
  onClear,
  onIdle,
  children,
}: {
  onPick: (repo: string) => void;
  onClear: () => void;
  onIdle?: (idle: boolean) => void;
  children?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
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
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (
        e.key === "/" &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? "") &&
        !t?.isContentEditable
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
  const intro = browsing && !language && !searching;
  const go = Boolean(direct) && direct !== ranked;

  useEffect(() => {
    onIdle?.(intro);
  }, [intro, onIdle]);

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get("repo");
    if (!r || !REPO_RE.test(r)) return;
    const t = window.setTimeout(() => pick(r), 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = result ? result.repos.slice(0, 24) : [];
  const showCards = browsing && Boolean(language) && rows.length > 0;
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
        className={`grid w-full content-center gap-5 pb-8 pt-8 transition-[min-height] duration-500 ease-out motion-reduce:transition-none sm:grid-cols-2 lg:grid-cols-3 ${
          searching ? "min-h-0" : "min-h-[calc(100dvh-7rem)]"
        }`}
      >
        <div className="col-span-full mx-auto w-full max-w-3xl">
          <div
            aria-hidden="true"
            className={`overflow-hidden text-center transition-all duration-500 motion-reduce:transition-none ${
              intro ? "mb-9 max-h-96 opacity-100" : "mb-0 max-h-0 opacity-0"
            }`}
          >
            <p className="mb-5 font-mono text-xs uppercase tracking-[0.18em] text-zinc-500">
              <span className="mr-2 inline-block h-1.5 w-1.5 bg-emerald-400" />
              01 / Issue ranker
            </p>
            <p className="text-balance text-3xl font-semibold leading-[1.08] tracking-[-0.035em] text-zinc-50 sm:text-5xl">
              Find the issues a beginner <span className="text-zinc-500">can actually finish.</span>
            </p>
            <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-zinc-400 sm:text-base">
              Lysis ranks a repository&apos;s open issues by how likely a first-time contributor is
              to get a PR merged.
            </p>
          </div>

          <form
            onSubmit={onSubmit}
            className="flex h-14 items-center gap-3 rounded-full border border-zinc-800 bg-zinc-900/40 pl-5 pr-2.5 transition-colors duration-200 focus-within:border-zinc-500 hover:border-zinc-700"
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
              className="shrink-0 text-zinc-500"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>

            <input
              ref={inputRef}
              value={q}
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && change("")}
              spellCheck={false}
              autoCapitalize="off"
              enterKeyHint="go"
              placeholder="owner/repo"
              aria-label="Repository, owner/repo"
              className="min-w-0 flex-1 bg-transparent font-mono text-sm text-zinc-100 outline-none placeholder:text-zinc-600"
            />

            <div className="flex h-9 w-9 shrink-0 items-center justify-center">
              {q ? (
                <button
                  type={go ? "submit" : "button"}
                  onClick={go ? undefined : () => change("")}
                  aria-label={go ? "Find issues" : "Clear"}
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    go
                      ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                      : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="h-4 w-4"
                  >
                    {go ? <path d="M4 10h12M11 5l5 5-5 5" /> : <path d="M5 5l10 10M15 5L5 15" />}
                  </svg>
                </button>
              ) : (
                <kbd className="hidden h-6 w-6 items-center justify-center rounded border border-zinc-700 font-mono text-[11px] text-zinc-500 sm:flex">
                  /
                </kbd>
              )}
            </div>
          </form>

          {!browsing && !direct && (
            <p className="fade-up mt-3 text-center font-mono text-xs text-zinc-600">
              Enter a repository as owner/repo, for example psf/requests.
            </p>
          )}

          <div
            inert={!browsing}
            className={`grid transition-all duration-300 motion-reduce:transition-none ${
              browsing ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="flex flex-col items-center gap-4 pt-5">
                {!language && (
                  <p className="text-xs text-zinc-500">
                    Try{" "}
                    {EXAMPLES.map((n, i) => (
                      <span key={n}>
                        {i ? " or " : ""}
                        <button
                          type="button"
                          onClick={() => pick(n)}
                          className="font-mono text-zinc-400 underline-offset-4 transition-colors hover:text-emerald-400 hover:underline"
                        >
                          {n}
                        </button>
                      </span>
                    ))}
                  </p>
                )}

                <div role="group" aria-label="Language" className="flex flex-wrap justify-center gap-2">
                  {(meta?.languages ?? []).map((l) => (
                    <button
                      key={l}
                      type="button"
                      aria-pressed={language === l}
                      onClick={() => toggleLanguage(l)}
                      className={`h-8 rounded-full border px-3.5 text-sm transition-colors duration-200 ${
                        language === l
                          ? "border-zinc-500 bg-zinc-800/80 text-zinc-50"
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
                    language ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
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
                              className={`h-1.5 w-8 rounded-full transition-colors duration-300 ${
                                i <= idx ? l.color : "bg-zinc-800 hover:bg-zinc-700"
                              }`}
                            />
                          ))}
                        </div>
                        <span className="w-24 font-mono text-xs text-zinc-400">{cur.label}</span>
                      </div>

                      {showCards && rows.length > AROUND && (
                        <button
                          type="button"
                          onClick={() => setExpanded((v) => !v)}
                          className="text-xs text-zinc-500 transition-colors hover:text-emerald-400"
                        >
                          {expanded ? "Show fewer" : `Show ${rows.length - AROUND} more`}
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
            onFind={pick}
          />
        ))}
      </div>

      {more.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {more.map((r, i) => (
            <RepoCard key={r.repo} r={r} max={max} index={i} dim={loading} onFind={pick} />
          ))}
        </div>
      )}

      {browsing && failed && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-300"
        >
          The repository finder is unavailable right now. You can still enter owner/repo above to
          rank any repository.
        </p>
      )}

      {browsing && Boolean(language) && result && rows.length === 0 && (
        <p className="mt-4 text-center text-sm text-zinc-500">No repositories match.</p>
      )}

      {children}
    </section>
  );
}