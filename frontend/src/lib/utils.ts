import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";
import type { RiskLevel } from "../api";

export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** Never show 0% or 100%: a model can't be certain about a person. */
export const formatProb = (p: number) => (p > 0.99 ? ">99%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

export const pct = (v: number | null | undefined, digits = 0) => (v == null ? "—" : `${v.toFixed(digits)}%`);

export const formatDate = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  iso ? new Date(iso).toLocaleDateString(undefined, opts) : "—";

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/** Why a student is flagged, phrased as the situation rather than the feature name. */
export const DRIVER: Record<string, string> = {
  "Attendance": "Low attendance",
  "Assessment average": "Low marks",
  "Assignment submission rate": "Missed assignments",
  "Previous semester GPA": "Low prior GPA",
  "Consecutive absences": "Absence streak",
  "Recent performance trend": "Declining scores",
};

export const RISK_COPY: Record<RiskLevel, { label: string; group: string; help: string }> = {
  high: { label: "Needs attention", group: "Needs attention", help: "Above the needs-attention bar set when the model was trained" },
  medium: { label: "Watch", group: "Watch", help: "Above the review bar, below needs-attention" },
  low: { label: "No flag", group: "No current flag", help: "Below the review bar" },
};

/** Group help text using the model's actual cut-offs, e.g. "Estimated risk 26% to 47%". */
export function riskRange(level: RiskLevel, t: { high: number; review: number }) {
  const p = (x: number) => `${Math.round(x * 100)}%`;
  return level === "high" ? `Estimated risk of ${p(t.high)} or more`
    : level === "medium" ? `Estimated risk from ${p(t.review)} to ${p(t.high)}`
    : `Estimated risk under ${p(t.review)}`;
}

/** Minimal data loader: { data, error, loading, reload } with stale-response protection. */
export function useResource<T>(load: () => Promise<T>, deps: DependencyList) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);

  const reload = useCallback(() => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    return run()
      .then((d) => { if (id === seq.current) setData(d); })
      .catch((e: Error) => { if (id === seq.current) setError(e.message); })
      .finally(() => { if (id === seq.current) setLoading(false); });
  }, [run]);

  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}