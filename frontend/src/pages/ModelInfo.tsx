import { CircleCheck, CircleX } from "lucide-react";
import { api } from "../api";
import { CalibrationChart, ThresholdChart } from "../components/charts";
import { ErrorState, Notice, Skeleton } from "../components/feedback";
import { PageHeader, SectionTitle } from "../components/ui";
import { cn, formatDate, useResource } from "../lib/utils";

const pretty = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const FEATURE_NAMES: Record<string, string> = {
  attendance_rate: "Attendance rate", assessment_avg: "Assessment average", assignment_submission_rate: "Assignment submission rate",
  previous_gpa: "Previous semester GPA", consecutive_absences: "Longest absence streak", assessment_trend: "Score trend per assessment",
};

type Metrics = { precision: number; recall: number; f1: number; confusion_matrix: number[][]; threshold: number; flagged_share?: number };
const pc = (x: number) => `${Math.round(x * 100)}%`;

interface ModelMeta {
  version: string; trained_at: string; data_source: string; n_train: number; n_test: number; features: string[];
  thresholds?: { review: number; high: number; target_recall: number; target_precision: number };
  classification: { selected: string; calibrated?: boolean; cv: Record<string, { roc_auc_mean: number; roc_auc_std: number }>;
    test: Metrics & { roc_auc: number };
    test_at_high?: Metrics; test_at_default?: Metrics;
    sweep?: { threshold: number; precision: number; recall: number; flagged_share: number }[];
    calibration?: { method: string; brier_before: number; brier_after: number;
      curve_before: { predicted: number; observed: number }[]; curve_after: { predicted: number; observed: number }[] } };
  regression: { selected: string; cv: Record<string, { mae_mean: number; mae_std: number }>; test: { mae: number; r2: number } };
}

