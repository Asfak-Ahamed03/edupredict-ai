import { Dices, Search, SearchX, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, type AdminUser, type Role } from "../../api";
import { useAuth } from "../../auth";
import { EmptyState, ErrorState, Notice, Skeleton } from "../../components/feedback";
import { Avatar, Button, buttonClass, FieldLabel, PageHeader } from "../../components/ui";
import { cn, useResource } from "../../lib/utils";

const ROLE_LABEL: Record<Role, string> = { admin: "Admin", teacher: "Teacher", student: "Student" };
const ROLE_STYLE: Record<Role, string> = {
  admin: "bg-ink text-white",
  teacher: "bg-accent-soft text-accent-ink",
  student: "bg-panel text-ink-2",
};

export default function AdminPeople() {
  const users = useResource(() => api.admin.users(), []);
  const [role, setRole] = useState<Role | "all">("all");
  const [q, setQ] = useState("");

  const list = users.data ?? [];
  const counts = useMemo(() => ({
    all: list.length, teacher: list.filter((u) => u.role === "teacher").length,
    student: list.filter((u) => u.role === "student").length, admin: list.filter((u) => u.role === "admin").length,
  }), [list]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return list.filter((u) => (role === "all" || u.role === role) &&
      (!s || u.full_name.toLowerCase().includes(s) || u.email.includes(s) || (u.student_code ?? "").toLowerCase().includes(s)));
  }, [list, role, q]);

  if (users.error) return <ErrorState message={users.error} onRetry={users.reload} />;
  const replace = (u: AdminUser) => users.setData((l) => l?.map((x) => (x.id === u.id ? u : x)) ?? null);

  return (
    <>
      <PageHeader title="People" description="Accounts for staff and students. There's no public sign-up: every account is created here."
        actions={<a href="#new-person-form" onClick={(e) => { e.preventDefault(); document.getElementById("new-person-form")?.scrollIntoView({ behavior: "smooth" }); }}
          className={buttonClass("primary", "md", "lg:hidden")}><UserPlus className="size-4" aria-hidden />Add a person</a>} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section aria-label="Accounts" className="min-w-0">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
              <input type="search" className="field pl-9" placeholder="Find by name, email or code" aria-label="Find a person"
                value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div role="group" aria-label="Filter by role" className="flex gap-1 overflow-x-auto">
              {(["all", "teacher", "student", "admin"] as const).map((r) => (
                <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}
                  className={cn("press h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium",
                    role === r ? "bg-ink text-white" : "text-ink-2 ring-1 ring-line ring-inset hover:bg-panel hover:text-ink")}>
                  {r === "all" ? "Everyone" : `${ROLE_LABEL[r]}s`}<span className={cn("tabular ml-1.5", role === r ? "text-white/70" : "text-ink-3")}>{counts[r]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="panel overflow-hidden">
            {!users.data ? (
              <div className="divide-y divide-line">{[0, 1, 2, 3].map((i) => <div key={i} className="flex items-center gap-3 p-4"><Skeleton className="size-9 rounded-full" /><Skeleton className="h-4 w-52" /></div>)}</div>
            ) : shown.length === 0 ? (
              <EmptyState icon={<SearchX />} title="Nobody matches" action={<Button onClick={() => { setQ(""); setRole("all"); }}>Clear filters</Button>}>
                Try part of a name or email address.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {shown.map((u) => <PersonRow key={u.id} u={u} onChange={replace} />)}
              </ul>
            )}
          </div>
        </section>

        <NewPersonForm onCreated={(u) => users.setData((l) => [...(l ?? []), u])} />
      </div>
    </>
  );
}

function PersonRow({ u, onChange }: { u: AdminUser; onChange: (u: AdminUser) => void }) {
  const { user: me } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const isMe = me?.id === u.id;

  // Deactivation is a two-step press instead of a modal; it disarms itself after 4 s.
  useEffect(() => {
    if (!confirming) return;
    const t = window.setTimeout(() => setConfirming(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirming]);

  async function toggle() {
    if (u.is_active && !confirming) return setConfirming(true);
    setBusy(true);
    try {
      const updated = await api.admin.updateUser(u.id, { is_active: !u.is_active });
      onChange(updated);
      toast.success(updated.is_active ? `${u.full_name} can sign in again` : `${u.full_name} can no longer sign in`);
    } catch (e) {
      toast.error("Couldn't update the account", { description: (e as Error).message });
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  const detail = u.role === "teacher" ? (u.classes.length ? u.classes.join(", ") : "No classes assigned")
    : u.role === "student" ? (u.student_code ?? "Not linked to a record") : "Full access";

  return (
    <li className={cn("grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:grid-cols-[minmax(0,1.5fr)_90px_minmax(0,1fr)_150px] sm:px-5", !u.is_active && "bg-[#fafbf9]")}>
      <div className="flex min-w-0 items-center gap-3">
        <span className={cn(!u.is_active && "opacity-50")}><Avatar name={u.full_name} /></span>
        <div className="min-w-0">
          <p className={cn("truncate text-sm font-medium", !u.is_active && "text-ink-3")}>
            {u.full_name}{isMe && <span className="ml-1.5 text-xs font-normal text-ink-3">(you)</span>}
          </p>
          <p className="truncate text-xs text-ink-3">{u.email}</p>
        </div>
      </div>
      <span className={cn("justify-self-end rounded-full px-2 py-0.5 text-xs font-medium sm:justify-self-start", ROLE_STYLE[u.role])}>{ROLE_LABEL[u.role]}</span>
      <p className={cn("tabular truncate text-[13px] max-sm:pl-12", u.role === "teacher" && !u.classes.length ? "text-medium" : "text-ink-2")}>{detail}</p>
      <div className="flex items-center justify-end gap-2">
        {!u.is_active && <span className="text-xs text-ink-3">Deactivated</span>}
        {!isMe && (
          <Button size="sm" variant={confirming ? "primary" : "ghost"} loading={busy} onClick={toggle}
            className={cn(confirming && "!bg-high hover:!bg-[#962c17]")}>
            {u.is_active ? (confirming ? "Confirm" : "Deactivate") : "Reactivate"}
          </Button>
        )}
      </div>
    </li>
  );
}

function tempPassword() {
  const words = ["River", "Maple", "Copper", "Lantern", "Harbor", "Cedar", "Pebble", "Orbit"];
  const pick = () => words[Math.floor(Math.random() * words.length)];
  return `${pick()}-${pick()}-${Math.floor(100 + Math.random() * 900)}`;
}

function NewPersonForm({ onCreated }: { onCreated: (u: AdminUser) => void }) {
  const blank = { role: "teacher" as Role, full_name: "", email: "", password: "", student_code: "" };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof blank | "form", string>>>({});
  const [busy, setBusy] = useState(false);

  function validate() {
    const e: typeof errors = {};
    if (f.full_name.trim().length < 2) e.full_name = "Enter their full name.";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = "Enter a valid email address.";
    if (f.password.length < 8) e.password = "Use at least 8 characters, or generate one.";
    if (f.role === "student" && !f.student_code.trim()) e.student_code = "Enter the student code to link this login to.";
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const u = await api.admin.createUser({ ...f, student_code: f.role === "student" ? f.student_code.trim() : undefined });
      onCreated(u);
      toast.success(`Account created for ${u.full_name}`, { description: `Share the temporary password with them: ${f.password}` });
      setF({ ...blank, role: f.role });
      setErrors({});
    } catch (err) {
      const m = (err as Error).message;
      // Put the server's error next to the field it's about
      setErrors(/email/i.test(m) ? { email: m } : /student|code|login/i.test(m) ? { student_code: m } : { form: m });
    } finally {
      setBusy(false);
    }
  }

  const field = (k: "full_name" | "email" | "password" | "student_code") => ({
    "aria-invalid": Boolean(errors[k]) || undefined,
    "aria-describedby": errors[k] ? `${k}-err` : undefined,
  });
  const Err = ({ k }: { k: keyof typeof errors }) => errors[k] ? <p id={`${k}-err`} className="mt-1.5 text-[13px] text-high">{errors[k]}</p> : null;

  return (
    <form id="new-person-form" onSubmit={submit} className="panel scroll-mt-20 space-y-4 p-5 lg:sticky lg:top-6" aria-labelledby="new-person" noValidate>
      <h2 id="new-person" className="text-base font-semibold">Add a person</h2>
      {errors.form && <Notice tone="error">{errors.form}</Notice>}

      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium">Role</legend>
        <div className="grid grid-cols-3 gap-1 rounded-control bg-panel p-1">
          {(["teacher", "student", "admin"] as const).map((r) => (
            <label key={r} className={cn("press cursor-pointer rounded-md py-1.5 text-center text-[13px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
              f.role === r ? "bg-surface text-ink shadow-panel" : "text-ink-2 hover:text-ink")}>
              <input type="radio" name="role" value={r} checked={f.role === r} className="sr-only" onChange={() => setF({ ...f, role: r })} />
              {ROLE_LABEL[r]}
            </label>
          ))}
        </div>
      </fieldset>

      {f.role === "student" && (
        <div className="animate-enter">
          <FieldLabel htmlFor="scode">Student code</FieldLabel>
          <input id="scode" className="field tabular" placeholder="STU-1024" value={f.student_code} {...field("student_code")}
            onChange={(e) => setF({ ...f, student_code: e.target.value })} />
          <Err k="student_code" />
        </div>
      )}
      <div>
        <FieldLabel htmlFor="pname">Full name</FieldLabel>
        <input id="pname" className="field" autoComplete="off" value={f.full_name} {...field("full_name")} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
        <Err k="full_name" />
      </div>
      <div>
        <FieldLabel htmlFor="pemail">Email</FieldLabel>
        <input id="pemail" type="email" className="field" autoComplete="off" value={f.email} {...field("email")} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Err k="email" />
      </div>
      <div>
        <FieldLabel htmlFor="ppw" hint="They can share it once">Temporary password</FieldLabel>
        <div className="flex gap-2">
          <input id="ppw" className="field tabular" autoComplete="new-password" value={f.password} {...field("password")} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <Button type="button" aria-label="Generate a password" title="Generate a password" className="w-10 px-0"
            onClick={() => setF({ ...f, password: tempPassword() })} icon={<Dices className="size-4" aria-hidden />} />
        </div>
        <Err k="password" />
      </div>
      <Button type="submit" variant="primary" loading={busy} className="w-full" icon={<UserPlus className="size-4" aria-hidden />}>
        {busy ? "Creating…" : `Create ${ROLE_LABEL[f.role].toLowerCase()} account`}
      </Button>
    </form>
  );
}
