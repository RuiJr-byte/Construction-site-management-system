import Link from "next/link";
import type { ReactNode } from "react";
import { label } from "@/lib/format";

/* ---------- class helpers (large targets: 48 px minimum, readable with gloves) ---------- */
const btnBase =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 text-base font-semibold leading-tight tracking-wide transition-colors disabled:cursor-not-allowed disabled:opacity-50";
export const btn = {
  primary: `${btnBase} bg-hivis text-white hover:bg-hivis-deep border border-hivis-deep`,
  dark: `${btnBase} bg-ink text-white hover:bg-ink-soft border border-ink`,
  ghost: `${btnBase} bg-paper text-ink border border-line hover:bg-concrete`,
  danger: `${btnBase} bg-signal text-white border border-signal hover:bg-[#8f1b12]`,
};
export const inputCls =
  "block min-h-12 w-full rounded-md border border-ink/40 bg-white px-3 py-2 text-base text-ink placeholder:text-ink-soft/70";

/* ---------- layout pieces ---------- */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 rounded-lg border border-line bg-paper px-4 py-3 shadow-sm">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1.5 max-w-prose text-ink-soft">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

export function Card({ children, className = "", urgent = false }: { children: ReactNode; className?: string; urgent?: boolean }) {
  return (
    <section className={`relative overflow-hidden rounded-lg border ${urgent ? "border-signal" : "border-line"} bg-paper p-4 shadow-sm sm:p-5 ${className}`}>
      {urgent ? <div className="hazard-tape absolute inset-x-0 top-0 h-1.5" aria-hidden /> : null}
      {children}
    </section>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-display text-lg font-bold leading-tight">{children}</h2>
      {action}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-ink/30 bg-paper p-6 text-center">
      <p className="font-display text-lg font-bold">{title}</p>
      {children ? <p className="mx-auto mt-1 max-w-prose text-ink-soft">{children}</p> : null}
      {action ? <div className="mt-3 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Notice({ kind = "info", children }: { kind?: "info" | "success" | "error" | "warn"; children: ReactNode }) {
  const styles = {
    info: "border-info bg-info-tint",
    success: "border-go bg-go-tint",
    error: "border-signal bg-signal-tint",
    warn: "border-wait bg-wait-tint",
  }[kind];
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`rounded-md border-l-4 px-4 py-3 ${styles}`}>
      {children}
    </div>
  );
}

/** Shown on every safety screen: the app records hazards, it never makes anywhere safe. */
export function SafetyReminder() {
  return (
    <Notice kind="warn">
      <strong>Reporting a hazard does not make the area safe.</strong> Keep clear of the danger, follow site
      procedures and warn others nearby. In an emergency use your site emergency procedure or call emergency
      services. This app does not replace inspections or professional judgement.
    </Notice>
  );
}

export function Field({
  label: text, hint, htmlFor, children,
}: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block font-semibold">{text}</label>
      {children}
      {hint ? <p className="mt-1 text-sm text-ink-soft">{hint}</p> : null}
    </div>
  );
}

/* ---------- badges ---------- */
type Tone = "neutral" | "info" | "go" | "wait" | "signal" | "dark";
const tones: Record<Tone, string> = {
  neutral: "bg-concrete text-ink border-ink/30",
  info: "bg-info-tint text-[#12427a] border-info/50",
  go: "bg-go-tint text-[#0f5233] border-go/50",
  wait: "bg-wait-tint text-[#6b3e00] border-wait/50",
  signal: "bg-signal-tint text-[#7d140c] border-signal/50",
  dark: "bg-ink text-paper border-ink",
};
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-sm font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

const activityTone = { pending: "neutral", in_progress: "info", delayed: "signal", completed: "go" } as const;
export const ActivityBadge = ({ status }: { status: keyof typeof activityTone }) => (
  <Badge tone={activityTone[status]}>{label(status)}</Badge>
);

const safetyTone = { submitted: "wait", under_review: "info", action_required: "signal", resolved: "go" } as const;
export const SafetyBadge = ({ status }: { status: keyof typeof safetyTone }) => (
  <Badge tone={safetyTone[status]}>{label(status)}</Badge>
);

const sevTone = { low: "neutral", medium: "wait", high: "signal", critical: "dark" } as const;
export const SeverityBadge = ({ severity }: { severity: keyof typeof sevTone }) => (
  <Badge tone={sevTone[severity]}>{label(severity)} severity</Badge>
);

/** Never says "confirmed" unless the server has confirmed (synchronized). */
const syncText = { saved: "Saved on this device", pending: "Pending - not confirmed yet", synchronized: "Synchronized" } as const;
const syncTone = { saved: "neutral", pending: "wait", synchronized: "go" } as const;
export const SyncBadge = ({ status }: { status: keyof typeof syncText }) => (
  <Badge tone={syncTone[status]}>{syncText[status]}</Badge>
);

const attTone = { present: "go", late: "wait", absent: "signal" } as const;
export const AttendanceBadge = ({ status }: { status: keyof typeof attTone }) => (
  <Badge tone={attTone[status]}>{label(status)}</Badge>
);

export function ProgressBar({ value, tone = "ink" }: { value: number; tone?: "ink" | "signal" | "go" }) {
  const fill = { ink: "bg-ink", signal: "bg-signal", go: "bg-go" }[tone];
  return (
    <div className="flex items-center gap-3">
      <div
        className="rule-track h-4 flex-1 overflow-hidden rounded-sm border-2 border-ink"
        role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Progress"
      >
        <div className={`h-full ${fill}`} style={{ width: `${value}%` }} />
      </div>
      <span className="w-12 text-right font-display text-xl font-bold tabular-nums">{value}%</span>
    </div>
  );
}

export function Stat({ value, name, tone }: { value: ReactNode; name: string; tone?: "signal" | "wait" | "go" }) {
  const color = tone === "signal" ? "text-signal" : tone === "wait" ? "text-wait" : tone === "go" ? "text-go" : "";
  return (
    <div className="rounded-md border-2 border-ink/15 bg-white px-3 py-2">
      <div className={`font-display text-3xl font-bold leading-none tabular-nums ${color}`}>{value}</div>
      <div className="mt-1 text-sm text-ink-soft">{name}</div>
    </div>
  );
}

export function LinkButton({ href, children, variant = "ghost" }: { href: string; children: ReactNode; variant?: keyof typeof btn }) {
  return <Link href={href} className={btn[variant]}>{children}</Link>;
}