export default function ModelInfo() {
  const { data: m, error, reload } = useResource(() => api.modelInfo() as Promise<ModelMeta>, []);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!m) return <div aria-busy className="space-y-6"><Skeleton className="h-9 w-52" /><Skeleton className="h-96 rounded-panel" /></div>;

  const t = m.classification.test;
  const [[tn, fp], [fn, tp]] = t.confusion_matrix;
  const synthetic = /synthetic/i.test(m.data_source);

  const metrics = [
    { name: "ROC-AUC", value: t.roc_auc.toFixed(3), plain: `Ranks a student who dropped out above one who didn't ${Math.round(t.roc_auc * 100)}% of the time.` },
    { name: "Recall", value: pc(t.recall), plain: `Of students who dropped out, the share flagged Watch or higher (risk ${pc(t.threshold)}+). The rest were missed.`
      + (m.classification.test_at_default ? ` At the old 50% bar it was ${pc(m.classification.test_at_default.recall)}.` : "") },
    { name: "Precision", value: pc(t.precision), plain: "Of students flagged Watch or higher, the share who really dropped out." },
    { name: "Forecast error", value: `±${m.regression.test.mae.toFixed(1)}`, plain: `Average miss of the next-score forecast, in marks out of 100 (R² ${m.regression.test.r2.toFixed(2)}).` },
  ];

  return (
    <>
      <PageHeader title="Model card" description="How the risk model was built, how well it performs, and where it shouldn't be trusted." />

      {synthetic && (
        <Notice tone="warning" className="mb-6">
          <strong className="font-semibold">Trained on synthetic data.</strong> These results show the pipeline works. They don't show how the model would perform on
          real students. Validate on real records (for example UCI dataset 697) before relying on it.
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="perf" className="panel p-5 sm:p-6">
            <SectionTitle id="perf" title="Performance" description={`Held-out test set of ${m.n_test} students, never seen in training`} />
            <dl className="divide-y divide-line">
              {metrics.map((x) => (
                <div key={x.name} className="grid grid-cols-[96px_1fr] items-baseline gap-4 py-3.5 sm:grid-cols-[140px_110px_1fr]">
                  <dt className="text-[13px] font-medium text-ink-2">{x.name}</dt>
                  <dd className="tabular text-2xl font-semibold leading-7">{x.value}</dd>
                  <dd className="col-span-2 text-[13px] text-ink-2 sm:col-span-1">{x.plain}</dd>
                </div>
              ))}
            </dl>
          </section>

          {m.thresholds && m.classification.sweep && (
            <section aria-labelledby="bars" className="panel p-5 sm:p-6">
              <SectionTitle id="bars" title="Where the risk bars are set"
                description="Chosen on training data, then checked once on the test set. Moving a bar left catches more students but raises more false alarms." />
              <ThresholdChart sweep={m.classification.sweep} thresholds={m.thresholds} />
              <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-3">
                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 rounded bg-accent" />Caught (recall)</span>
                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 rounded border-t-2 border-dashed border-ink-2" />Right when flagged (precision)</span>
              </p>
              <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-control border border-medium-line bg-medium-soft/60 p-4">
                  <dt className="text-[13px] font-semibold text-medium">Watch from {pc(m.thresholds.review)}</dt>
                  <dd className="mt-1 text-[13px] text-ink-2">Set to catch {pc(m.thresholds.target_recall)} of students who drop out. On the test set it caught {pc(t.recall)}.</dd>
                </div>
                <div className="rounded-control border border-high-line bg-high-soft/60 p-4">
                  <dt className="text-[13px] font-semibold text-high">Needs attention from {pc(m.thresholds.high)}</dt>
                  <dd className="mt-1 text-[13px] text-ink-2">
                    Set so about {Math.round(m.thresholds.target_precision * 4)} in 4 flagged students really are at risk.
                    {m.classification.test_at_high && <> On the test set: {pc(m.classification.test_at_high.precision)}.</>}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {m.classification.calibration && (
            <section aria-labelledby="cal" className="panel p-5 sm:p-6">
              <SectionTitle id="cal" title="Can the percentages be taken literally?"
                description="Students grouped by predicted risk. If calibrated, a group predicted at 30% has about 30% who drop out, so the points sit on the dashed line." />
              <CalibrationChart before={m.classification.calibration.curve_before} after={m.classification.calibration.curve_after} />
              <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-3">
                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-accent" />After calibration</span>
                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-low-mark" />Before</span>
                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0 w-4 border-t border-dashed border-ink-3" />Perfect</span>
              </p>
              <p className="tabular mt-4 text-[13px] text-ink-2">
                Brier score {m.classification.calibration.brier_before.toFixed(4)} before, {m.classification.calibration.brier_after.toFixed(4)} after (lower is better).
                {Math.abs(m.classification.calibration.brier_before - m.classification.calibration.brier_after) < 0.002 &&
                  " Almost no change: logistic regression already produces well-calibrated probabilities. Calibration matters more for tree models."}
              </p>
            </section>
          )}

          <section aria-labelledby="cmp" className="panel p-5 sm:p-6">
            <SectionTitle id="cmp" title="Model comparison" description="Five-fold cross-validated ROC-AUC on the training split. The best scorer is used." />
            <Comparison cv={m.classification.cv} selected={m.classification.selected} />
            {m.classification.selected === "logistic_regression" && <p className="mt-5 text-[13px] text-ink-2">
              The simplest model won. With six mostly linear signals, extra flexibility in tree ensembles adds variance without adding accuracy.
            </p>}
          </section>

          <section aria-labelledby="cm" className="panel p-5 sm:p-6">
            <SectionTitle id="cm" title="Where it's right and wrong" description={`Test set, counting Watch or higher (risk ${pc(t.threshold)}+) as flagged`} />
            <div className="grid gap-6 md:grid-cols-[minmax(0,320px)_1fr] md:items-center">
              <div className="grid grid-cols-[auto_1fr_1fr] gap-1.5 text-center text-[13px]">
                <span />
                <span className="pb-1 text-xs text-ink-3">Not flagged</span>
                <span className="pb-1 text-xs text-ink-3">Flagged</span>
                <span className="self-center pr-2 text-right text-xs text-ink-3">Stayed</span>
                <Cell n={tn} label="Correctly not flagged" tone="ok" />
                <Cell n={fp} label="Flagged, but stayed" tone="warn" />
                <span className="self-center pr-2 text-right text-xs text-ink-3">Dropped out</span>
                <Cell n={fn} label="Missed" tone="bad" />
                <Cell n={tp} label="Correctly flagged" tone="ok" />
              </div>
              <div className="space-y-3 text-[13px] text-ink-2">
                <p><strong className="font-semibold text-high">{fn} missed students</strong> are the costliest error: they'd get no early support.</p>
                <p><strong className="font-semibold text-medium">{fp} false alarms</strong> cost a conversation. The bar is set low on purpose: a check-in that wasn't needed costs far less than a student nobody noticed.</p>
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-6">
          <section aria-labelledby="det" className="panel p-5">
            <h2 id="det" className="mb-2 text-base font-semibold">Details</h2>
            <dl className="divide-y divide-line text-[13px]">
              {[["Version", m.version], ["Trained", formatDate(m.trained_at, { day: "numeric", month: "short", year: "numeric" })],
                ["Risk model", pretty(m.classification.selected) + (m.classification.calibrated ? ", calibrated" : "")], ["Score model", pretty(m.regression.selected)],
                ["Training rows", m.n_train.toLocaleString()], ["Test rows", m.n_test.toLocaleString()]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{k}</dt><dd className="tabular text-right font-medium">{v}</dd></div>
              ))}
            </dl>
            <h3 className="mt-5 mb-2 text-[13px] font-semibold">Inputs</h3>
            <ul className="space-y-1.5 text-[13px] text-ink-2">
              {m.features.map((f) => <li key={f}>{FEATURE_NAMES[f] ?? f}</li>)}
            </ul>
            <p className="mt-3 text-xs text-ink-3">No gender, ethnicity, age or other protected characteristics.</p>
          </section>

          <section aria-labelledby="use" className="panel p-5">
            <h2 id="use" className="mb-3 text-base font-semibold">Use it for</h2>
            <List ok items={["Deciding who to check in with first", "Starting a supportive conversation", "Spotting a decline early in term"]} />
            <h2 className="mt-5 mb-3 text-base font-semibold">Never use it for</h2>
            <List items={["Grades, penalties or exclusions", "Admissions or scholarship decisions", "Telling a student they will drop out"]} />
          </section>
        </aside>
      </div>
    </>
  );
}

function Comparison({ cv, selected }: { cv: ModelMeta["classification"]["cv"]; selected: string }) {
  const rows = Object.entries(cv).sort((a, b) => b[1].roc_auc_mean - a[1].roc_auc_mean);
  const lo = 0.8, hi = 0.95; // zoomed axis so real differences are visible; labelled below
  const x = (v: number) => `${Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 100}%`;
  return (
    <div>
      <ul className="space-y-3">
        {rows.map(([name, v]) => {
          const on = name === selected;
          return (
            <li key={name} className="grid grid-cols-[minmax(0,130px)_1fr_64px] items-center gap-3 sm:grid-cols-[170px_1fr_72px]">
              <span className={cn("truncate text-[13px]", on ? "font-semibold text-ink" : "text-ink-2")}>{pretty(name)}</span>
              <span className="relative h-6 rounded-[5px] bg-panel">
                <span className={cn("absolute inset-y-0 left-0 rounded-[5px]", on ? "bg-accent" : "bg-[#b9c0b9]")} style={{ width: x(v.roc_auc_mean) }} />
                <span aria-hidden className="absolute inset-y-1.5 w-px bg-ink/50" style={{ left: x(v.roc_auc_mean - v.roc_auc_std) }} />
                <span aria-hidden className="absolute inset-y-1.5 w-px bg-ink/50" style={{ left: x(v.roc_auc_mean + v.roc_auc_std) }} />
              </span>
              <span className="tabular text-right text-[13px] font-medium">{v.roc_auc_mean.toFixed(3)}</span>
            </li>
          );
        })}
      </ul>
      <div className="tabular mt-2 grid grid-cols-[minmax(0,130px)_1fr_64px] gap-3 text-[11px] text-ink-3 sm:grid-cols-[170px_1fr_72px]">
        <span>Axis from {lo}</span><span className="flex justify-between"><span>{lo}</span><span>{hi}</span></span><span />
      </div>
    </div>
  );
}

function Cell({ n, label, tone }: { n: number; label: string; tone: "ok" | "warn" | "bad" }) {
  const s = { ok: "bg-success-soft text-success", warn: "bg-medium-soft text-medium", bad: "bg-high-soft text-high" }[tone];
  return (
    <div className={cn("rounded-[10px] px-2 py-3.5", s)} title={label}>
      <p className="tabular text-xl font-semibold">{n}</p>
      <p className="mt-0.5 text-[11px] leading-tight opacity-90">{label}</p>
    </div>
  );
}

function List({ items, ok }: { items: string[]; ok?: boolean }) {
  const Icon = ok ? CircleCheck : CircleX;
  return (
    <ul className="space-y-2 text-[13px] text-ink-2">
      {items.map((i) => <li key={i} className="flex gap-2"><Icon className={cn("mt-0.5 size-4 shrink-0", ok ? "text-success" : "text-high")} aria-hidden />{i}</li>)}
    </ul>
  );
}