export const API = (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

export type Driver = { feature: string; effect: number };
export type Insights = {
  n_open: number;
  n_scored: number;
  n_gfi: number;
  median_score: number;
  context: {
    repo_age_days: number | null;
    merged_90d: number | null;
    days_since_merge: number | null;
  };
};

export type Issue = {
  score: number;
  number: number;
  title: string;
  url: string;
  full_title: string;
  why?: string | null;
  drivers?: Driver[];
};

export type RankResponse = { repo: string; model_date: string; issues: Issue[]; insights?: Insights };

export type ModelMeta = {
  trained_at: string;
  n_train: number;
  cv: { ap: number; auc: number };
  importance?: Record<string, number>;
};

export type Vote = {
  repo: string;
  issue_number: number;
  score: number;
  helpful: boolean;
  model_date: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, init);
  } catch {
    throw new Error("Cannot reach the API. It may be waking up, try again in a minute.");
  }
  if (!res.ok) {
    if (res.status === 422) throw new Error("Enter a repository as owner/name.");
    if (res.status === 404) throw new Error("Repository not found.");
    if (res.status === 429) throw new Error("Rate limit reached (30/hour). Try again later.");
    let detail = "";
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      detail = "";
    }
    throw new Error(detail || `API error ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const getModel = () => request<ModelMeta>("/model");

export const rank = (repo: string, top: number) =>
  request<RankResponse>(`/rank?repo=${encodeURIComponent(repo)}&top=${top}&explain=true&insights=true`);

export const sendVote = (vote: Vote) =>
  request<{ saved: boolean }>("/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(vote),
  });

export type RepoItem = {
  repo: string;
  url: string;
  description: string;
  language: string;
  stars: number;
  size_kb: number;
  open_issues: number;
  good_first_issues: number;
  prs_90d: number;
  score: number;
  level: "beginner" | "intermediate" | "advanced";
  active: boolean;
  validated: boolean;
};

export type ReposResponse = { model_date: string; total: number; repos: RepoItem[] };

export type ReposMeta = {
  built_at: string;
  model_date: string;
  n_repos: number;
  languages: string[];
};

export const getReposMeta = () => request<ReposMeta>("/repos/meta");

export const getRepos = (language: string, level: string, top = 12) =>
  request<ReposResponse>(
    `/repos?language=${encodeURIComponent(language)}&level=${level}&top=${top}`,
  );

export function parseRepo(input: string): string {
  return input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .split("/")
    .slice(0, 2)
    .join("/");
}

export type DiagramNode = {
  id: string;
  label: string;
  note: string;
  row: number;
  path: string | null;
  url: string | null;
};
export type DiagramEdge = { from: string; to: string; label: string };
export type Diagram = {
  repo: string;
  branch: string;
  summary: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  truncated: boolean;
  generated_at: string;
};

export async function getDiagram(
  repo: string,
  onStage: (msg: string) => void,
  signal?: AbortSignal,
): Promise<Diagram> {
  const key = `lysis:diagram:${repo.toLowerCase()}`;
  try {
    const hit = sessionStorage.getItem(key);
    if (hit) return JSON.parse(hit) as Diagram;
  } catch {
    /* storage unavailable */
  }

  const res = await fetch(`${API}/diagram?repo=${encodeURIComponent(repo)}`, { signal });
  if (!res.ok || !res.body) {
    throw new Error(
      res.status === 429
        ? "Too many diagram requests. Try again later."
        : "Cannot reach the API. It may be waking up, try again in a minute.",
    );
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i = buf.indexOf("\n");
    while (i >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      i = buf.indexOf("\n");
      if (!line) continue;
      const ev = JSON.parse(line) as { stage: string; msg?: string; diagram?: Diagram };
      if (ev.stage === "error") throw new Error(ev.msg ?? "Something went wrong.");
      if (ev.stage === "done" && ev.diagram) {
        try {
          sessionStorage.setItem(key, JSON.stringify(ev.diagram));
        } catch {
          /* ignore */
        }
        return ev.diagram;
      }
      if (ev.msg) onStage(ev.msg);
    }
  }
  throw new Error("The diagram stream ended early. Try again.");
}