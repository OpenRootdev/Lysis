"use client";

import { logActivity } from "@/lib/activity";
import type { RepoItem } from "@/lib/api";
import { safeGithubUrl } from "@/lib/safeUrl";

export function PixelMeter({ value, label }: { value: number; label: string }) {
  const on = Math.round(Math.min(1, Math.max(0, value)) * 10);
  return (
    <span role="img" aria-label={label} className="flex shrink-0 gap-[3px]">
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`h-2 w-2 rounded-[2px] transition-colors duration-300 ${
            i < on ? "bg-emerald-500" : "bg-zinc-800"
          }`}
          style={{ transitionDelay: `${i * 20}ms` }}
        />
      ))}
    </span>
  );
}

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
  const fit = Math.round((r.score / max) * 100);
  return (
    <article
      className={`group fade-up relative flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 transition-colors duration-200 hover:border-zinc-700 hover:bg-zinc-900/70 ${
        dim ? "opacity-40" : ""
      } ${className}`}
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-5 top-0 h-px origin-left scale-x-0 bg-emerald-500/70 transition-transform duration-500 ease-out group-focus-within:scale-x-100 group-hover:scale-x-100"
      />

      <div className="flex items-start justify-between gap-4">
        <a
          href={safeGithubUrl(r.url)}
          onClick={() => void logActivity({ kind: "open", repo: r.repo })}
          target="_blank"
          rel="noopener noreferrer"
          className="min-w-0 break-words font-medium leading-snug text-zinc-100 transition-colors hover:text-emerald-400"
        >
          {r.repo}
        </a>
        <PixelMeter value={r.score / max} label={`Fit ${fit} percent of the best match`} />
      </div>

      {!r.validated && (
        <span
          data-tip="The model was trained on Python and JavaScript. Scores for this language are untested."
          className="mt-2 self-start rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] text-zinc-500"
        >
          unvalidated
        </span>
      )}

      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-zinc-400">
        {r.description || "No description."}
      </p>

      <dl className="mt-4 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-zinc-500">
        <div>
          <dt className="sr-only">Stars</dt>
          <dd>★ {r.stars.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="sr-only">Merged in the last 90 days</dt>
          <dd>{r.prs_90d} merged / 90d</dd>
        </div>
        {r.good_first_issues > 0 && (
          <div>
            <dt className="sr-only">Good first issues</dt>
            <dd>{r.good_first_issues} good first</dd>
          </div>
        )}
      </dl>

      <div className="mt-auto pt-5">
        <button
          type="button"
          onClick={() => onFind(r.repo)}
          className="group/btn inline-flex items-center gap-1.5 text-sm text-zinc-300 transition-colors hover:text-emerald-400"
        >
          Find issues
          <span aria-hidden="true" className="transition-transform duration-200 group-hover/btn:translate-x-0.5">
            →
          </span>
        </button>
      </div>
    </article>
  );
}