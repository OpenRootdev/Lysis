"use client";

import { logActivity } from "@/lib/activity";
import type { Issue } from "@/lib/api";
import { safeGithubUrl } from "@/lib/safeUrl";

function Thumb({ down = false }: { down?: boolean }) {
  return (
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
      style={down ? { transform: "scaleY(-1)" } : undefined}
    >
      <path d="M7 10v12" />
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </svg>
  );
}

export default function IssueCard({
  issue,
  index,
  max,
  repo,
  chosen,
  onVote,
}: {
  issue: Issue;
  index: number;
  max: number;
  repo: string;
  chosen?: "up" | "down";
  onVote: (issue: Issue, up: boolean) => void;
}) {
  return (
    <article
      className="fade-up flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/30 p-4 transition-colors duration-300 hover:border-zinc-700 sm:p-5"
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <div className="flex items-start gap-3">
        <span className="pt-0.5 font-mono text-xs text-zinc-600">
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <a
            href={safeGithubUrl(issue.url)}
            onClick={() =>
              void logActivity({
                kind: "open",
                repo,
                issue_number: issue.number,
              })
            }
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium leading-snug text-zinc-100 hover:text-emerald-400"
          >
            {issue.full_title}
          </a>
          <div className="mt-1 font-mono text-xs text-zinc-500">
            #{issue.number}
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${(issue.score / max) * 100}%` }}
          />
        </div>
        <span
          tabIndex={0}
          data-tip="How likely a first-time contributor is to get a PR merged for this issue. Higher is better within this repo — not a probability, and not comparable across repos."
          aria-label="What the score means: how likely a first-time contributor is to get a pull request merged for this issue. Higher is better within this repository. It is not a probability, and scores cannot be compared across repositories."
          className="w-12 cursor-help text-right font-mono text-xs text-emerald-400"
        >
          {issue.score.toFixed(3)}
        </span>
      </div>

      {issue.why && (
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          {issue.why}
        </p>
      )}

      <div className="mt-auto flex items-center gap-1 pt-4 text-xs text-zinc-500">
        <span className="mr-1">Good starter issue?</span>
        {(["up", "down"] as const).map((v) => (
          <button
            key={v}
            type="button"
            disabled={Boolean(chosen)}
            onClick={() => onVote(issue, v === "up")}
            aria-label={v === "up" ? "Helpful" : "Not helpful"}
            data-tip={v === "up" ? "Helpful" : "Not helpful"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
              chosen === v
                ? "text-emerald-400"
                : "text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-200 disabled:opacity-30 disabled:hover:bg-transparent"
            }`}
          >
            <Thumb down={v === "down"} />
          </button>
        ))}
        {chosen && <span className="ml-1 text-zinc-600">Thanks</span>}
      </div>
    </article>
  );
}