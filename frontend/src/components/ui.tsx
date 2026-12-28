import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { RiskLevel } from "../api";
import { cn, formatProb, initials, RISK_COPY } from "../lib/utils";

/* ---------------- Buttons ---------------- */

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_2px_rgb(19_26_24/0.18)] hover:bg-accent-hover",
  secondary: "border border-line-strong bg-surface text-ink shadow-panel hover:border-[#aab1a7] hover:bg-[#fafbf9]",
  ghost: "text-ink-2 hover:bg-panel hover:text-ink",
};
const sizes: Record<Size, string> = {
  sm: "h-8 gap-1.5 px-2.5 text-[13px]",
  md: "h-10 gap-2 px-3.5 text-sm",
};

/** Shared by <Button> and router <Link>s that should look like buttons. */
export const buttonClass = (variant: Variant = "secondary", size: Size = "md", extra?: string) =>
  cn(
    "press inline-flex shrink-0 select-none items-center justify-center rounded-control font-medium whitespace-nowrap",
    "disabled:cursor-not-allowed disabled:opacity-55",
    variants[variant], sizes[size], extra,
  );

export function Button({ variant = "secondary", size = "md", loading, icon, className, children, disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode }) {
  return (
    <button className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

/* ---------------- Risk ---------------- */

const riskStyle: Record<RiskLevel, { pill: string; dot: string }> = {
  high: { pill: "bg-high-soft text-high ring-high-line", dot: "bg-high" },
  medium: { pill: "bg-medium-soft text-medium ring-medium-line", dot: "bg-medium-mark" },
  low: { pill: "bg-low-soft text-low ring-line", dot: "bg-low-mark" },
};

export function RiskDot({ level, className }: { level: RiskLevel; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", riskStyle[level].dot, className)} />;
}

export function RiskPill({ level, probability, size = "md" }: { level: RiskLevel | null; probability?: number | null; size?: "sm" | "md" }) {
  if (!level) return <span className="text-[13px] text-ink-3">Not enough data</span>;
  return (
    <span
      title={RISK_COPY[level].help}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap ring-1 ring-inset",
        size === "sm" ? "h-6 px-2 text-xs" : "h-7 px-2.5 text-[13px]",
        riskStyle[level].pill,
      )}
    >
      <RiskDot level={level} />
      {RISK_COPY[level].label}
      {probability != null && <span className="tabular font-normal opacity-75">· {formatProb(probability)}</span>}
    </span>
  );
}

/* ---------------- Identity ---------------- */

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const s = { sm: "size-7 text-[11px]", md: "size-9 text-xs", lg: "size-12 text-sm" }[size];
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full bg-panel font-semibold text-ink-2 ring-1 ring-line ring-inset", s)}>
      {initials(name)}
    </span>
  );
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 28 28" className="size-7 shrink-0" aria-hidden>
        <rect width="28" height="28" rx="7" fill="var(--color-accent)" />
        <path d="M7 18.5 11.5 14l3.5 3 6-7.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="21" cy="9.5" r="2" fill="#b9e3d3" />
      </svg>
      {!compact && <span className="text-[15px] font-semibold tracking-[-0.02em]">EduPredict</span>}
    </span>
  );
}

/* ---------------- Page structure ---------------- */

export function PageHeader({ title, description, actions, children }: {
  title: ReactNode; description?: ReactNode; actions?: ReactNode; children?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-4 sm:mb-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-ink sm:text-[28px] sm:leading-9">{title}</h1>
        {description && <div className="mt-1.5 max-w-[65ch] text-sm text-ink-2">{description}</div>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ title, description, action, id }: { title: string; description?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 id={id} className="text-base font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-ink-3">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function FieldLabel({ htmlFor, children, hint }: { htmlFor: string; children: ReactNode; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium text-ink">
      {children}
      {hint && <span className="text-xs font-normal text-ink-3">{hint}</span>}
    </label>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line-strong bg-surface px-1.5 font-sans text-[11px] leading-5 text-ink-3 shadow-[0_1px_0_var(--color-line-strong)]">
      {children}
    </kbd>
  );
}
