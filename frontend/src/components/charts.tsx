import { Area, AreaChart, CartesianGrid, ComposedChart, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import type { Factor } from "../api";
import { cn, formatProb } from "../lib/utils";

const INK3 = "#66706b";
const LINE = "#dfe2dc";
const ACCENT = "#17594a";

type Point = { name: string; date?: string; score?: number; forecast?: number };

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  const isForecast = p.score == null;
  return (
    <div className="rounded-control border border-line bg-surface px-3 py-2 text-[13px] shadow-raised">
      <p className="font-medium">{p.name}</p>
      <p className="tabular text-ink-2">
        {isForecast ? <>Forecast <span className="font-semibold text-ink">{p.forecast?.toFixed(0)}</span> / 100</> :
          <>Score <span className="font-semibold text-ink">{p.score?.toFixed(1)}</span> / 100</>}
      </p>
    </div>
  );
}

/** Scores over time; the model's forecast continues the line as a dashed segment. */
export function ScoreChart({ scores, forecast, height = 260 }: {
  scores: { title: string; score: number; date: string }[]; forecast?: number; height?: number;
}) {
  const data: Point[] = scores.map((s) => ({ name: s.title.replace("Assessment", "Test"), date: s.date, score: s.score }));
  if (forecast != null && data.length) {
    data[data.length - 1].forecast = data[data.length - 1].score;
    data.push({ name: "Next", forecast });
  }
  return (
    <div style={{ height }} className="-ml-2">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ACCENT} stopOpacity={0.14} />
              <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={LINE} vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 12, fill: INK3 }} tickLine={false} axisLine={false} dy={6} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 12, fill: INK3 }} tickLine={false} axisLine={false} width={32} />
          <ReferenceLine y={50} stroke="#e2a493" strokeDasharray="3 4"
            label={{ value: "Pass 50", position: "insideBottomRight", fill: "#b3361d", fontSize: 11, dy: -4 }} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: LINE }} />
          <Area type="monotone" dataKey="score" stroke={ACCENT} strokeWidth={2.25} fill="url(#scoreFill)"
            dot={{ r: 3.5, fill: "#fff", stroke: ACCENT, strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
          <Area type="monotone" dataKey="forecast" stroke={ACCENT} strokeWidth={2} strokeDasharray="5 5" fill="none"
            dot={{ r: 3.5, fill: "#fff", stroke: ACCENT, strokeWidth: 2 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * SHAP contributions as a diverging list around a centre axis.
 * Right (clay) = pushed the estimate up, left (spruce) = pulled it down.
 */
export function FactorBars({ factors }: { factors: Factor[] }) {
  const max = Math.max(...factors.map((f) => Math.abs(f.impact)), 0.01);
  return (
    <div>
      <div aria-hidden className="mb-2 grid grid-cols-[1fr_48px] gap-3 text-[11px] font-medium text-ink-3 sm:grid-cols-[180px_1fr_64px]">
        <span className="hidden sm:block" />
        <span className="flex justify-between"><span>← lowers risk</span><span>raises risk →</span></span>
        <span />
      </div>
      <ul className="space-y-1">
        {factors.map((f) => {
          const w = (Math.abs(f.impact) / max) * 50;
          const up = f.impact > 0;
          return (
            <li key={f.feature} className="group grid grid-cols-[1fr_48px] items-center gap-x-3 gap-y-1 rounded-md py-1.5 sm:grid-cols-[180px_1fr_64px]"
              title={f.text}>
              <span className="col-span-2 truncate text-[13px] text-ink sm:col-span-1">{f.label}</span>
              <span className="relative h-5">
                <span aria-hidden className="absolute inset-y-[-4px] left-1/2 w-px bg-line-strong" />
                <span
                  aria-hidden
                  className={cn("absolute top-1/2 h-2.5 -translate-y-1/2 transition-[filter] duration-150 group-hover:brightness-90",
                    up ? "rounded-r-[3px] bg-high" : "rounded-l-[3px] bg-accent")}
                  style={up ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
                />
              </span>
              <span className={cn("tabular text-right text-[13px] font-medium", up ? "text-high" : "text-accent")}>
                {up ? "+" : "−"}{(Math.abs(f.impact) * 100).toFixed(1)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}


/* ---------------- Risk over time ---------------- */

const LEVEL_COLOUR = { high: "#b3361d", medium: "#b97c12", low: "#a7afaa" } as const;

/** Estimated risk at each scoring, drawn over the model's own Watch / Needs-attention bands. */
export function RiskTrend({ history, thresholds, height = 170 }: {
  history: { date: string; risk_probability: number; risk_level: "low" | "medium" | "high" }[];
  thresholds: { high: number; review: number };
  height?: number;
}) {
  const data = history.map((h) => ({
    label: new Date(h.date).toLocaleDateString(undefined, { day: "numeric", month: "short" }),
    risk: h.risk_probability, level: h.risk_level,
  }));
  return (
    <div style={{ height }} className="-ml-2">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
          <ReferenceArea y1={thresholds.high} y2={1} fill="#fbe9e3" fillOpacity={0.8} ifOverflow="extendDomain" />
          <ReferenceArea y1={thresholds.review} y2={thresholds.high} fill="#fbf0d9" fillOpacity={0.8} />
          <CartesianGrid stroke={LINE} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: INK3 }} tickLine={false} axisLine={false} dy={4} interval="preserveStartEnd" />
          <YAxis domain={[0, 1]} ticks={[0, thresholds.review, thresholds.high, 1]} tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            tick={{ fontSize: 11, fill: INK3 }} tickLine={false} axisLine={false} width={36} />
          <Tooltip
            cursor={{ stroke: LINE }}
            content={({ active, payload }) => active && payload?.length ? (
              <div className="rounded-control border border-line bg-surface px-3 py-2 text-[13px] shadow-raised">
                <p className="font-medium">{payload[0].payload.label}</p>
                <p className="tabular text-ink-2">Estimated risk <span className="font-semibold text-ink">{formatProb(payload[0].payload.risk)}</span></p>
              </div>
            ) : null}
          />
          <Line type="monotone" dataKey="risk" stroke="#131a18" strokeWidth={2} isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; index?: number }) => (
              <circle key={props.index} cx={props.cx} cy={props.cy} r={4} stroke="#fff" strokeWidth={1.5}
                fill={LEVEL_COLOUR[data[props.index ?? 0].level]} />
            )} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------------- Model card charts ---------------- */

/** How recall and precision trade off as the bar moves, with the two chosen bars marked. */
export function ThresholdChart({ sweep, thresholds }: {
  sweep: { threshold: number; precision: number; recall: number }[]; thresholds: { high: number; review: number };
}) {
  return (
    <div className="h-[260px] -ml-2">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={sweep} margin={{ top: 22, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid stroke={LINE} vertical={false} />
          <XAxis dataKey="threshold" type="number" domain={[0, 1]} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tick={{ fontSize: 12, fill: INK3 }} tickLine={false} axisLine={false} dy={4} />
          <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            tick={{ fontSize: 12, fill: INK3 }} tickLine={false} axisLine={false} width={40} />
          <ReferenceLine x={thresholds.review} stroke="#b97c12" strokeDasharray="4 4"
            label={{ value: "Watch", position: "top", fill: "#8a5a06", fontSize: 11 }} />
          <ReferenceLine x={thresholds.high} stroke="#b3361d" strokeDasharray="4 4"
            label={{ value: "Needs attention", position: "top", fill: "#b3361d", fontSize: 11 }} />
          <Tooltip formatter={(v) => `${Math.round(Number(v) * 100)}%`} labelFormatter={(l) => `Bar at ${Math.round(Number(l) * 100)}%`} />
          <Line type="monotone" dataKey="recall" name="Caught (recall)" stroke={ACCENT} strokeWidth={2.25} dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="precision" name="Right when flagged (precision)" stroke="#46514c" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Reliability diagram: predicted risk vs how often students in that group actually dropped out. */
export function CalibrationChart({ before, after }: {
  before: { predicted: number; observed: number }[]; after: { predicted: number; observed: number }[];
}) {
  const ideal = [{ predicted: 0, observed: 0 }, { predicted: 1, observed: 1 }];
  return (
    <div className="h-[260px] -ml-2">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid stroke={LINE} />
          <XAxis dataKey="predicted" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tick={{ fontSize: 12, fill: INK3 }} tickLine={false} axisLine={false} dy={4} />
          <YAxis dataKey="observed" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tick={{ fontSize: 12, fill: INK3 }} tickLine={false} axisLine={false} width={40} />
          <Tooltip formatter={(v) => `${Math.round(Number(v) * 100)}%`} />
          <Line data={ideal} dataKey="observed" stroke="#c7ccc4" strokeDasharray="4 4" dot={false} isAnimationActive={false} name="Perfect" legendType="none" />
          <Scatter data={before} dataKey="observed" fill="#a7afaa" name="Before" isAnimationActive={false} />
          <Line data={after} dataKey="observed" stroke={ACCENT} strokeWidth={2} dot={{ r: 3.5, fill: ACCENT }} isAnimationActive={false} name="After calibration" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}