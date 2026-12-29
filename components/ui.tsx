import Link from "next/link";
import type { ReactNode } from "react";
import { label } from "@/lib/format";

/* ---------- class helpers (large targets: 48 px minimum, readable with gloves) ---------- */
const btnBase =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold leading-tight tracking-wide transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";
export const btn = {
  primary: `${btnBase} bg-hivis text-ink border border-hivis-deep hover:bg-hivis-deep`,
  dark: `${btnBase} bg-steel text-white border border-steel-deep hover:bg-steel-deep`,
  ghost: `${btnBase} bg-paper text-ink border border-line hover:border-ink/40 hover:bg-steel-tint/60`,
  danger: `${btnBase} bg-signal text-white border border-signal hover:bg-[#8f1b12]`,
};
export const inputCls =
  "block min-h-12 w-full rounded-lg border border-ink/30 bg-white px-3 py-2 text-base text-ink placeholder:text-ink-soft transition-colors hover:border-ink/50 focus-visible:border-steel";

/** "Hello, Maria" -> "HELLO, **MARIA**": the last word carries the weight, like site signage. */
export function SignTitle({ text }: { text: string }) {
  const i = text.trimEnd().lastIndexOf(" ");
  if (i < 0) return <>{text}</>;
  return (
    <>
      <span className="font-semibold opacity-80">{text.slice(0, i)} </span>
      <span className="font-bold">{text.slice(i + 1)}</span>
    </>
  );
}

/* ---------- layout pieces ---------- */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="brand-rule mb-3 h-1 w-10 rounded-full" aria-hidden />
        <h1 className="font-display text-[2rem] uppercase leading-[1.05] sm:text-[2.5rem]">
          <SignTitle text={title} />
        </h1>
        {subtitle ? <p className="mt-1.5 max-w-prose text-ink-soft">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

export function Card({ children, className = "", urgent = false }: { children: ReactNode; className?: string; urgent?: boolean }) {
  return (
    <section
      className={`relative overflow-hidden rounded-xl border ${urgent ? "border-signal/60" : "border-line"} bg-paper p-4 shadow-[0_1px_2px_rgb(16_38_46/0.06)] sm:p-5 ${className}`}
    >
      {urgent ? <div className="hazard-tape absolute inset-x-0 top-0 h-1.5" aria-hidden /> : null}
      {children}
    </section>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-display text-xl font-bold uppercase leading-tight tracking-wide">{children}</h2>
      {action}
    </div>
  );
}

/** Round icon marker used at the start of list rows. */
export function IconDot({ children, tone = "steel" }: { children: ReactNode; tone?: "steel" | "signal" | "go" | "wait" | "hivis" }) {
  const t = {
    steel: "bg-steel-tint text-steel",
    signal: "bg-signal-tint text-signal",
    go: "bg-go-tint text-go",
    wait: "bg-wait-tint text-wait",
    hivis: "bg-hivis text-ink",
  }[tone];
  return (
    <span className={`grid size-10 shrink-0 place-items-center rounded-full ${t} [&>svg]:size-5`} aria-hidden>
      {children}
    </span>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-ink/25 bg-paper/70 p-6 text-center">
      <p className="font-display text-xl font-bold uppercase tracking-wide">{title}</p>
      {children ? <p className="mx-auto mt-1 max-w-prose text-ink-soft">{children}</p> : null}
      {action ? <div className="mt-3 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Notice({ kind = "info", children }: { kind?: "info" | "success" | "error" | "warn"; children: ReactNode }) {
  const styles = {
    info: "border-info/40 bg-info-tint",
    success: "border-go/40 bg-go-tint",
    error: "border-signal/40 bg-signal-tint",
    warn: "border-wait/40 bg-wait-tint",
  }[kind];
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`pop-in rounded-xl border px-4 py-3 ${styles}`}>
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
      <label htmlFor={htmlFor} className="mb-1.5 block font-semibold">{text}</label>
      {children}
      {hint ? <p className="mt-1 text-sm text-ink-soft">{hint}</p> : null}
    </div>
  );
}

/* ---------- badges ---------- */
type Tone = "neutral" | "info" | "go" | "wait" | "signal" | "dark";
const tones: Record<Tone, string> = {
  neutral: "bg-concrete text-ink border-ink/20",
  info: "bg-info-tint text-[#12427a] border-info/50",
  go: "bg-go-tint text-[#0f5233] border-go/50",
  wait: "bg-wait-tint text-[#6b3e00] border-wait/50",
  signal: "bg-signal-tint text-[#7d140c] border-signal/50",
  dark: "bg-ink text-paper border-ink",
};
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-sm font-semibold ${tones[tone]}`}>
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

const equipTone = { available: "go", in_use: "info", under_maintenance: "wait", out_of_service: "signal" } as const;
export const EquipmentBadge = ({ status }: { status: keyof typeof equipTone }) => (
  <Badge tone={equipTone[status]}>{label(status)}</Badge>
);

const taskTone = { assigned: "wait", in_progress: "info", done: "go" } as const;
export const TaskBadge = ({ status }: { status: keyof typeof taskTone }) => (
  <Badge tone={taskTone[status]}>{label(status)}</Badge>
);

export function ProgressBar({ value, tone = "ink" }: { value: number; tone?: "ink" | "signal" | "go" }) {
  const fill = { ink: "bg-steel", signal: "bg-signal", go: "bg-go" }[tone];
  return (
    <div className="flex items-center gap-3">
      <div
        className="rule-track h-3.5 flex-1 overflow-hidden rounded-full"
        role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Progress"
      >
        <div className={`grow-x h-full rounded-full ${fill}`} style={{ width: `${value}%` }} />
      </div>
      <span className="w-14 text-right font-display text-2xl font-bold tabular-nums">{value}%</span>
    </div>
  );
}

export function Stat({ value, name, tone }: { value: ReactNode; name: string; tone?: "signal" | "wait" | "go" }) {
  const color = tone === "signal" ? "text-signal" : tone === "wait" ? "text-wait" : tone === "go" ? "text-go" : "";
  return (
    <div className="min-w-0 rounded-lg bg-concrete/70 px-3 py-2.5">
      <div className={`font-display text-[2rem] font-bold leading-none tabular-nums ${color}`}>{value}</div>
      <div className="mt-1 break-words text-sm leading-snug text-ink-soft">{name}</div>
    </div>
  );
}

export function LinkButton({ href, children, variant = "ghost" }: { href: string; children: ReactNode; variant?: keyof typeof btn }) {
  return <Link href={href} className={btn[variant]}>{children}</Link>;
}
