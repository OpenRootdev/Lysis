"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import ArchDiagram from "@/components/ArchDiagram";
import { getDiagram, type Diagram } from "@/lib/api";

function DiagramContent(){
  const params = useParams<{ owner: string; repo: string }>();
  const repo = `${params.owner}/${params.repo}`;
  const valid = /^[\w.-]+\/[\w.-]+$/.test(repo);
  const [diagram, setDiagram] = useState<Diagram | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState("Starting");

  useEffect(() => {
    if (!valid) return;
    const ctl = new AbortController();
    getDiagram(repo, setStage, ctl.signal)
      .then(setDiagram)
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Something went wrong.");
      });
    return () => ctl.abort();
  }, [repo, valid]);

  const problem = valid ? error : "That repository name is not valid.";

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-5">
      <Link
        href={`/?repo=${repo}`}
        className="inline-flex items-center gap-2 rounded-full border border-zinc-800 px-3.5 py-1.5 text-sm text-zinc-300 transition-colors hover:border-zinc-600 hover:text-zinc-50"
      >
        <span aria-hidden="true">←</span> Back to {repo}
      </Link>

      <p className="mt-10 font-mono text-xs uppercase tracking-[0.18em] text-zinc-500">Architecture</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-zinc-50 sm:text-4xl">
        Architecture of{" "}
        <a
          href={`https://github.com/${repo}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-400 transition-colors hover:text-emerald-300"
        >
          {repo}
        </a>
      </h1>

      {!diagram && !problem && (
        <div role="status" className="mt-10 flex items-center gap-3 font-mono text-sm text-zinc-400">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
          {stage}...
        </div>
      )}

      {problem && (
        <p
          role="alert"
          className="mt-8 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-300"
        >
          {problem}
        </p>
      )}

      {diagram && (
        <>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400">{diagram.summary}</p>
          <div className="mt-6 overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900 p-4">
            <ArchDiagram diagram={diagram} />
          </div>
          <p className="mt-3 max-w-2xl text-xs leading-relaxed text-zinc-500">
            AI-generated overview from the file tree and key files. Each linked box opens a real file or
            folder on GitHub. The relationships between boxes are Groq&apos;s interpretation, so confirm
            them in the code.
            {diagram.truncated ? " This repository is very large, so the file list was cut short." : ""}
          </p>
        </>
      )}
    </main>
  );
}

export default function DiagramPage() {
  return (
    <Suspense
      fallback={
        <main
          className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-5"
          aria-busy="true"
        >
          <p className="text-sm text-zinc-400">
            Loading architecture...
          </p>
        </main>
      }
    >
      <DiagramContent />
    </Suspense>
  );
}