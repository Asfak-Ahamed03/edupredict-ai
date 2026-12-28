import type { AdminClass } from "../api";
import { cn } from "../lib/utils";

/**
 * A class's risk mix as a 100% stacked bar. Counts are printed beside it,
 * so the meaning never depends on colour alone.
 */
export function RiskMix({ c, showCounts = true }: { c: Pick<AdminClass, "high" | "medium" | "low" | "not_assessed" | "students">; showCounts?: boolean }) {
  const total = c.students || 1;
  const parts = [
    { n: c.high, cls: "bg-high", label: "need attention" },
    { n: c.medium, cls: "bg-medium-mark", label: "watch" },
    { n: c.low, cls: "bg-low-mark", label: "no flag" },
    { n: c.not_assessed, cls: "bg-[repeating-linear-gradient(135deg,#d6dad3_0_3px,#eceeea_3px_6px)]", label: "not enough data" },
  ];
  if (!c.students) return <span className="text-[13px] text-ink-3">No students yet</span>;
  return (
    <div className="min-w-0">
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full" role="img"
        aria-label={parts.filter((p) => p.n).map((p) => `${p.n} ${p.label}`).join(", ")}>
        {parts.filter((p) => p.n > 0).map((p) => (
          <span key={p.label} className={cn("h-full first:rounded-l-full last:rounded-r-full", p.cls)} style={{ width: `${(p.n / total) * 100}%` }} />
        ))}
      </div>
      {showCounts && (
        <p className="tabular mt-1.5 text-xs text-ink-3" aria-hidden>
          <span className={cn(c.high > 0 && "font-medium text-high")}>{c.high} attention</span>
          <span className="mx-1.5 text-line-strong">/</span>{c.medium} watch
          <span className="mx-1.5 text-line-strong">/</span>{c.low} no flag
        </p>
      )}
    </div>
  );
}

/** "3 of 4 supported" with a quiet state colour. */
export function Coverage({ supported, total }: { supported: number; total: number }) {
  if (total === 0) return <span className="text-[13px] text-ink-3">Nobody flagged</span>;
  const full = supported === total;
  return (
    <span className={cn("tabular inline-flex items-center gap-1.5 text-[13px]", full ? "text-success" : "text-ink")}>
      <span aria-hidden className={cn("size-1.5 rounded-full", full ? "bg-success" : "bg-high")} />
      {supported} of {total} supported
    </span>
  );
}
