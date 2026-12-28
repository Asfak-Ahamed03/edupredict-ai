import { Plus, School } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, type AdminClass, type AdminUser } from "../../api";
import { Coverage, RiskMix } from "../../components/admin";
import { EmptyState, ErrorState, Notice, Skeleton } from "../../components/feedback";
import { Button, buttonClass, FieldLabel, PageHeader } from "../../components/ui";
import { cn, useResource } from "../../lib/utils";

export default function AdminClasses() {
  const classes = useResource(() => api.admin.classes(), []);
  const users = useResource(() => api.admin.users(), []);
  const [saving, setSaving] = useState<number | null>(null);

  if (classes.error || users.error) return <ErrorState message={classes.error ?? users.error!} onRetry={() => { classes.reload(); users.reload(); }} />;
  const teachers = (users.data ?? []).filter((u) => u.role === "teacher" && u.is_active);

  async function assign(c: AdminClass, value: string) {
    setSaving(c.id);
    try {
      const updated = await api.admin.updateClass(c.id, value ? { teacher_id: Number(value) } : { clear_teacher: true });
      classes.setData((list) => list?.map((x) => (x.id === c.id ? updated : x)) ?? null);
      toast.success(updated.teacher_name ? `${updated.teacher_name} now teaches ${c.name}` : `${c.name} has no teacher`, {
        description: updated.teacher_name ? `They can now see its ${c.students} students.` : "Nobody can see its students until a teacher is assigned.",
      });
    } catch (e) {
      toast.error("Couldn't change the teacher", { description: (e as Error).message });
    } finally {
      setSaving(null);
    }
  }

  return (
    <>
      <PageHeader title="Classes" description="A teacher sees only the students in classes assigned to them. Change the teacher here and access updates straight away."
        actions={<a href="#new-class-form" onClick={(e) => { e.preventDefault(); document.getElementById("new-class-form")?.scrollIntoView({ behavior: "smooth" }); }}
          className={buttonClass("primary", "md", "lg:hidden")}><Plus className="size-4" aria-hidden />Add a class</a>} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <section aria-label="Class list" className="panel min-w-0 overflow-hidden">
          <div aria-hidden className="hidden grid-cols-[minmax(0,0.9fr)_minmax(180px,1fr)_minmax(0,1.2fr)_130px] gap-5 border-b border-line px-5 py-2.5 text-xs font-medium text-ink-3 md:grid">
            <span>Class</span><span>Teacher</span><span>Risk mix</span><span className="text-right">Support</span>
          </div>
          {!classes.data || !users.data ? (
            <div className="divide-y divide-line">{[0, 1, 2].map((i) => <div key={i} className="flex gap-4 p-5"><Skeleton className="h-10 w-32" /><Skeleton className="h-10 flex-1" /></div>)}</div>
          ) : classes.data.length === 0 ? (
            <EmptyState icon={<School />} title="No classes yet">Add a class on the right, then assign a teacher and import its student list.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {classes.data.map((c) => (
                <li key={c.id} className="grid gap-x-5 gap-y-3 px-5 py-4 md:grid-cols-[minmax(0,0.9fr)_minmax(180px,1fr)_minmax(0,1.2fr)_130px] md:items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{c.name}</p>
                    <p className="tabular text-xs text-ink-3">{c.academic_year || "No year set"}, {c.students} students</p>
                  </div>
                  <div>
                    <label htmlFor={`t-${c.id}`} className="sr-only">Teacher for {c.name}</label>
                    <select
                      id={`t-${c.id}`}
                      className={cn("field h-9 min-h-0 py-1.5", !c.teacher_id && "border-medium-line bg-medium-soft/60 text-medium")}
                      value={c.teacher_id ?? ""}
                      disabled={saving === c.id}
                      onChange={(e) => assign(c, e.target.value)}
                    >
                      <option value="">No teacher assigned</option>
                      {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                    </select>
                  </div>
                  <RiskMix c={c} />
                  <span className="md:text-right"><Coverage supported={c.high_with_support} total={c.high} /></span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <NewClassForm teachers={teachers} onCreated={(c) => classes.setData((l) => [...(l ?? []), c].sort((a, b) => a.name.localeCompare(b.name)))} />
      </div>
    </>
  );
}

function NewClassForm({ teachers, onCreated }: { teachers: AdminUser[]; onCreated: (c: AdminClass) => void }) {
  const blank = { name: "", academic_year: "2026/27", teacher_id: "" };
  const [f, setF] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (f.name.trim().length < 2) return setError("Give the class a name of at least 2 characters.");
    setBusy(true);
    setError(null);
    try {
      const c = await api.admin.createClass({ name: f.name, academic_year: f.academic_year, teacher_id: f.teacher_id ? Number(f.teacher_id) : null });
      onCreated(c);
      setF(blank);
      toast.success(`Added ${c.name}`, { description: "Import its student list from Import data." });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="new-class-form" onSubmit={submit} className="panel scroll-mt-20 space-y-4 p-5 lg:sticky lg:top-6" aria-labelledby="new-class" noValidate>
      <h2 id="new-class" className="text-base font-semibold">Add a class</h2>
      <div>
        <FieldLabel htmlFor="cname">Class name</FieldLabel>
        <input id="cname" className="field" value={f.name} placeholder="For example, IT-Y3-A" aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? "cname-err" : undefined} onChange={(e) => setF({ ...f, name: e.target.value })} />
        {error && <p id="cname-err" className="mt-1.5 text-[13px] text-high">{error}</p>}
      </div>
      <div>
        <FieldLabel htmlFor="cyear" hint="Optional">Academic year</FieldLabel>
        <input id="cyear" className="field" value={f.academic_year} onChange={(e) => setF({ ...f, academic_year: e.target.value })} />
      </div>
      <div>
        <FieldLabel htmlFor="cteacher" hint="Optional">Teacher</FieldLabel>
        <select id="cteacher" className="field" value={f.teacher_id} onChange={(e) => setF({ ...f, teacher_id: e.target.value })}>
          <option value="">Assign later</option>
          {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
        </select>
      </div>
      {teachers.length === 0 && <Notice>No active teachers yet. Add one in People first.</Notice>}
      <Button type="submit" variant="primary" loading={busy} className="w-full" icon={<Plus className="size-4" aria-hidden />}>
        {busy ? "Adding…" : "Add class"}
      </Button>
    </form>
  );
}
