import { ArrowRight, ChevronRight, CircleCheck, Flag, School, TriangleExclamationPoint } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { Coverage, RiskMix } from "../../components/admin";
import { ErrorState, Skeleton } from "../../components/feedback";
import { Avatar, buttonClass, PageHeader, SectionTitle } from "../../components/ui";
import { cn, formatProb, useResource } from "../../lib/utils";

const TYPE_LABEL: Record<string, string> = {
  meeting: "Support meetings", tutoring: "Tutoring", counselling: "Counselling referrals",
  parent_contact: "Parent or guardian contact", other: "Other",
};

export default function AdminOverview() {
  const insights = useResource(() => api.admin.insights(), []);
  const classes = useResource(() => api.admin.classes(), []);

  if (insights.error || classes.error)
    return <ErrorState message={insights.error ?? classes.error!} onRetry={() => { insights.reload(); classes.reload(); }} />;
  if (!insights.data || !classes.data) return <OverviewSkeleton />;

  const d = insights.data;
  const gap = d.high - d.high_with_support;
  const iv = d.interventions;
  const types = Object.entries(iv.by_type).sort((a, b) => b[1] - a[1]);
  const maxType = Math.max(1, ...types.map(([, n]) => n));

  return (
    <>
      <PageHeader
        title="Institution overview"
        description={`${d.students} students in ${classes.data.length} classes. Is every flagged student getting support?`}
      />

      {/* The lead: the one question an administrator answers on this page */}
      <section aria-labelledby="coverage" className="panel overflow-hidden">
        <div className="p-5 sm:p-7">
          <h2 id="coverage" className="max-w-[28ch] text-[26px] leading-[1.15] font-semibold tracking-[-0.025em] sm:text-[32px]">
            {d.high === 0 ? "No students currently need attention."
              : gap === 0 ? "Every student who needs attention has support logged."
              : <><span className="tabular text-high">{gap}</span> of {d.high} students who need attention have no support logged yet.</>}
          </h2>
          {d.high > 0 && (
            <div className="mt-5 max-w-xl">
              <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full" role="img" aria-label={`${d.high_with_support} supported, ${gap} without support`}>
                {d.high_with_support > 0 && <span className="h-full rounded-l-full bg-accent last:rounded-r-full" style={{ width: `${(d.high_with_support / d.high) * 100}%` }} />}
                {gap > 0 && <span className="h-full rounded-r-full bg-high first:rounded-l-full" style={{ width: `${(gap / d.high) * 100}%` }} />}
              </div>
              <p className="tabular mt-2 flex gap-5 text-[13px] text-ink-2">
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-accent" aria-hidden />{d.high_with_support} supported</span>
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-high" aria-hidden />{gap} waiting</span>
              </p>
            </div>
          )}
        </div>

        {gap > 0 ? (
          <div className="border-t border-line">
            <div className="flex items-center justify-between bg-[#f8f9f7] px-5 py-2.5 sm:px-7">
              <h3 className="text-[13px] font-semibold">Waiting for support, highest risk first</h3>
              <span className="hidden text-xs text-ink-3 sm:inline">Ask the class teacher to follow up</span>
            </div>
            <ul className="divide-y divide-line">
              {d.unsupported.slice(0, 8).map((s) => (
                <li key={s.id}>
                  <Link to={`/students/${s.id}`} className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-3 transition-colors duration-150 hover:bg-[#f8f9f7] sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_72px_16px] sm:px-7">
                    <span className="flex min-w-0 items-center gap-3">
                      <Avatar name={s.full_name} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium group-hover:text-accent-ink">{s.full_name}</span>
                        <span className="tabular block truncate text-xs text-ink-3">{s.student_code}{s.class_name ? `, ${s.class_name}` : ""}</span>
                      </span>
                    </span>
                    <span className={cn("hidden truncate text-[13px] sm:block", s.teacher_name ? "text-ink-2" : "font-medium text-medium")}>
                      {s.teacher_name ?? "No class teacher"}
                    </span>
                    <span className="tabular text-right text-sm font-semibold text-high">{formatProb(s.risk_probability)}</span>
                    <ChevronRight className="hidden size-4 text-ink-3 group-hover:text-ink-2 sm:block" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            {d.unsupported.length > 8 && (
              <Link to="/dashboard" className="flex h-11 items-center justify-center gap-1.5 border-t border-line text-[13px] font-medium text-ink-2 hover:bg-[#f8f9f7] hover:text-ink">
                {d.unsupported.length - 8} more in the caseload <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            )}
          </div>
        ) : d.high > 0 && (
          <p className="flex items-center gap-2 border-t border-line bg-success-soft px-5 py-3 text-[13px] text-success sm:px-7">
            <CircleCheck className="size-4" aria-hidden />Teachers have logged support for all {d.high}.
          </p>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <section aria-labelledby="by-class" className="panel min-w-0">
          <div className="p-5 pb-0 sm:p-6 sm:pb-0">
            <SectionTitle id="by-class" title="By class" description="Risk mix and how many flagged students have support"
              action={<Link to="/admin/classes" className={buttonClass("ghost", "sm")}>Manage classes</Link>} />
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {classes.data.map((c) => (
              <li key={c.id} className="grid gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_140px] sm:items-center sm:px-6">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{c.name}</p>
                  <p className={cn("truncate text-xs", c.teacher_name ? "text-ink-3" : "font-medium text-medium")}>
                    {c.teacher_name ?? "No teacher assigned"}<span className="text-ink-3">, {c.students} students</span>
                  </p>
                </div>
                <RiskMix c={c} />
                <span className="sm:text-right"><Coverage supported={c.high_with_support} total={c.high} /></span>
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-6">
          {(d.unassigned_classes > 0 || d.unclassed_students > 0) && (
            <section aria-labelledby="setup" className="panel border-medium-line bg-medium-soft/50 p-5">
              <h2 id="setup" className="flex items-center gap-2 text-sm font-semibold text-[#6b4604]">
                <TriangleExclamationPoint className="size-4" aria-hidden />Setup needs attention
              </h2>
              <ul className="mt-2 space-y-1 text-[13px] text-[#6b4604]">
                {d.unassigned_classes > 0 && <li>{d.unassigned_classes} {d.unassigned_classes === 1 ? "class has" : "classes have"} no teacher, so nobody sees those students.</li>}
                {d.unclassed_students > 0 && <li>{d.unclassed_students} students aren't in any class.</li>}
              </ul>
              <Link to="/admin/classes" className={buttonClass("secondary", "sm", "mt-3")}><School className="size-3.5" aria-hidden />Assign teachers</Link>
            </section>
          )}

          <section aria-labelledby="iv" className="panel p-5">
            <h2 id="iv" className="text-base font-semibold">Interventions</h2>
            <dl className="tabular mt-3 grid grid-cols-3 divide-x divide-line rounded-control border border-line text-center">
              {[["Planned", iv.planned, "text-accent-ink"], ["Done", iv.completed, "text-success"], ["Cancelled", iv.cancelled, "text-ink-2"]].map(([l, n, c]) => (
                <div key={l as string} className="py-2.5">
                  <dd className={cn("text-xl font-semibold", c as string)}>{n}</dd>
                  <dt className="text-xs text-ink-3">{l}</dt>
                </div>
              ))}
            </dl>
            {types.length > 0 ? (
              <ul className="mt-4 space-y-2.5">
                {types.map(([t, n]) => (
                  <li key={t} className="text-[13px]">
                    <div className="flex justify-between"><span className="text-ink-2">{TYPE_LABEL[t] ?? t}</span><span className="tabular font-medium">{n}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-panel"><div className="h-full rounded-full bg-accent/70" style={{ width: `${(n / maxType) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 text-[13px] text-ink-3">No interventions logged yet.</p>}
          </section>

          <section aria-labelledby="disp" className="panel p-5">
            <h2 id="disp" className="flex items-center gap-2 text-base font-semibold"><Flag className="size-4 text-medium" aria-hidden />Disputed predictions</h2>
            <p className="tabular mt-2 text-[28px] leading-8 font-semibold">{iv.disputed}</p>
            <p className="mt-1 text-[13px] text-ink-2">
              Times a teacher said the model was wrong about a student. A rising number is a reason to review the model.
            </p>
            <Link to="/model" className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline hover:underline-offset-2">
              Open the model card <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy aria-label="Loading overview" className="space-y-6">
      <Skeleton className="h-8 w-64" /><Skeleton className="h-4 w-96" />
      <Skeleton className="h-72 rounded-panel" />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]"><Skeleton className="h-64 rounded-panel" /><Skeleton className="h-64 rounded-panel" /></div>
    </div>
  );
}
