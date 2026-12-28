import {
  BookOpen, CalendarDays, Check, ChevronRight, ClipboardList, Flag, HandHelping, HeartHandshake,
  MessageSquare, Phone, Plus, type LucideIcon,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { api, type Intervention, type StudentDetail as Detail } from "../api";
import { FactorBars, RiskTrend, ScoreChart } from "../components/charts";
import { EmptyState, ErrorState, Notice, Skeleton } from "../components/feedback";
import { Avatar, Button, FieldLabel, RiskPill, SectionTitle } from "../components/ui";
import { cn, DRIVER, formatDate, formatProb, pct, RISK_COPY, useResource } from "../lib/utils";

const ACTIONS: Record<string, { label: string; icon: LucideIcon }> = {
  meeting: { label: "Support meeting", icon: MessageSquare },
  tutoring: { label: "Tutoring or academic support", icon: BookOpen },
  counselling: { label: "Counselling referral", icon: HeartHandshake },
  parent_contact: { label: "Contact parent or guardian", icon: Phone },
  other: { label: "Other", icon: ClipboardList },
};

export default function StudentDetail() {
  const { id } = useParams();
  const { data: s, error, reload } = useResource(() => api.student(Number(id)), [id]);
  const formRef = useRef<HTMLSelectElement>(null);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!s) return <DetailSkeleton />;

  const p = s.latest_prediction;
  const first = s.full_name.split(" ")[0];
  const raising = p?.factors.filter((f) => f.impact > 0.02) ?? [];

  const logIntervention = () => {
    document.getElementById("log")?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => formRef.current?.focus({ preventScroll: true }), 350);
  };

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-1.5 text-[13px] text-ink-3">
        <Link to="/dashboard" className="rounded hover:text-ink">Caseload</Link>
        <ChevronRight className="size-3.5" aria-hidden />
        <span aria-current="page" className="truncate text-ink-2">{s.full_name}</span>
      </nav>

      <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
        <Avatar name={s.full_name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-2xl font-semibold sm:text-[28px] sm:leading-9">{s.full_name}</h1>
            <RiskPill level={s.risk_level} probability={s.risk_probability} />
          </div>
          <p className="tabular mt-1 text-sm text-ink-2">
            {s.student_code} · {s.program} · Year {s.year_of_study}{s.class_name && <> · {s.class_name}</>}
          </p>
        </div>
        </div>
        <Button variant="primary" className="w-full sm:w-auto" icon={<Plus className="size-4" aria-hidden />} onClick={logIntervention}>Log intervention</Button>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-6">
          {/* The explanation leads: a score alone isn't actionable */}
          <section aria-labelledby="why" className="panel">
            <div className="p-5 sm:p-6">
              <SectionTitle
                id="why"
                title={p ? `Why ${first} was flagged` : "Risk estimate"}
                description={p ? `Each bar shows how much a factor moved the estimate, in percentage points · scored ${formatDate(p.created_at)}` : undefined}
              />
              {p ? (
                <>
                  {raising.length > 0 && (
                    <p className="mb-5 text-[15px] leading-6 text-ink">
                      Mostly <strong className="font-semibold">{raising.slice(0, 2).map((f) => (DRIVER[f.label] ?? f.label).toLowerCase()).join(" and ")}</strong>.{" "}
                      <span className="text-ink-2">{raising[0].text}</span>
                    </p>
                  )}
                  <FactorBars factors={p.factors} />
                </>
              ) : (
                <EmptyState className="py-8" icon={<CalendarDays />} title="Not enough data to estimate risk">
                  The model needs at least 5 attendance sessions and 2 assessments. {first} has {s.attendance_sessions} sessions and {s.assessments.length} assessments.
                </EmptyState>
              )}
            </div>
            {p && (
              <div className="border-t border-line bg-[#f8f9f7] p-5 sm:px-6">
                <div className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><HandHelping className="size-4" aria-hidden /></span>
                  <div>
                    <h3 className="text-[13px] font-semibold">Suggested next step</h3>
                    <p className="mt-0.5 text-sm text-ink">{p.suggested_action}</p>
                  </div>
                </div>
                <Notice className="mt-4">
                  A decision-support signal, not a judgement about {first}. SHAP shows how the model reached its estimate, not what causes a
                  student to struggle. If it looks wrong, say so when you log an intervention.
                </Notice>
              </div>
            )}
          </section>

          <section aria-labelledby="traj" className="panel p-5 sm:p-6">
            <SectionTitle
              id="traj"
              title="Assessment results"
              description="Scores out of 100. The dashed segment is the model's forecast for the next assessment."
              action={p && (
                <div className="text-right">
                  <p className="tabular text-xl font-semibold leading-6">{p.predicted_next_score.toFixed(0)}</p>
                  <p className="text-xs text-ink-3">forecast next</p>
                </div>
              )}
            />
            {s.assessments.length ? <ScoreChart scores={s.assessments} forecast={p?.predicted_next_score} />
              : <p className="py-10 text-center text-sm text-ink-3">No assessments recorded yet.</p>}
          </section>

          <SupportLog studentId={s.id} first={first} items={s.interventions} onChange={reload} />
        </div>

        <aside className="space-y-6 lg:sticky lg:top-6">
          <RecordPanel s={s} />
          {s.risk_history.length >= 2 && <RiskHistory s={s} />}
          <LogForm studentId={s.id} selectRef={formRef} onSaved={reload} />
        </aside>
      </div>
    </>
  );
}

