"use client";

import { useState } from "react";
import type { Diagram, DiagramNode } from "@/lib/api";
import { safeGithubUrl } from "@/lib/safeUrl";

const W = 176;
const H = 56;
const GX = 32;
const GY = 88;
const PX = 24;
const PY = 44;

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}...` : s);

type Pos = { x: number; y: number };

function edgePath(a: Pos, b: Pos) {
  const x1 = a.x + W / 2;
  const x2 = b.x + W / 2;
  if (a.y === b.y) {
    return `M${x1},${a.y} C${x1},${a.y - 44} ${x2},${a.y - 44} ${x2},${a.y}`;
  }
  const down = b.y > a.y;
  const y1 = down ? a.y + H : a.y;
  const y2 = down ? b.y : b.y + H;
  const my = (y1 + y2) / 2;
  return `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`;
}

function labelPos(a: Pos, b: Pos) {
  const x = (a.x + b.x) / 2 + W / 2;
  if (a.y === b.y) return { x, y: a.y - 30 };
  const down = b.y > a.y;
  const y1 = down ? a.y + H : a.y;
  const y2 = down ? b.y : b.y + H;
  return { x, y: (y1 + y2) / 2 };
}

function shortName(n: DiagramNode) {
  if (!n.path) return n.note;
  const last = n.path.split("/").pop() ?? n.path;
  return n.url?.includes("/tree/") ? `${last}/` : last;
}

export default function ArchDiagram({ diagram }: { diagram: Diagram }) {
  const [active, setActive] = useState<string | null>(null);

  const byRow = new Map<number, DiagramNode[]>();
  for (const n of diagram.nodes) {
    byRow.set(n.row, [...(byRow.get(n.row) ?? []), n]);
  }
  const rows = Math.max(...byRow.keys()) + 1;
  const widest = Math.max(...[...byRow.values()].map((r) => r.length));
  const width = widest * W + (widest - 1) * GX + PX * 2;
  const height = rows * H + (rows - 1) * GY + PY * 2;

  const pos = new Map<string, Pos>();
  for (const [r, list] of byRow) {
    const rowW = list.length * W + (list.length - 1) * GX;
    list.forEach((n, i) =>
      pos.set(n.id, { x: (width - rowW) / 2 + i * (W + GX), y: PY + r * (H + GY) }),
    );
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full min-w-[640px]"
      role="img"
      aria-label={`Architecture diagram of ${diagram.repo}`}
    >
      <defs>
        <marker id="lys-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" className="fill-zinc-600" />
        </marker>
        <marker id="lys-arrow-on" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" className="fill-emerald-400" />
        </marker>
      </defs>

      {diagram.edges.map((e) => {
        const a = pos.get(e.from);
        const b = pos.get(e.to);
        if (!a || !b) return null;
        const on = active === e.from || active === e.to;
        const dim = active !== null && !on;
        return (
          <path
            key={`${e.from}-${e.to}`}
            d={edgePath(a, b)}
            fill="none"
            strokeWidth={on ? 1.75 : 1.25}
            className={on ? "stroke-emerald-400" : dim ? "stroke-zinc-800" : "stroke-zinc-600"}
            markerEnd={on ? "url(#lys-arrow-on)" : "url(#lys-arrow)"}
          />
        );
      })}

      {diagram.nodes.map((n) => {
        const p = pos.get(n.id);
        if (!p) return null;
        const on = active === n.id;
        const tip = [n.note, n.path].filter(Boolean).join("\n");
        const body = (
          <>
            <title>{tip}</title>
            <rect
              width={W}
              height={H}
              rx={8}
              className={`fill-zinc-900 ${on ? "stroke-emerald-500" : "stroke-zinc-700"}`}
            />
            <text x={12} y={24} className="fill-zinc-100" fontSize={13} fontWeight={500}>
              {cut(n.label, 22)}
            </text>
            <text x={12} y={42} className="fill-zinc-500 font-mono" fontSize={10}>
              {cut(shortName(n), 26)}
            </text>
          </>
        );
        const handlers = {
          onMouseEnter: () => setActive(n.id),
          onMouseLeave: () => setActive(null),
          onFocus: () => setActive(n.id),
          onBlur: () => setActive(null),
        };
        return (
          <g key={n.id} transform={`translate(${p.x},${p.y})`}>
            {n.url ? (
              <a
                href={safeGithubUrl(n.url)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${n.label}: open ${n.path} on GitHub`}
                className="cursor-pointer outline-none"
                {...handlers}
              >
                {body}
              </a>
            ) : (
              <g {...handlers}>{body}</g>
            )}
          </g>
        );
      })}

      {diagram.edges.map((e) => {
        const a = pos.get(e.from);
        const b = pos.get(e.to);
        if (!a || !b || !e.label || !(active === e.from || active === e.to)) return null;
        const l = labelPos(a, b);
        return (
          <text
            key={`l-${e.from}-${e.to}`}
            x={l.x}
            y={l.y}
            textAnchor="middle"
            fontSize={11}
            className="fill-emerald-300 stroke-zinc-950"
            strokeWidth={4}
            style={{ paintOrder: "stroke" }}
          >
            {e.label}
          </text>
        );
      })}
    </svg>
  );
}