import {
  BookOpen, CalendarCheck, CircleCheck, Download, FileSpreadsheet, FileUp, NotebookPen, Users, X, type LucideIcon,
} from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { api, type UploadReport } from "../api";
import { Notice } from "../components/feedback";
import { Button, buttonClass, PageHeader } from "../components/ui";
import { cn } from "../lib/utils";

type Col = { name: string; required: boolean; example: string; note?: string };
type Kind = { kind: string; label: string; blurb: string; icon: LucideIcon; columns: Col[] };

const KINDS: Kind[] = [
  { kind: "students", label: "Student list", blurb: "Add or update students and their class", icon: Users, columns: [
    { name: "student_code", required: true, example: "STU-2001" },
    { name: "full_name", required: true, example: "Amaya Perera" },
    { name: "class_name", required: false, example: "CS-Y2-A", note: "Required for teachers" },
    { name: "program", required: false, example: "BSc Computer Science" },
    { name: "year_of_study", required: false, example: "2" },
    { name: "previous_gpa", required: false, example: "3.1", note: "0 to 4" },
  ] },
  { kind: "assessments", label: "Assessment marks", blurb: "One row per student per assessment", icon: NotebookPen, columns: [
    { name: "student_code", required: true, example: "STU-1024" },
    { name: "title", required: true, example: "Quiz 5", note: "Same title updates the mark" },
    { name: "score", required: true, example: "14" },
    { name: "max_score", required: false, example: "20", note: "Defaults to 100" },
    { name: "date", required: true, example: "2026-12-10" },
  ] },
  { kind: "attendance", label: "Attendance", blurb: "One row per student per session", icon: CalendarCheck, columns: [
    { name: "student_code", required: true, example: "STU-1024" },
    { name: "date", required: true, example: "2026-12-15" },
    { name: "present", required: true, example: "P", note: "P/A, yes/no or 1/0" },
  ] },
  { kind: "assignments", label: "Assignment submissions", blurb: "Whether each assignment was handed in", icon: BookOpen, columns: [
    { name: "student_code", required: true, example: "STU-1024" },
    { name: "title", required: true, example: "Assignment 7" },
    { name: "due_date", required: true, example: "2026-12-12" },
    { name: "submitted", required: true, example: "yes", note: "yes/no or 1/0" },
  ] },
];

function downloadTemplate(k: Kind) {
  const csv = `${k.columns.map((c) => c.name).join(",")}\n${k.columns.map((c) => c.example).join(",")}\n`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: `${k.kind}_template.csv` }).click();
  URL.revokeObjectURL(url);
}

const sizeLabel = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

