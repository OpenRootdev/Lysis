import Link from "next/link";
import FaqItem from "@/components/FaqItem";

const faqs: [string, string][] = [
  [
    "Why not just filter by the good first issue label?",
    "Labels go stale or are missing. Lysis also looks at signals such as description clarity, repo age and how recently maintainers merged pull requests.",
  ],
  [
    "Which languages does it cover?",
    "The model was trained on Python and JavaScript repositories. Other languages can still be ranked, but expect rougher results.",
  ],
  [
    "Does AI decide the ranking?",
    "No. A gradient boosted model produces the score. Groq-generated text only explains a result and never changes the ranking.",
  ],
  [
    "How accurate is it?",
    "Accuracy is measured across all training data, not per repository. After a search, open the info icon to see how that result was scored.",
  ],
];

export default function AboutSection() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-24 border-t border-dashed border-zinc-800 pb-4 pt-20"
    >
      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-500">
            02 / How it works
          </p>
          <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-[-0.03em] text-zinc-50 sm:text-4xl">
            How Lysis works{" "}
            <span className="text-zinc-500">and what the score means.</span>
          </h2>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-zinc-400">
            Lysis looks at a GitHub repository&apos;s open issues that nobody is
            assigned to, turns each one into signals such as labels, description
            length, language, repo age and recent merge activity, and scores how
            likely a first-time contributor is to get a pull request merged. The
            model learned from historical contributor outcomes, not from labels
            alone.
          </p>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-zinc-400">
            A higher score ranks an issue above the others in the same
            repository. It is not a promise that an issue is easy or that a pull
            request will be merged. Read the issue and the contributing guide
            before you start.
          </p>
          <Link
            href="/guides/find-good-first-issues"
            className="mt-6 inline-block border-b border-dashed border-zinc-500 pb-0.5 text-sm text-zinc-200 transition-colors hover:border-emerald-400 hover:text-emerald-400"
          >
            How to find good first issues on GitHub ↗
          </Link>
        </div>

        <div>
          <h3 className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-500">
            03 / Questions{" "}
          </h3>
          <div className="mt-4 border-t border-dashed border-zinc-800">
            {faqs.map(([q, a]) => (
              <FaqItem key={q} q={q} a={a} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
