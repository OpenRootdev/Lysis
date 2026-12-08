"use client";

import { logActivity } from "@/lib/activity";
import type { Issue } from "@/lib/api";
import { PixelMeter } from "@/components/RepoCard";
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
  const href = safeGithubUrl(issue.url);
  const track = () => void logActivity({ kind: "open", repo, issue_number: issue.number });

  return (
    <article
      className="group fade-up relative flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 transition-colors duration-200 hover:border-zinc-700 hover:bg-zinc-900/70"
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-5 top-0 h-px origin-left scale-x-0 bg-emerald-500/70 transition-transform duration-500 ease-out group-focus-within:scale-x-100 group-hover:scale-x-100"
      />

      <header className="flex items-center justify-between gap-3 font-mono text-xs text-zinc-500">
        <span className="flex items-center gap-2">
          <span className="text-zinc-300">{String(index + 1).padStart(2, "0")}</span>
          <span aria-hidden="true" className="h-3 w-px bg-zinc-700" />
          <span>#{issue.number}</span>
        </span>
        <span className="flex items-center gap-2.5">
          <PixelMeter
            value={issue.score / max}
            label={`Fit ${Math.round((issue.score / max) * 100)} percent of the best match`}
          />
          <span className="text-zinc-300">{issue.score.toFixed(3)}</span>
        </span>
      </header>

      <a
        href={href}
        onClick={track}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 line-clamp-3 text-[15px] font-medium leading-snug text-zinc-100 transition-colors hover:text-emerald-400"
      >
        {issue.full_title}
      </a>

      {issue.why && (
        <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-zinc-400">{issue.why}</p>
      )}

      <footer className="mt-auto flex items-center justify-between gap-3 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
        <a
          href={href}
          onClick={track}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={-1}
          aria-hidden="true"
          className="transition-colors hover:text-emerald-400"
        >
          Open on GitHub ↗
        </a>
        <div className="flex items-center gap-1">
          <span>{chosen ? "Thanks for the feedback" : "Good starter issue?"}</span>
          {(["up", "down"] as const).map((v) => (
            <button
              key={v}
              type="button"
              disabled={Boolean(chosen)}
              onClick={() => onVote(issue, v === "up")}
              aria-label={v === "up" ? "Helpful" : "Not helpful"}
              data-tip={v === "up" ? "Helpful" : "Not helpful"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                chosen === v
                  ? "text-emerald-400"
                  : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30 disabled:hover:bg-transparent"
              }`}
            >
              <Thumb down={v === "down"} />
            </button>
          ))}
        </div>
      </footer>
    </article>
  );
}