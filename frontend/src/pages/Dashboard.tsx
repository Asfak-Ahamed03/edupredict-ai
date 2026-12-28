import { ChevronDown, ChevronRight, FileUp, RefreshCw, Search, SearchX, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api, type RiskLevel, type StudentSummary } from "../api";
import { EmptyState, ErrorState, Skeleton } from "../components/feedback";
import { Avatar, Button, buttonClass, Kbd, PageHeader, RiskDot } from "../components/ui";
import { cn, DRIVER, formatProb, pct, RISK_COPY, riskRange, useResource } from "../lib/utils";

type Group = RiskLevel | "none";
const ORDER: Group[] = ["high", "medium", "low", "none"];
const COLLAPSE_AFTER = 6;

export default function Dashboard() {
  const overview = useResource(() => api.overview(), []);
  const students = useResource(() => api.students(), []);
  const [query, setQuery] = useState("");
  const [cls, setCls] = useState<string>("all");
  const [only, setOnly] = useState<Group | null>(null);
  const [rescoring, setRescoring] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" jumps to search, like most tools teachers already use
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === "/" && !typing) { e.preventDefault(); searchRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const all = students.data ?? [];
  const classes = useMemo(() => [...new Set(all.map((s) => s.class_name).filter(Boolean) as string[])].sort(), [all]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((s) =>
      (cls === "all" || s.class_name === cls) &&
      (!q || s.full_name.toLowerCase().includes(q) || s.student_code.toLowerCase().includes(q)));
  }, [all, query, cls]);

  const groups = useMemo(() => {
    const g: Record<Group, StudentSummary[]> = { high: [], medium: [], low: [], none: [] };
    filtered.forEach((s) => g[s.risk_level ?? "none"].push(s));
    return g;
  }, [filtered]);

  const narrowed = Boolean(query.trim()) || cls !== "all" || only !== null;

  async function rescore() {
    setRescoring(true);
    try {
      const r = await api.runPredictions();
      await Promise.all([overview.reload(), students.reload()]);
      toast.success(`Re-scored ${r.scored} students`, {
        description: r.skipped_insufficient_data ? `${r.skipped_insufficient_data} skipped: not enough data yet` : "Every student had enough data.",
      });
    } catch (e) {
      toast.error("Couldn't re-score", { description: (e as Error).message });
    } finally {
      setRescoring(false);
    }
  }

  if (students.error || overview.error)
    return <ErrorState message={students.error ?? overview.error!} onRetry={() => { students.reload(); overview.reload(); }} />;

  const loading = students.loading && !students.data;

  return (
    <>
      <PageHeader
        title="Caseload"
        description={
          loading ? <Skeleton className="mt-1 h-4 w-72" /> :
          <>{all.length} students across {classes.length} {classes.length === 1 ? "class" : "classes"}, ranked by estimated risk. Start at the top.</>
        }
        actions={
          <>
            <Link to="/upload" className={buttonClass("ghost", "md")}><FileUp className="size-4" aria-hidden />Import data</Link>
            <Button onClick={rescore} loading={rescoring} icon={<RefreshCw className="size-4" aria-hidden />}>
              {rescoring ? "Re-scoring…" : "Re-score"}
            </Button>
          </>
        }
      />

      <Distribution
        loading={!overview.data}
        counts={overview.data ? { high: overview.data.high_risk, medium: overview.data.medium_risk, low: overview.data.low_risk, none: overview.data.not_assessed } : null}
        followUps={overview.data?.open_interventions ?? 0}
        modelVersion={overview.data?.model_version ?? null}
        active={only}
        onToggle={(g) => setOnly((cur) => (cur === g ? null : g))}
      />

      {/* Toolbar */}
      <div className="mt-8 mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a student by name or code"
            aria-label="Find a student"
            className="field pr-10 pl-9"
          />
          {!query && <span className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 md:block"><Kbd>/</Kbd></span>}
        </div>
        {classes.length > 1 && (
          <div role="group" aria-label="Filter by class" className="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
            {["all", ...classes].map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cls === c}
                onClick={() => setCls(c)}
                className={cn(
                  "press h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium",
                  cls === c ? "bg-ink text-white" : "text-ink-2 ring-1 ring-line ring-inset hover:bg-panel hover:text-ink",
                )}
              >
                {c === "all" ? "All classes" : c}
              </button>
            ))}
          </div>
        )}
        {narrowed && !loading && (
          <p className="text-[13px] text-ink-3 md:ml-auto" aria-live="polite">
            {(only ? groups[only] : filtered).length} shown
          </p>
        )}
      </div>

      {loading ? (
        <ListSkeleton />
      ) : all.length === 0 ? (
        <div className="panel">
          <EmptyState icon={<Users />} title="No students in your classes yet"
            action={<Link to="/upload" className={buttonClass("primary")}><FileUp className="size-4" aria-hidden />Import a student list</Link>}>
            Import a student list, then attendance and marks. Students are scored once they have 5 attendance sessions and 2 assessments.
          </EmptyState>
        </div>
      ) : filtered.length === 0 || (only && groups[only].length === 0) ? (
        <div className="panel">
          <EmptyState icon={<SearchX />} title={query ? `No students match "${query}"` : "No students in this view"}
            action={<Button onClick={() => { setQuery(""); setCls("all"); setOnly(null); }}>Clear filters</Button>}>
            Try a student code such as STU-1024, or check the other classes.
          </EmptyState>
        </div>
      ) : (
        <div className="panel overflow-hidden">
          <ColumnHeads />
          {ORDER.filter((g) => (only ? g === only : true) && groups[g].length > 0).map((g, i) => (
            <RiskGroup key={g} group={g} rows={groups[g]} first={i === 0} collapsible={!narrowed && (g === "low" || g === "none")} thresholds={overview.data?.thresholds} />
          ))}
        </div>
      )}
    </>
  );
}

