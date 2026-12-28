import { ArrowRight, GraduationCap, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ApiError, apiIsUp } from "../api";
import { homeFor, useAuth } from "../auth";
import { Notice } from "../components/feedback";
import { Button, FieldLabel, Logo, RiskDot } from "../components/ui";
import { cn } from "../lib/utils";

const DEMO_PASSWORD = "Password123!";
const demo = [
  { role: "Teacher", email: "teacher@edupredict.dev", note: "2 classes", icon: UserRound },
  { role: "Admin", email: "admin@edupredict.dev", note: "Whole institution", icon: ShieldCheck },
  { role: "Student", email: "student@edupredict.dev", note: "Own progress", icon: GraduationCap },
];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErr, setFieldErr] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const waking = useWakeServer();
  if (user) return <Navigate to={homeFor(user.role)} replace />;

  async function signIn(em: string, pw: string, who: string) {
    setBusy(who);
    setError(null);
    try {
      const me = await login(em, pw);
      navigate(homeFor(me.role));
    } catch (err) {
      const creds = (err as Error).message === "Incorrect email or password";
      const status = err instanceof ApiError ? err.status : 0;
      setError(creds ? "That email and password don't match. Check both and try again."
        : status === 500 ? "The API hit an error while signing you in. Its logs show the cause (locally: the uvicorn terminal; on Vercel: the API project's Logs tab)."
        : status > 500 || status === 0 ? "Couldn't reach the API. In the backend folder run: uvicorn app.main:app --reload, then try again."
        : `Sign-in failed (${status}): ${(err as Error).message}`);
      if (creds) setFieldErr({ email: " ", password: " " });
      setBusy(null);
    }
  }

  // The button is always enabled; missing fields are explained next to the field instead.
  function submit(e: FormEvent) {
    e.preventDefault();
    const fe: typeof fieldErr = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) fe.email = email ? "Enter a full email address, like name@school.edu." : "Enter your email.";
    if (!password) fe.password = "Enter your password.";
    setFieldErr(fe);
    if (fe.email || fe.password) return setError(null);
    signIn(email, password, "form");
  }

  const invalid = (k: "email" | "password") => Boolean(fieldErr[k]) || undefined;

  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(440px,0.85fr)_minmax(0,1.15fr)]">
      {/* ---------- Form ---------- */}
      <main className="flex flex-col px-5 py-6 sm:px-10 lg:px-14 xl:px-20">
        <Logo />
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-12 lg:mx-0">
          <h1 className="text-[32px] leading-10 font-semibold tracking-[-0.025em]">Welcome back</h1>
          <p className="mt-2 text-[15px] text-ink-2">Sign in with your institution account to open your caseload.</p>

          <form onSubmit={submit} className="mt-9 space-y-5" noValidate>
            {waking && !error && (
              <div role="status" className="flex animate-enter gap-3 rounded-control border border-line bg-surface px-3.5 py-3 text-[13px] leading-5 text-ink-2 shadow-panel">
                <span aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
                <span><strong className="font-medium text-ink">Waking up the server.</strong> On the free plan the first request after a quiet spell takes a few seconds. You can sign in meanwhile.</span>
              </div>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            <div>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <input id="email" className="field h-11" type="email" autoComplete="username" value={email}
                onChange={(e) => { setEmail(e.target.value); setFieldErr((f) => ({ ...f, email: undefined })); }}
                aria-invalid={invalid("email")} aria-describedby={fieldErr.email?.trim() ? "email-err" : undefined} />
              {fieldErr.email?.trim() && <p id="email-err" className="mt-1.5 text-[13px] text-high">{fieldErr.email}</p>}
            </div>
            <div>
              <FieldLabel htmlFor="pw">Password</FieldLabel>
              <input id="pw" className="field h-11" type="password" autoComplete="current-password" value={password}
                onChange={(e) => { setPassword(e.target.value); setFieldErr((f) => ({ ...f, password: undefined })); }}
                aria-invalid={invalid("password")} aria-describedby={fieldErr.password?.trim() ? "pw-err" : undefined} />
              {fieldErr.password?.trim() && <p id="pw-err" className="mt-1.5 text-[13px] text-high">{fieldErr.password}</p>}
            </div>
            <Button type="submit" variant="primary" className="h-11 w-full text-[15px]" loading={busy === "form"} disabled={busy !== null && busy !== "form"}>
              {busy === "form" ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <div className="mt-12">
            <p className="text-[13px] font-medium text-ink">Exploring the demo?</p>
            <p className="mt-0.5 text-[13px] text-ink-3">Open it as one of these accounts. No password needed.</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {demo.map(({ role, email: em, note, icon: Icon }) => (
                <button
                  key={em}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => signIn(em, DEMO_PASSWORD, role)}
                  aria-label={`Open the demo as ${role}`}
                  className="press group flex flex-col items-start rounded-[10px] border border-line bg-surface p-3 text-left shadow-panel hover:border-line-strong hover:shadow-raised disabled:opacity-60"
                >
                  <span className="flex w-full items-center justify-between">
                    <span className="grid size-8 place-items-center rounded-full bg-panel text-ink-2 transition-colors duration-150 group-hover:bg-accent-soft group-hover:text-accent">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    {busy === role
                      ? <span className="size-3.5 animate-spin rounded-full border-2 border-line-strong border-t-accent" aria-hidden />
                      : <ArrowRight className="size-3.5 text-ink-3 opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden />}
                  </span>
                  <span className="mt-3 text-sm font-medium">{role}</span>
                  <span className="hidden text-xs text-ink-3 sm:block">{note}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="text-xs text-ink-3">Risk estimates are visible only to staff who teach the student.</p>
      </main>

      <TermStory />
    </div>
  );
}

/**
 * Pings the API as soon as the page opens, so a sleeping free-tier server starts
 * waking while the person types. Returns true while it's still waking up.
 */
function useWakeServer() {
  const [waking, setWaking] = useState(false);
  useEffect(() => {
    let alive = true;
    let retry = 0;
    let tries = 0;
    const slow = window.setTimeout(() => alive && setWaking(true), 2500);
    const ping = async () => {
      if (await apiIsUp()) {
        window.clearTimeout(slow);
        if (alive) setWaking(false);
        return;
      }
      if (!alive) return;
      setWaking(true);
      if (++tries < 30) retry = window.setTimeout(ping, 3000);
    };
    ping();
    return () => { alive = false; window.clearTimeout(slow); window.clearTimeout(retry); };
  }, []);
  return waking;
}

/* ---------------------------------------------------------------------------
 * The right side tells the product's one story with made-up data:
 * a student's risk rises through term and is flagged in week 4, long before exams.
 * ------------------------------------------------------------------------- */

const W = 600, H = 300, PAD = { l: 40, r: 16, t: 12, b: 28 };
const WEEKS = 12;
const RISK = [0.1, 0.14, 0.21, 0.31, 0.4, 0.5, 0.58, 0.64, 0.7, 0.75, 0.79, 0.82];
const REVIEW = 0.26, HIGH = 0.47, FLAG_WEEK = 4;
const x = (w: number) => PAD.l + ((w - 1) / (WEEKS - 1)) * (W - PAD.l - PAD.r);
const y = (r: number) => PAD.t + (1 - r) * (H - PAD.t - PAD.b);
const PATH = RISK.map((r, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)},${y(r).toFixed(1)}`).join(" ");

function TermStory() {
  return (
    <aside aria-label="How EduPredict works" className="relative hidden overflow-hidden border-l border-line bg-panel lg:flex lg:flex-col">
      {/* chart-paper grid */}
      <div aria-hidden className="absolute inset-0 opacity-60 [background-image:linear-gradient(var(--color-line)_1px,transparent_1px),linear-gradient(90deg,var(--color-line)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />

      <div className="relative my-auto px-10 pt-14 pb-[220px] xl:px-16 [@media(max-height:880px)]:pt-8 [@media(max-height:880px)]:pb-[200px]">
        <h2 className="max-w-[17ch] text-[40px] leading-[1.05] font-semibold tracking-[-0.035em] text-ink xl:text-[52px] [@media(max-height:880px)]:text-[36px] [@media(max-height:880px)]:xl:text-[40px]">
          Spot the slide in week 4, not after the exams.
        </h2>
        <p className="mt-5 max-w-[48ch] text-[15px] leading-6 text-ink-2 [@media(max-height:880px)]:mt-3">
          Attendance, marks and submissions become an early-warning caseload, with the reasons behind every flag.
        </p>

        <figure className="relative mt-10 max-w-[640px] rounded-[16px] border border-line bg-surface p-5 shadow-raised [@media(max-height:880px)]:mt-6 [@media(max-height:880px)]:max-w-[540px] [@media(max-height:880px)]:p-4">
          <figcaption className="mb-3 flex items-center justify-between text-[13px]">
            <span className="font-medium text-ink">Amaya P., estimated risk across term</span>
            <span className="text-xs text-ink-3">Example with made-up data</span>
          </figcaption>

          <div className="relative">
            <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img"
              aria-label="Risk rises from 10% in week 1 to 82% by week 12. It crosses the Watch line in week 4, when the student is flagged.">
              {/* bands */}
              <rect x={PAD.l} y={y(1)} width={W - PAD.l - PAD.r} height={y(HIGH) - y(1)} fill="var(--color-high-soft)" />
              <rect x={PAD.l} y={y(HIGH)} width={W - PAD.l - PAD.r} height={y(REVIEW) - y(HIGH)} fill="var(--color-medium-soft)" />
              <text x={W - PAD.r - 6} y={y(1) + 16} textAnchor="end" className="fill-high text-[11px] font-medium">Needs attention</text>
              <text x={W - PAD.r - 6} y={y(HIGH) + 15} textAnchor="end" className="fill-medium text-[11px] font-medium">Watch</text>
              {/* axes */}
              {[0, 0.5, 1].map((t) => (
                <text key={t} x={PAD.l - 8} y={y(t) + 4} textAnchor="end" className="fill-ink-3 text-[11px] tabular-nums">{t * 100}%</text>
              ))}
              {[1, 4, 8, 12].map((w) => (
                <text key={w} x={x(w)} y={H - 8} textAnchor="middle" className="fill-ink-3 text-[11px]">{w === 12 ? "Exams" : `Week ${w}`}</text>
              ))}
              <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} stroke="var(--color-line-strong)" />
              {/* flag guide */}
              <line x1={x(FLAG_WEEK)} x2={x(FLAG_WEEK)} y1={y(1)} y2={y(0)} stroke="var(--color-medium)" strokeOpacity={0.45} strokeDasharray="3 4" className="story-fade" />
              {/* the line draws itself once */}
              <path d={PATH} pathLength={1} fill="none" stroke="var(--color-ink)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="story-draw" />
              <g className="story-pop" style={{ transformOrigin: `${x(FLAG_WEEK)}px ${y(RISK[FLAG_WEEK - 1])}px` }}>
                <circle cx={x(FLAG_WEEK)} cy={y(RISK[FLAG_WEEK - 1])} r={11} fill="var(--color-medium)" fillOpacity={0.15} />
                <circle cx={x(FLAG_WEEK)} cy={y(RISK[FLAG_WEEK - 1])} r={5.5} fill="var(--color-medium-mark)" stroke="#fff" strokeWidth={2} />
              </g>
            </svg>

            {/* The flag, explained: hangs below the chart from week 4, same diverging layout as the student page */}
            <div className="story-card absolute top-[calc(100%+30px)] w-[300px] rounded-[12px] border border-line bg-surface p-4 shadow-overlay"
              style={{ left: `calc(${(x(FLAG_WEEK) / W) * 100}% - 28px)` }}>
              <span aria-hidden className="absolute -top-[7px] left-[22px] size-3 rotate-45 border-t border-l border-line bg-surface" />
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-medium-soft px-2 text-xs font-medium text-medium ring-1 ring-medium-line ring-inset">
                  <RiskDot level="medium" />Flagged in week 4
                </span>
              </div>
              <Factors />
            </div>
          </div>
        </figure>
      </div>
    </aside>
  );
}

function Factors() {
  const rows = [
    { label: "Declining scores", v: 9 },
    { label: "Low attendance", v: 7 },
    { label: "Missed assignments", v: 5 },
    { label: "On time last week", v: -3 },
  ];
  const max = 9;
  return (
    <div className="mt-3">
      <div aria-hidden className="grid grid-cols-[112px_1fr_28px] gap-2 text-[10px] font-medium text-ink-3">
        <span />
        <span className="flex justify-between"><span>← lowers</span><span>raises →</span></span>
        <span />
      </div>
      <ul className="mt-1 space-y-1.5" aria-label="What moved the estimate, in percentage points">
        {rows.map((r) => {
          const up = r.v > 0;
          const w = (Math.abs(r.v) / max) * 50;
          return (
            <li key={r.label} className="grid grid-cols-[112px_1fr_28px] items-center gap-2 text-xs">
              <span className="truncate text-ink-2">{r.label}</span>
              <span className="relative h-3">
                <span aria-hidden className="absolute inset-y-[-3px] left-1/2 w-px bg-line-strong" />
                <span aria-hidden className={cn("absolute top-1/2 h-2 -translate-y-1/2", up ? "left-1/2 rounded-r-[2px] bg-high" : "right-1/2 rounded-l-[2px] bg-accent")}
                  style={{ width: `${w}%` }} />
              </span>
              <span className={cn("tabular text-right font-medium", up ? "text-high" : "text-accent")}>{up ? "+" : "−"}{Math.abs(r.v)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}