import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDate, label, todayIn } from "@/lib/format";
import type { Activity, SafetyReport, Summary } from "@/lib/types";
import { ActivityBadge, Badge, Card, Empty, PageHeader, ProgressBar, SectionTitle, Stat, btn } from "@/components/ui";
import { DistributionCharts, PlannedVsActualCard } from "@/components/project-charts";
import { PrintButton } from "@/components/print-button";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage() {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) redirect("/dashboard");
  const supabase = await db();
  const tz = ctx.project.timezone;
  const [{ data: sum }, { data: acts }, { data: safRows }] = await Promise.all([
    supabase.rpc("project_summary", { p_project: ctx.project.id }),
    supabase.from("activities_view").select("*").order("planned_end", { ascending: true, nullsFirst: false }),
    supabase.from("safety_reports_view").select("severity, status"),
  ]);
  const s = sum as Summary | null;
  const activities = (acts as Activity[] | null) ?? [];
  const safetyReports = (safRows as Pick<SafetyReport, "severity" | "status">[] | null) ?? [];
  const today = todayIn(tz);
  const milestones = activities.filter((a) => a.is_milestone);
  const delayed = activities.filter((a) => a.status === "delayed");
  const waiting = activities.filter((a) => a.status === "pending");
  const upcoming = activities
    .filter((a) => a.status !== "completed" && a.planned_end && a.planned_end >= today)
    .slice(0, 5);
  const p = ctx.project;

  const daysLeft = p.end_date
    ? Math.round((Date.parse(p.end_date) - Date.parse(today)) / 864e5)
    : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={p.name}
        subtitle={p.location ?? undefined}
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <PrintButton label="Print / PDF report" />
            {ctx.role === "manager" ? (
              <Link href="/admin/project" className={btn.ghost}>Edit project details</Link>
            ) : null}
          </div>
        }
      />

      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone={p.status === "active" ? "go" : p.status === "on_hold" ? "wait" : "neutral"}>{label(p.status)}</Badge>
          <span className="text-ink-soft">
            {fmtDate(p.start_date)} to {fmtDate(p.end_date)}
            {daysLeft !== null ? ` · ${daysLeft >= 0 ? `${daysLeft} days left` : `${-daysLeft} days past the planned end`}` : ""}
          </span>
        </div>
        {p.description ? <p className="mb-4 max-w-prose">{p.description}</p> : null}
        <p className="mb-1 font-semibold">Overall progress</p>
        <ProgressBar value={s?.progress ?? 0} />
        <p className="mt-1 text-sm text-ink-soft">Average of all activities. It is recalculated every time progress is updated.</p>
      </Card>

      {s ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <SectionTitle action={<Link href="/activities" className="text-sm font-semibold text-steel hover:underline">All activities</Link>}>
              Activities
            </SectionTitle>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <Stat value={s.activities.total} name="Total" />
              <Stat value={s.activities.in_progress} name="In progress" />
              <Stat value={s.activities.completed} name="Completed" tone="go" />
              <Stat value={s.activities.delayed} name="Delayed" tone={s.activities.delayed ? "signal" : undefined} />
              <Stat value={s.activities.pending} name="Pending" />
              <Stat value={s.activities.overdue} name="Past planned end" tone={s.activities.overdue ? "wait" : undefined} />
            </div>
          </Card>
          <Card>
            <SectionTitle action={<Link href="/attendance" className="text-sm font-semibold text-steel hover:underline">Daily list</Link>}>
              Attendance today
            </SectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              <Stat value={s.attendance.on_site} name="On site now" />
              <Stat value={s.attendance.expected} name="Expected" />
              <Stat value={s.attendance.late} name="Late" tone={s.attendance.late ? "wait" : undefined} />
              <Stat value={s.attendance.absent} name="Not checked in" tone={s.attendance.absent ? "signal" : undefined} />
            </div>
          </Card>
          <Card>
            <SectionTitle action={<Link href="/equipment" className="text-sm font-semibold text-steel hover:underline">All equipment</Link>}>
              Equipment
            </SectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              <Stat value={s.equipment?.available ?? 0} name="Available" tone="go" />
              <Stat value={s.equipment?.in_use ?? 0} name="In use" />
              <Stat value={s.equipment?.under_maintenance ?? 0} name="Under maintenance" tone={s.equipment?.under_maintenance ? "wait" : undefined} />
              <Stat value={s.equipment?.out_of_service ?? 0} name="Out of service" tone={s.equipment?.out_of_service ? "signal" : undefined} />
            </div>
          </Card>
          <Card>
            <SectionTitle action={<Link href="/safety" className="text-sm font-semibold text-steel hover:underline">All reports</Link>}>
              Safety reports
            </SectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              <Stat value={s.safety.open} name="Open" tone={s.safety.open ? "wait" : undefined} />
              <Stat value={s.safety.urgent_open} name="High or critical" tone={s.safety.urgent_open ? "signal" : undefined} />
              <Stat value={s.safety.action_required} name="Action required" />
              <Stat value={s.safety.resolved} name="Resolved" tone="go" />
            </div>
          </Card>
        </div>
      ) : null}

      <PlannedVsActualCard activities={activities} today={today} actualOverall={s?.progress ?? 0} />

      {s ? <DistributionCharts summary={s} safetyReports={safetyReports} /> : null}

      <Card className="no-print">
        <SectionTitle>Downloadable CSV &amp; printable reports</SectionTitle>
        <p className="mb-3 text-sm text-ink-soft">
          Download structured spreadsheets for project audits or print this overview directly to PDF.
        </p>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export?type=activities" className={btn.ghost}>Activities &amp; milestones CSV</a>
          <a href={`/api/export?type=attendance&date=${today}`} className={btn.ghost}>Today&apos;s attendance CSV</a>
          <a href={`/api/export?type=attendance_month&month=${today.slice(0, 7)}`} className={btn.ghost}>Monthly attendance log CSV</a>
          <a href="/api/export?type=equipment" className={btn.ghost}>Equipment register CSV</a>
          <a href="/api/export?type=safety" className={btn.ghost}>Safety incidents CSV</a>
          <a href="/api/export?type=daily_reports" className={btn.ghost}>Daily site reports CSV</a>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <SectionTitle>Milestones</SectionTitle>
          {milestones.length ? (
            <ul className="divide-y divide-line">
              {milestones.map((a) => (
                <li key={a.id} className="py-2">
                  <Link href={`/activities/${a.id}`} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{a.name}</span><ActivityBadge status={a.status} />
                  </Link>
                  <p className="text-ink-soft">Planned end {fmtDate(a.planned_end)} · {a.progress_pct}%</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-ink-soft">No milestones are marked yet.</p>}
        </Card>
        <Card>
          <SectionTitle>Upcoming deadlines</SectionTitle>
          {upcoming.length ? (
            <ul className="divide-y divide-line">
              {upcoming.map((a) => (
                <li key={a.id} className="py-2">
                  <Link href={`/activities/${a.id}`} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{a.name}</span><span>{fmtDate(a.planned_end)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-ink-soft">No upcoming deadlines.</p>}
        </Card>
        <Card urgent={delayed.length > 0}>
          <SectionTitle>Delayed activities</SectionTitle>
          {delayed.length ? (
            <ul className="divide-y divide-line">
              {delayed.map((a) => (
                <li key={a.id} className="py-2">
                  <Link href={`/activities/${a.id}`} className="font-semibold">{a.name}</Link>
                  <p className="text-ink-soft">{a.delay_reason}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-ink-soft">No activity is delayed.</p>}
        </Card>
        <Card>
          <SectionTitle>Waiting to start</SectionTitle>
          {waiting.length ? (
            <ul className="divide-y divide-line">
              {waiting.map((a) => (
                <li key={a.id} className="py-2">
                  <Link href={`/activities/${a.id}`} className="font-semibold">{a.name}</Link>
                  <p className="text-ink-soft">Planned start {fmtDate(a.planned_start)}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-ink-soft">Nothing is waiting to start.</p>}
        </Card>
      </div>
      {activities.length === 0 ? (
        <Empty title="No activities yet" action={<Link href="/activities/new" className="font-semibold underline underline-offset-4">Add the first activity</Link>}>
          Add activities to see progress, deadlines and delays here.
        </Empty>
      ) : null}
    </div>
  );
}