export default function Upload() {
  const [kindId, setKindId] = useState("assessments");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [report, setReport] = useState<(UploadReport & { kind: string; file: string; rescored: boolean }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const kind = KINDS.find((k) => k.kind === kindId)!;

  function pick(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (!/\.(csv|xlsx|xls)$/i.test(f.name)) return setError("Choose a .csv or .xlsx file.");
    if (f.size > 5 * 1024 * 1024) return setError("That file is over 5 MB. Split it into smaller files.");
    setFile(f);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDrag(false);
    pick(e.dataTransfer.files?.[0]);
  }

  async function submit() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.upload(kind.kind, file);
      let rescored = false;
      if (r.rows_imported > 0 && kind.kind !== "students") { await api.runPredictions(); rescored = true; }
      setReport({ ...r, kind: kind.label, file: file.name, rescored });
      setFile(null);
      if (input.current) input.current.value = "";
      r.errors.length
        ? toast.warning(`Imported ${r.rows_imported} of ${r.rows_received} rows`, { description: `${r.errors.length} rows need fixing` })
        : toast.success(`Imported ${r.rows_imported} rows`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Import data" description="Bring in records from a spreadsheet. Valid rows are imported and every problem row is listed with its reason, so nothing is skipped silently." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <section className="panel" aria-label="Import a file">
          {/* Step 1 */}
          <fieldset className="p-5 sm:p-6">
            <legend className="float-left mb-3 w-full text-base font-semibold"><Step n={1} />What are you importing?</legend>
            <div className="clear-both grid gap-2 sm:grid-cols-2">
              {KINDS.map((k) => {
                const on = k.kind === kindId;
                return (
                  <label key={k.kind} className={cn(
                    "press flex cursor-pointer items-start gap-3 rounded-[10px] border p-3.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                    on ? "border-accent bg-accent-soft/60 shadow-[inset_0_0_0_1px_var(--color-accent)]" : "border-line hover:border-line-strong hover:bg-[#fafbf9]",
                  )}>
                    <input type="radio" name="kind" value={k.kind} checked={on} className="sr-only"
                      onChange={() => { setKindId(k.kind); setReport(null); }} />
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-md", on ? "bg-accent text-white" : "bg-panel text-ink-2")}>
                      <k.icon className="size-4" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{k.label}</span>
                      <span className="block text-xs text-ink-3">{k.blurb}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Step 2 */}
          <div className="border-t border-line p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold"><Step n={2} />Check your columns</h2>
              <button type="button" onClick={() => downloadTemplate(kind)} className={buttonClass("ghost", "sm")}>
                <Download className="size-3.5" aria-hidden />Download template
              </button>
            </div>
            <div className="overflow-x-auto rounded-control border border-line">
              <table className="w-full min-w-[460px] text-left text-[13px]">
                <thead className="bg-[#f8f9f7] text-xs text-ink-3">
                  <tr><th className="px-3 py-2 font-medium">Column</th><th className="px-3 py-2 font-medium">Example</th><th className="px-3 py-2 font-medium">Notes</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {kind.columns.map((c) => (
                    <tr key={c.name}>
                      <td className="px-3 py-2">
                        <code className="font-medium text-ink">{c.name}</code>
                        {c.required && <span className="ml-1.5 text-[11px] font-medium text-high">required</span>}
                      </td>
                      <td className="tabular px-3 py-2 text-ink-2">{c.example}</td>
                      <td className="px-3 py-2 text-ink-3">{c.note ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Step 3 */}
          <div className="border-t border-line p-5 sm:p-6">
            <h2 className="mb-3 text-base font-semibold"><Step n={3} />Choose the file</h2>
            {file ? (
              <div className="flex animate-enter items-center gap-3 rounded-[10px] border border-line bg-[#f8f9f7] p-3">
                <span className="grid size-10 place-items-center rounded-md bg-surface text-success ring-1 ring-line"><FileSpreadsheet className="size-5" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-ink-3">{sizeLabel(file.size)} · will import as {kind.label.toLowerCase()}</p>
                </div>
                <button type="button" onClick={() => { setFile(null); if (input.current) input.current.value = ""; }}
                  className="press grid size-9 place-items-center rounded-control text-ink-3 hover:bg-panel hover:text-ink" aria-label="Remove file">
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <label
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={onDrop}
                className={cn(
                  "flex cursor-pointer flex-col items-center rounded-[10px] border-[1.5px] border-dashed px-6 py-10 text-center transition-colors duration-150",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                  drag ? "border-accent bg-accent-soft/60" : "border-line-strong hover:border-[#9aa49f] hover:bg-[#fafbf9]",
                )}
              >
                <input ref={input} type="file" accept=".csv,.xlsx,.xls" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
                <span className={cn("mb-3 grid size-11 place-items-center rounded-full transition-colors duration-150", drag ? "bg-accent text-white" : "bg-panel text-ink-2")}>
                  <FileUp className="size-5" aria-hidden />
                </span>
                <span className="text-sm font-medium">{drag ? "Drop to add the file" : <>Drop a file here or <span className="text-accent underline underline-offset-2">browse</span></>}</span>
                <span className="mt-1 text-xs text-ink-3">CSV or Excel, up to 5 MB</span>
              </label>
            )}
            {error && <Notice tone="error" className="mt-3">{error}</Notice>}
            <div className="mt-5 flex justify-end">
              <Button variant="primary" disabled={!file} loading={busy} onClick={submit} className="w-full sm:w-auto">
                {busy ? "Importing…" : `Import ${kind.label.toLowerCase()}`}
              </Button>
            </div>
          </div>
        </section>

        <ReportPanel report={report} />
      </div>
    </>
  );
}

function Step({ n }: { n: number }) {
  return <span aria-hidden className="tabular mr-2.5 inline-grid size-6 place-items-center rounded-full bg-ink text-xs font-semibold text-white align-[1px]">{n}</span>;
}

function ReportPanel({ report }: { report: (UploadReport & { kind: string; file: string; rescored: boolean }) | null }) {
  if (!report) {
    return (
      <aside className="panel p-5 sm:p-6">
        <h2 className="text-base font-semibold">Import report</h2>
        <p className="mt-1 text-sm text-ink-2">After you import, you'll see how many rows went in and exactly which rows need fixing.</p>
        <ul className="mt-5 space-y-3 text-[13px] text-ink-2">
          {["Re-uploading the same assessment or date updates it instead of duplicating it.",
            "Risk estimates refresh automatically after marks, attendance or assignments.",
            "Teachers can only import students in classes they teach."].map((t) => (
            <li key={t} className="flex gap-2.5"><CircleCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />{t}</li>
          ))}
        </ul>
      </aside>
    );
  }
  const clean = report.errors.length === 0;
  return (
    <aside className="panel animate-enter overflow-hidden" aria-live="polite">
      <div className="p-5 sm:p-6">
        <h2 className="text-base font-semibold">Import report</h2>
        <p className="mt-0.5 truncate text-xs text-ink-3">{report.kind} · {report.file}</p>
        <dl className="mt-5 grid grid-cols-3 divide-x divide-line rounded-control border border-line">
          {[["Rows", report.rows_received, "text-ink"], ["Imported", report.rows_imported, "text-success"], ["Problems", report.errors.length, clean ? "text-ink" : "text-high"]].map(([l, v, c]) => (
            <div key={l as string} className="px-3 py-3">
              <dt className="text-xs text-ink-3">{l}</dt>
              <dd className={cn("tabular text-xl font-semibold", c as string)}>{v}</dd>
            </div>
          ))}
        </dl>
        {report.students_created > 0 && <p className="mt-3 text-[13px] text-ink-2">{report.students_created} new students created.</p>}
        {report.rescored && (
          <p className="mt-3 flex items-center gap-2 text-[13px] text-ink-2">
            <CircleCheck className="size-4 text-success" aria-hidden />Risk estimates refreshed. <Link to="/dashboard" className="font-medium text-accent underline-offset-2 hover:underline">Open caseload</Link>
          </p>
        )}
      </div>
      {!clean && (
        <div className="border-t border-line">
          <p className="bg-high-soft px-5 py-2.5 text-[13px] font-medium text-high sm:px-6">Fix these rows in your file and import it again</p>
          <ul className="max-h-80 divide-y divide-line overflow-y-auto">
            {report.errors.map((e) => {
              const m = e.match(/^Row (\d+): (.*)$/);
              return (
                <li key={e} className="flex gap-3 px-5 py-2.5 text-[13px] sm:px-6">
                  <span className="tabular w-14 shrink-0 font-medium text-ink">{m ? `Row ${m[1]}` : "File"}</span>
                  <span className="text-ink-2">{m ? m[2] : e}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </aside>
  );
}