/* ---------- Facts as a definition list, not a row of tiles ---------- */

function RecordPanel({ s }: { s: Detail }) {
  const f = s.latest_prediction?.features;
  const trend = f?.assessment_trend;
  const rows: { label: string; value: string; note?: string; warn?: boolean }[] = [
    { label: "Attendance", value: pct(s.attendance_rate), note: `${s.attendance_sessions} sessions`, warn: (s.attendance_rate ?? 100) < 70 },
    { label: "Average mark", value: s.assessment_avg?.toFixed(1) ?? "—", note: `${s.assessments.length} assessments`, warn: (s.assessment_avg ?? 100) < 50 },
    { label: "Assignments submitted", value: pct(f?.assignment_submission_rate), warn: (f?.assignment_submission_rate ?? 100) < 70 },
    { label: "Longest absence streak", value: f ? `${f.consecutive_absences} sessions` : "—", warn: (f?.consecutive_absences ?? 0) >= 4 },
    { label: "Score trend", value: trend == null ? "—" : `${trend > 0 ? "+" : ""}${trend.toFixed(1)} / test`, warn: (trend ?? 0) < -2 },
    { label: "Previous GPA", value: s.previous_gpa?.toFixed(2) ?? "—", warn: (s.previous_gpa ?? 4) < 2.2 },
  ];
  return (
    <section aria-labelledby="record" className="panel p-5">
      <h2 id="record" className="mb-3 text-base font-semibold">Record</h2>
      <dl className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[13px] text-ink-2">{r.label}{r.note && <span className="block text-xs text-ink-3">{r.note}</span>}</dt>
            <dd className="tabular flex items-center gap-2 text-sm font-semibold text-ink">
              {r.warn && <span className="size-1.5 rounded-full bg-high" title="Outside the usual range" aria-label="Outside the usual range" />}
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ---------- Risk over time ---------- */

function RiskHistory({ s }: { s: Detail }) {
  const h = s.risk_history;
  const first = h[0], last = h[h.length - 1];
  const delta = Math.round((last.risk_probability - first.risk_probability) * 100);
  const since = formatDate(first.date);
  const summary = first.risk_level !== last.risk_level
    ? `Moved from ${RISK_COPY[first.risk_level].label} to ${RISK_COPY[last.risk_level].label} since ${since}.`
    : Math.abs(delta) < 5 ? `Steady at about ${formatProb(last.risk_probability)} since ${since}.`
    : `${delta > 0 ? "Up" : "Down"} ${Math.abs(delta)} points since ${since}, still ${RISK_COPY[last.risk_level].label.toLowerCase()}.`;
  return (
    <section aria-labelledby="trend" className="panel p-5">
      <h2 id="trend" className="text-base font-semibold">Risk over time</h2>
      <p className="mt-0.5 mb-3 text-[13px] text-ink-2">{summary}</p>
      <RiskTrend history={h} thresholds={s.thresholds} />
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-high-soft ring-1 ring-high-line" />Needs attention</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-medium-soft ring-1 ring-medium-line" />Watch</span>
      </p>
    </section>
  );
}

/* ---------- Intervention form ---------- */

function LogForm({ studentId, selectRef, onSaved }: { studentId: number; selectRef: React.RefObject<HTMLSelectElement | null>; onSaved: () => void }) {
  const blank = { action_type: "meeting", notes: "", scheduled_for: "", prediction_disputed: false };
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.addIntervention(studentId, { ...form, scheduled_for: form.scheduled_for || undefined });
      setForm(blank);
      toast.success("Intervention logged", { description: ACTIONS[form.action_type].label });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form id="log" onSubmit={submit} className="panel scroll-mt-20 space-y-4 p-5" aria-labelledby="log-title">
      <h2 id="log-title" className="text-base font-semibold">Log an intervention</h2>
      {error && <Notice tone="error">{error}</Notice>}
      <div>
        <FieldLabel htmlFor="action">Action</FieldLabel>
        <select ref={selectRef} id="action" className="field" value={form.action_type} onChange={(e) => setForm({ ...form, action_type: e.target.value })}>
          {Object.entries(ACTIONS).map(([v, a]) => <option key={v} value={v}>{a.label}</option>)}
        </select>
      </div>
      <div>
        <FieldLabel htmlFor="when" hint="Optional">Date</FieldLabel>
        <input id="when" type="date" className="field" value={form.scheduled_for} onChange={(e) => setForm({ ...form, scheduled_for: e.target.value })} />
      </div>
      <div>
        <FieldLabel htmlFor="notes">Notes</FieldLabel>
        <textarea id="notes" rows={3} className="field resize-y" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}
          placeholder="What you'll do and why" />
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 rounded-control p-1 text-[13px] text-ink-2 hover:text-ink">
        <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-accent)]" checked={form.prediction_disputed}
          onChange={(e) => setForm({ ...form, prediction_disputed: e.target.checked })} />
        <span>I think the model is wrong about this student<span className="block text-xs text-ink-3">Kept for reviewing model errors</span></span>
      </label>
      <Button type="submit" variant="primary" loading={saving} className="w-full">{saving ? "Saving…" : "Save intervention"}</Button>
    </form>
  );
}

