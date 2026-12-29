import Link from "next/link";
import { fmtDate } from "@/lib/format";
import type { Activity, SafetyReport, Summary } from "@/lib/types";
import { ActivityBadge, Badge, Card, SectionTitle } from "@/components/ui";

/** Expected progress % for an activity on `today` ('YYYY-MM-DD') based on its planned schedule. */
export function plannedPctOn(a: Pick<Activity, "planned_start" | "planned_end">, today: string): number | null {
  if (!a.planned_start || !a.planned_end) return null;
  const start = Date.parse(a.planned_start);
  const end = Date.parse(a.planned_end);
  const now = Date.parse(today);
  if (Number.isNaN(start) || Number.isNaN(end) || Number.isNaN(now)) return null;
  if (now <= start) return 0;
  if (now >= end) return 100;
  const span = Math.max(1, end - start);
  return Math.round(((now - start) / span) * 100);
}

export function PlannedVsActualCard({
  activities,
  today,
  actualOverall,
}: {
  activities: Activity[];
  today: string;
  actualOverall: number;
}) {
  const scheduled = activities
    .map((a) => ({ activity: a, planned: plannedPctOn(a, today) }))
    .filter((x): x is { activity: Activity; planned: number } => x.planned !== null);

  const plannedOverall = scheduled.length
    ? Math.round(scheduled.reduce((acc, x) => acc + x.planned, 0) / scheduled.length)
    : 0;
  const delta = actualOverall - plannedOverall;
  const deltaTone = delta >= 0 ? "go" : delta >= -10 ? "wait" : "signal";
  const deltaText =
    delta > 2
      ? `+${delta}% ahead of plan`
      : delta >= -2
        ? "On schedule"
        : `${delta}% behind plan`;

  return (
    <Card>
      <SectionTitle action={<Badge tone={deltaTone}>{deltaText}</Badge>}>
        Planned vs. actual progress
      </SectionTitle>
      <p className="mb-4 text-sm text-ink-soft">
        Compares time elapsed between each activity&apos;s planned start and end dates against recorded site progress.
      </p>

      <div className="mb-5 grid gap-3 rounded-xl bg-concrete/70 p-3.5 sm:grid-cols-2">
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-ink-soft">Planned by today ({fmtDate(today)})</span>
            <span className="font-display text-2xl font-bold tabular-nums">{plannedOverall}%</span>
          </div>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-paper">
            <div className="h-full rounded-full bg-ink/45" style={{ width: `${plannedOverall}%` }} />
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-ink-soft">Actual recorded progress</span>
            <span className="font-display text-2xl font-bold tabular-nums text-steel">{actualOverall}%</span>
          </div>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-paper">
            <div className="h-full rounded-full bg-steel" style={{ width: `${actualOverall}%` }} />
          </div>
        </div>
      </div>

      {activities.length > 0 ? (
        <ul className="space-y-3.5">
          {activities.map((a) => {
            const planned = plannedPctOn(a, today) ?? 0;
            const behind = a.status !== "completed" && a.progress_pct + 10 < planned;
            const fill =
              a.status === "delayed" || behind
                ? "bg-signal"
                : a.status === "completed"
                  ? "bg-go"
                  : "bg-steel";
            return (
              <li key={a.id} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/activities/${a.id}`} className="font-semibold underline-offset-4 hover:underline">
                    {a.name}
                    {a.is_milestone ? <span className="ml-1.5 text-xs font-bold uppercase text-steel">★ Milestone</span> : null}
                  </Link>
                  <div className="flex items-center gap-2 text-sm tabular-nums">
                    <span className="text-ink-soft">Plan {planned}%</span>
                    <span className="font-bold">Actual {a.progress_pct}%</span>
                    <ActivityBadge status={a.status} />
                  </div>
                </div>
                <div className="relative h-3.5 overflow-hidden rounded-full bg-concrete" aria-hidden>
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-ink/20"
                    style={{ width: `${planned}%` }}
                    title={`Planned ${planned}%`}
                  />
                  <div
                    className={`relative h-full rounded-full ${fill}`}
                    style={{ width: `${a.progress_pct}%` }}
                    title={`Actual ${a.progress_pct}%`}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-ink-soft">No activities scheduled yet.</p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-3 text-xs font-semibold text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-sm bg-ink/25" /> Planned % by today
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-sm bg-steel" /> Actual on track
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-sm bg-go" /> Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-sm bg-signal" /> Delayed / behind plan
        </span>
      </div>
    </Card>
  );
}

export function DistributionCharts({
  summary,
  safetyReports,
}: {
  summary: Summary;
  safetyReports: Pick<SafetyReport, "severity" | "status">[];
}) {
  const eq = summary.equipment ?? { total: 0, available: 0, in_use: 0, under_maintenance: 0, out_of_service: 0 };
  const sevCounts = {
    critical: safetyReports.filter((r) => r.severity === "critical").length,
    high: safetyReports.filter((r) => r.severity === "high").length,
    medium: safetyReports.filter((r) => r.severity === "medium").length,
    low: safetyReports.filter((r) => r.severity === "low").length,
  };
  const maxSev = Math.max(1, ...Object.values(sevCounts));

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <SectionTitle action={<Link href="/equipment" className="text-sm font-semibold text-steel hover:underline">Open equipment</Link>}>
          Equipment availability
        </SectionTitle>
        {eq.total === 0 ? (
          <p className="text-ink-soft">No equipment registered yet.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex h-5 overflow-hidden rounded-full bg-concrete" aria-label="Equipment status breakdown">
              {eq.available > 0 ? <div className="bg-go" style={{ width: `${(eq.available / eq.total) * 100}%` }} title={`Available: ${eq.available}`} /> : null}
              {eq.in_use > 0 ? <div className="bg-steel" style={{ width: `${(eq.in_use / eq.total) * 100}%` }} title={`In use: ${eq.in_use}`} /> : null}
              {eq.under_maintenance > 0 ? <div className="bg-hivis" style={{ width: `${(eq.under_maintenance / eq.total) * 100}%` }} title={`Maintenance: ${eq.under_maintenance}`} /> : null}
              {eq.out_of_service > 0 ? <div className="bg-signal" style={{ width: `${(eq.out_of_service / eq.total) * 100}%` }} title={`Out of service: ${eq.out_of_service}`} /> : null}
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-concrete/60 px-3 py-2">
                <dt className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-go" /> Available</dt>
                <dd className="font-bold tabular-nums">{eq.available}</dd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-concrete/60 px-3 py-2">
                <dt className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-steel" /> In use</dt>
                <dd className="font-bold tabular-nums">{eq.in_use}</dd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-concrete/60 px-3 py-2">
                <dt className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-hivis" /> Maintenance</dt>
                <dd className="font-bold tabular-nums">{eq.under_maintenance}</dd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-concrete/60 px-3 py-2">
                <dt className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-signal" /> Out of service</dt>
                <dd className="font-bold tabular-nums">{eq.out_of_service}</dd>
              </div>
            </dl>
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle action={<Link href="/safety" className="text-sm font-semibold text-steel hover:underline">Open safety</Link>}>
          Safety incidents by severity
        </SectionTitle>
        {safetyReports.length === 0 ? (
          <p className="text-ink-soft">No safety incidents reported on this project.</p>
        ) : (
          <div className="space-y-2.5">
            {(
              [
                ["Critical", sevCounts.critical, "bg-ink"],
                ["High", sevCounts.high, "bg-signal"],
                ["Medium", sevCounts.medium, "bg-hivis"],
                ["Low", sevCounts.low, "bg-steel"],
              ] as const
            ).map(([name, val, bar]) => (
              <div key={name} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-3 text-sm">
                <span className="font-semibold">{name}</span>
                <div className="h-3 overflow-hidden rounded-full bg-concrete">
                  <div className={`h-full rounded-full ${bar}`} style={{ width: `${(val / maxSev) * 100}%` }} />
                </div>
                <span className="text-right font-bold tabular-nums">{val}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
