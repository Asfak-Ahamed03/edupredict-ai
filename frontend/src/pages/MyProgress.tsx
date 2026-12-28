import { CalendarCheck, MessageSquare, NotebookPen } from "lucide-react";
import { api } from "../api";
import { ScoreChart } from "../components/charts";
import { ErrorState, Skeleton } from "../components/feedback";
import { PageHeader, SectionTitle } from "../components/ui";
import { cn, formatDate, pct, useResource } from "../lib/utils";

/**
 * Student view. Shows the student's own record, never a risk label:
 * "high dropout risk" can discourage a student, so risk stays with staff.
 */
export default function MyProgress() {
  const { data: s, error, reload } = useResource(() => api.myRecord(), []);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!s) return <div aria-busy className="space-y-6"><Skeleton className="h-9 w-64" /><Skeleton className="h-28 rounded-panel" /><Skeleton className="h-80 rounded-panel" /></div>;

  const first = s.full_name.split(" ")[0];
  const scores = s.assessments;
  const latest = scores.at(-1);
  const prev = scores.at(-2);
  const change = latest && prev ? latest.score - prev.score : null;

  const facts = [
    { icon: CalendarCheck, label: "Attendance", value: pct(s.attendance_rate), note: `${s.attendance_sessions} sessions so far` },
    { icon: NotebookPen, label: "Average mark", value: s.assessment_avg?.toFixed(1) ?? "—", note: `${scores.length} assessments` },
    {
      icon: NotebookPen, label: "Latest result", value: latest ? latest.score.toFixed(0) : "—",
      note: change == null ? "No earlier result" : `${change >= 0 ? "Up" : "Down"} ${Math.abs(change).toFixed(0)} from the one before`,
    },
  ];

  return (
    <>
      <PageHeader title={`Hi, ${first}`} description={`${s.program} · Year ${s.year_of_study}${s.class_name ? ` · ${s.class_name}` : ""}`} />

      <section aria-label="Summary" className="panel grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {facts.map((f) => (
          <div key={f.label} className="flex gap-3.5 p-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><f.icon className="size-4" aria-hidden /></span>
            <div>
              <p className="text-[13px] text-ink-2">{f.label}</p>
              <p className="tabular text-2xl font-semibold leading-8">{f.value}</p>
              <p className="text-xs text-ink-3">{f.note}</p>
            </div>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <section aria-labelledby="res" className="panel p-5 sm:p-6">
          <SectionTitle id="res" title="Your assessment results" description="Scores out of 100" />
          {scores.length ? <ScoreChart scores={scores} /> : <p className="py-10 text-center text-sm text-ink-3">Your results will appear here after your first assessment.</p>}
          {scores.length > 0 && (
            <ul className="mt-4 divide-y divide-line border-t border-line">
              {[...scores].reverse().map((a) => (
                <li key={a.title} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{a.title}<span className="ml-2 text-xs text-ink-3">{formatDate(a.date)}</span></span>
                  <span className={cn("tabular font-semibold", a.score < 50 ? "text-high" : "text-ink")}>{a.score.toFixed(0)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="panel p-5">
          <span className="mb-3 grid size-9 place-items-center rounded-full bg-panel text-ink-2"><MessageSquare className="size-4" aria-hidden /></span>
          <h2 className="text-base font-semibold">Questions about your results?</h2>
          <p className="mt-1.5 text-sm text-ink-2">
            Talk to your lecturer after class or during office hours. If something outside your studies is making things harder, student support can help, and it's confidential.
          </p>
        </aside>
      </div>
    </>
  );
}