/* ---------- Support log timeline ---------- */

function SupportLog({ studentId, first, items, onChange }: { studentId: number; first: string; items: Intervention[]; onChange: () => void }) {
  return (
    <section aria-labelledby="log-h" className="panel p-5 sm:p-6">
      <SectionTitle id="log-h" title="Support log" description={`What staff have done for ${first}, newest first`} />
      {items.length === 0 ? (
        <EmptyState className="py-6" icon={<ClipboardList />} title="Nothing logged yet">
          Log a meeting, tutoring or referral. Marking it completed with an outcome shows whether support helped.
        </EmptyState>
      ) : (
        <ol className="relative">
          {[...items].reverse().map((i, idx, arr) => <TimelineItem key={i.id} i={i} last={idx === arr.length - 1} studentId={studentId} onChange={onChange} />)}
        </ol>
      )}
    </section>
  );
}

function TimelineItem({ i, last, onChange }: { i: Intervention; last: boolean; studentId: number; onChange: () => void }) {
  const [closing, setClosing] = useState(false);
  const [outcome, setOutcome] = useState("");
  const [busy, setBusy] = useState(false);
  const meta = ACTIONS[i.action_type] ?? ACTIONS.other;
  const Icon = meta.icon;

  async function update(status: "completed" | "cancelled") {
    setBusy(true);
    try {
      await api.updateIntervention(i.id, { status, outcome: status === "completed" ? outcome || undefined : undefined });
      toast.success(status === "completed" ? "Marked completed" : "Intervention cancelled");
      setClosing(false);
      setOutcome("");
      onChange();
    } catch (e) {
      toast.error("Couldn't update", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const status = {
    planned: "bg-accent-soft text-accent-ink",
    completed: "bg-success-soft text-success",
    cancelled: "bg-low-soft text-low line-through",
  }[i.status];

  return (
    <li className="relative grid grid-cols-[32px_1fr] gap-3 pb-6 last:pb-0">
      {!last && <span aria-hidden className="absolute top-9 bottom-1 left-[15.5px] w-px bg-line" />}
      <span className={cn("grid size-8 place-items-center rounded-full ring-1 ring-inset",
        i.status === "completed" ? "bg-success-soft text-success ring-[#c5dcc1]" : "bg-surface text-ink-2 ring-line-strong")}>
        {i.status === "completed" ? <Check className="size-4" aria-hidden /> : <Icon className="size-4" aria-hidden />}
      </span>
      <div className="min-w-0 pt-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="text-sm font-semibold">{meta.label}</h3>
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium capitalize", status)}>{i.status}</span>
          {i.prediction_disputed && (
            <span className="inline-flex items-center gap-1 rounded-full bg-medium-soft px-2 py-0.5 text-xs font-medium text-medium">
              <Flag className="size-3" aria-hidden />Prediction disputed
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-ink-3">
          {i.teacher_name} · {i.scheduled_for ? `for ${formatDate(i.scheduled_for, { day: "numeric", month: "short", year: "numeric" })}` : `logged ${formatDate(i.created_at)}`}
        </p>
        {i.notes && <p className="mt-2 text-sm text-ink">{i.notes}</p>}
        {i.outcome && (
          <p className="mt-2 rounded-control bg-[#f8f9f7] px-3 py-2 text-sm text-ink ring-1 ring-line ring-inset">
            <span className="font-medium">Outcome:</span> {i.outcome}
          </p>
        )}

        {i.status === "planned" && !closing && (
          <div className="mt-3 flex gap-2">
            <Button size="sm" icon={<Check className="size-3.5" aria-hidden />} onClick={() => setClosing(true)}>Mark completed</Button>
            <Button size="sm" variant="ghost" loading={busy} onClick={() => update("cancelled")}>Cancel it</Button>
          </div>
        )}
        {closing && (
          <div className="mt-3 animate-enter space-y-2">
            <label htmlFor={`outcome-${i.id}`} className="text-[13px] font-medium">What happened?</label>
            <textarea id={`outcome-${i.id}`} autoFocus rows={2} className="field" value={outcome} onChange={(e) => setOutcome(e.target.value)}
              placeholder="For example: agreed an attendance plan, review in two weeks" />
            <div className="flex gap-2">
              <Button size="sm" variant="primary" loading={busy} onClick={() => update("completed")}>Save outcome</Button>
              <Button size="sm" variant="ghost" onClick={() => setClosing(false)}>Back</Button>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}

function DetailSkeleton() {
  return (
    <div aria-busy aria-label="Loading student">
      <Skeleton className="mb-6 h-4 w-40" />
      <div className="mb-8 flex items-center gap-5"><Skeleton className="size-12 rounded-full" /><div className="space-y-2"><Skeleton className="h-7 w-56" /><Skeleton className="h-4 w-80" /></div></div>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6"><Skeleton className="h-80 rounded-panel" /><Skeleton className="h-72 rounded-panel" /></div>
        <Skeleton className="h-80 rounded-panel" />
      </div>
    </div>
  );
}