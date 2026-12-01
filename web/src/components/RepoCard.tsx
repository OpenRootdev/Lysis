"use client";

import { logActivity } from "@/lib/activity";
import type { RepoItem } from "@/lib/api";
import { safeGithubUrl } from "@/lib/safeUrl";

export default function RepoCard({
  r,
  max,
  index,
  dim = false,
  className = "",
  onFind,
}: {
  r: RepoItem;
  max: number;
  index: number;
  dim?: boolean;
  className?: string;
  onFind: (repo: string) => void;
}) {
  return (
    <article
      className={`fade-up flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/30 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-zinc-700 motion-reduce:transition-none ${
        dim ? "opacity-40" : ""
      } ${className}`}
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <a
        href={safeGithubUrl(r.url)}
        onClick={() => void logActivity({ kind: "open", repo: r.repo })}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-zinc-100 hover:text-emerald-400"
      >
        {r.repo}
      </a>

      {!r.validated && (
        <span
          data-tip="The model was trained on Python and JavaScript. Scores for this language are untested."
          className="mt-1 self-start rounded border border-zinc-700 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500"
        >
          unvalidated
        </span>
      )}

      <p className="mt-1 line-clamp-2 text-xs text-zinc-400 sm:text-sm">
        {r.description || "No description."}
      </p>

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-zinc-500">
        <span>★ {r.stars.toLocaleString()}</span>
        <span>{r.prs_90d} PRs merged / 90d</span>
        <span>{r.open_issues} open issues</span>
        {r.good_first_issues > 0 && <span>{r.good_first_issues} labeled good first issue</span>}
      </div>

      <div className="mt-auto flex items-center gap-3 pt-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${(r.score / max) * 100}%` }}
          />
        </div>
        <button
          type="button"
          onClick={() => onFind(r.repo)}
          className="shrink-0 rounded border border-zinc-700 px-3 py-1 text-xs text-zinc-200 transition-colors hover:border-emerald-500 hover:text-emerald-400"
        >
          Find issues →
        </button>
      </div>
    </article>
  );
}