/* ---------- Distribution strip: one composite instead of a row of stat tiles ---------- */

function Distribution({ loading, counts, followUps, modelVersion, active, onToggle }: {
  loading: boolean; counts: Record<Group, number> | null; followUps: number; modelVersion: string | null;
  active: Group | null; onToggle: (g: Group) => void;
}) {
  if (loading || !counts) return <Skeleton className="h-[118px] w-full rounded-panel" />;
  const total = ORDER.reduce((n, g) => n + counts[g], 0) || 1;
  const seg: Record<Group, string> = { high: "bg-high", medium: "bg-medium-mark", low: "bg-low-mark", none: "bg-[repeating-linear-gradient(135deg,#d6dad3_0_4px,#eceeea_4px_8px)]" };
  const label: Record<Group, string> = { high: RISK_COPY.high.group, medium: RISK_COPY.medium.group, low: RISK_COPY.low.group, none: "Not enough data" };

  return (
    <section aria-label="Risk distribution" className="panel p-4 sm:p-5">
      <div className="flex h-3 gap-[3px] overflow-hidden rounded-full" role="img"
        aria-label={ORDER.map((g) => `${counts[g]} ${label[g].toLowerCase()}`).join(", ")}>
        {ORDER.filter((g) => counts[g] > 0).map((g) => (
          <div key={g} className={cn("h-full transition-opacity duration-200 first:rounded-l-full last:rounded-r-full", seg[g], active && active !== g && "opacity-25")}
            style={{ width: `${(counts[g] / total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-1 gap-y-2">
        {ORDER.filter((g) => g !== "none" || counts.none > 0).map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={active === g}
            onClick={() => onToggle(g)}
            className={cn(
              "press -ml-1 flex h-9 items-center gap-2 rounded-control px-2.5 text-left hover:bg-panel",
              active === g && "bg-panel ring-1 ring-line-strong ring-inset",
            )}
          >
            {g === "none" ? <span aria-hidden className="size-2 rounded-full border border-ink-3" /> : <RiskDot level={g} />}
            <span className="tabular text-[15px] font-semibold">{counts[g]}</span>
            <span className="text-[13px] text-ink-2">{label[g]}</span>
          </button>
        ))}
        <span className="ml-auto hidden items-center gap-4 text-[13px] text-ink-3 sm:flex">
          <span><span className="tabular font-medium text-ink">{followUps}</span> {followUps === 1 ? "follow-up" : "follow-ups"} planned</span>
          {modelVersion && <span className="tabular">Model {modelVersion}</span>}
        </span>
      </div>
    </section>
  );
}

/* ---------- Grouped list ---------- */

function RiskGroup({ group, rows, first, collapsible, thresholds }: { group: Group; rows: StudentSummary[]; first: boolean; collapsible: boolean; thresholds?: { high: number; review: number } }) {
  const [open, setOpen] = useState(!collapsible);
  useEffect(() => setOpen(!collapsible), [collapsible]);
  const shown = open ? rows : rows.slice(0, COLLAPSE_AFTER);
  const title = group === "none" ? "Not enough data" : RISK_COPY[group].group;
  const help = group === "none" ? "Needs 5 attendance sessions and 2 assessments" : thresholds ? riskRange(group, thresholds) : RISK_COPY[group].help;

  return (
    <section aria-labelledby={`g-${group}`} className={cn(!first && "border-t border-line")}>
      <header className="flex items-center gap-2.5 bg-[#f8f9f7] px-4 py-2.5 sm:px-5">
        {group === "none" ? <span aria-hidden className="size-2 rounded-full border border-ink-3" /> : <RiskDot level={group} />}
        <h2 id={`g-${group}`} className="text-[13px] font-semibold">{title}</h2>
        <span className="tabular rounded-full bg-surface px-1.5 text-xs font-medium text-ink-2 ring-1 ring-line">{rows.length}</span>
        <span className="hidden text-xs text-ink-3 sm:inline">{help}</span>
      </header>

      <ul className="divide-y divide-line border-t border-line">
        {shown.map((s) => <Row key={s.id} s={s} />)}
      </ul>

      {collapsible && rows.length > COLLAPSE_AFTER && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex h-11 w-full items-center justify-center gap-1.5 border-t border-line text-[13px] font-medium text-ink-2 transition-colors duration-150 hover:bg-[#f8f9f7] hover:text-ink"
        >
          {open ? "Show fewer" : `Show all ${rows.length}`}
          <ChevronDown className={cn("size-4 transition-transform duration-200", open && "rotate-180")} aria-hidden />
        </button>
      )}
    </section>
  );
}

const GRID = "md:grid md:grid-cols-[minmax(190px,1.6fr)_minmax(170px,1.5fr)_84px_76px_72px_104px_16px] md:items-center md:gap-4";

function ColumnHeads() {
  return (
    <div aria-hidden className={cn("hidden bg-surface px-5 py-2.5 text-xs font-medium text-ink-3", GRID)}>
      <span>Student</span><span>Driving the estimate</span>
      <span className="text-right">Attendance</span><span className="text-right">Avg mark</span><span className="text-right">Est. risk</span><span>Follow-up</span><span />
    </div>
  );
}

function Row({ s }: { s: StudentSummary }) {
  const navigate = useNavigate();
  const lowAtt = (s.attendance_rate ?? 100) < 70;
  const lowAvg = (s.assessment_avg ?? 100) < 50;
  return (
    <li
      onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) navigate(`/students/${s.id}`); }}
      className={cn("group relative cursor-pointer px-4 py-3.5 transition-colors duration-150 hover:bg-[#f8f9f7] sm:px-5", GRID)}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={s.full_name} />
        <div className="min-w-0">
          <Link to={`/students/${s.id}`} className="block truncate font-medium text-ink outline-offset-4 group-hover:text-accent-ink">
            {s.full_name}
          </Link>
          <p className="tabular truncate text-xs text-ink-3">{s.student_code}{s.class_name && <> · {s.class_name}</>}</p>
        </div>
        <span className={cn("tabular ml-auto shrink-0 text-right text-sm font-semibold md:hidden",
          s.risk_level === "high" ? "text-high" : s.risk_level === "medium" ? "text-medium" : "text-ink-2")}>
          {s.risk_probability != null ? formatProb(s.risk_probability) : "—"}
          <span className="block text-[11px] font-normal text-ink-3">est. risk</span>
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5 pl-12 md:mt-0 md:pl-0">
        {s.top_factors.length > 0 ? s.top_factors.map((f) => (
          <span key={f} className="inline-flex h-6 items-center rounded-md bg-panel px-2 text-xs text-ink-2">{DRIVER[f] ?? f}</span>
        )) : <span className="text-xs text-ink-3">{s.risk_level ? "Nothing stands out" : "—"}</span>}
      </div>

      <div className="mt-2 flex gap-4 pl-12 text-xs text-ink-3 md:contents md:pl-0">
        <span className={cn("tabular md:text-right md:text-sm", lowAtt ? "font-medium text-high" : "md:text-ink")}>
          <span className="md:hidden">Attendance </span>{pct(s.attendance_rate)}
        </span>
        <span className={cn("tabular md:text-right md:text-sm", lowAvg ? "font-medium text-high" : "md:text-ink")}>
          <span className="md:hidden">Avg </span>{s.assessment_avg?.toFixed(1) ?? "—"}
        </span>
        <span className={cn("tabular hidden md:block md:text-right md:text-sm md:font-medium",
          s.risk_level === "high" ? "text-high" : s.risk_level === "medium" ? "text-medium" : "text-ink-2")}>
          {s.risk_probability != null ? formatProb(s.risk_probability) : "—"}
        </span>
        <span className="md:text-[13px]">
          {s.open_interventions > 0
            ? <span className="inline-flex items-center gap-1.5 text-accent-ink"><span className="size-1.5 rounded-full bg-accent" aria-hidden />{s.open_interventions} planned</span>
            : <span className="hidden text-ink-3 md:inline">None yet</span>}
        </span>
      </div>
      <ChevronRight className="hidden size-4 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-ink-2 md:block" aria-hidden />
    </li>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy aria-label="Loading students" className="panel divide-y divide-line">
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-4">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-1.5"><Skeleton className="h-3.5 w-40" /><Skeleton className="h-3 w-24" /></div>
          <Skeleton className="hidden h-6 w-48 md:block" />
          <Skeleton className="h-6 w-20" />
        </div>
      ))}
    </div>
  );
}