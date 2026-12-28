import { Info, RefreshCw, TriangleExclamationPoint } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { Button } from "./ui";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton", className)} />;
}

export function EmptyState({ icon, title, children, action, className }: {
  icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <div className="mb-4 grid size-11 place-items-center rounded-full bg-panel text-ink-2 ring-1 ring-line [&_svg]:size-5">{icon}</div>
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {children && <div className="mt-1.5 max-w-sm text-sm text-ink-2">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("panel flex flex-col items-center px-6 py-12 text-center", className)}>
      <div className="mb-4 grid size-11 place-items-center rounded-full bg-high-soft text-high ring-1 ring-high-line">
        <TriangleExclamationPoint className="size-5" aria-hidden />
      </div>
      <h3 className="text-[15px] font-semibold">This page couldn't load</h3>
      <p className="mt-1.5 max-w-sm text-sm text-ink-2">{message}. Check that the API server is running, then try again.</p>
      {onRetry && <Button className="mt-5" icon={<RefreshCw className="size-4" aria-hidden />} onClick={onRetry}>Try again</Button>}
    </div>
  );
}

/** Inline message. tone="info" is used for the model's limitations, "error" for form errors. */
export function Notice({ tone = "info", children, className }: { tone?: "info" | "warning" | "error"; children: ReactNode; className?: string }) {
  const styles = {
    info: "bg-panel/70 text-ink-2 border-line",
    warning: "bg-medium-soft text-[#6b4604] border-medium-line",
    error: "bg-high-soft text-high border-high-line",
  }[tone];
  const Icon = tone === "info" ? Info : TriangleExclamationPoint;
  return (
    <div role={tone === "error" ? "alert" : undefined} className={cn("flex gap-2.5 rounded-control border px-3.5 py-3 text-[13px] leading-5", styles, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
