import type { Metadata } from "next";
import Link from "next/link";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDate, fmtDateTime, fmtTime, todayIn, label } from "@/lib/format";
import type { Activity, AttendanceRow, SafetyReport, Summary } from "@/lib/types";
import {
  ActivityBadge, Card, LinkButton, PageHeader, ProgressBar,
  SafetyBadge, SectionTitle, SeverityBadge, Stat, SyncBadge, btn, SafetyReminder,
} from "@/components/ui";

export const metadata: Metadata = { title: "Home" };

export default async function Dashboard() {
  const ctx = await getCtx();
  const first = ctx.profile.full_name.split(" ")[0];
  return ctx.role === "worker" ? <WorkerHome name={first} /> : <StaffHome name={first} />;
}

/* ---------------- worker: short, two big actions ---------------- */
async function WorkerHome({ name }: { name: string }) {
  const ctx = await getCtx();
  const supabase = await db();
  const tz = ctx.project.timezone;
  const [{ data: att }, { data: reports }] = await Promise.all([
    supabase.from("attendance_view").select("*").eq("user_id", ctx.userId)
      .order("event_time", { ascending: false }).limit(1),
    supabase.from("safety_reports_view").select("*").eq("reporter_id", ctx.userId)
      .neq("status", "resolved").order("created_at", { ascending: false }).limit(3),
  ]);
  const last = (att as AttendanceRow[] | null)?.[0];
  const today = todayIn(tz);
  const lastIsToday = last && todayIn(tz) === new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(last.event_time));
  const onSite = !!last && lastIsToday && last.event_type === "check_in";

  return (
    <div className="space-y-5">
      <PageHeader title={`Hello, ${name}`} subtitle={ctx.project.name} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/attendance/scan" className={`${btn.primary} min-h-24 flex-col text-2xl`}>
          <span className="font-display text-2xl font-bold">{onSite ? "Check out" : "Check in"}</span>
          <span className="text-base font-medium">Scan the site QR code</span>
        </Link>
        <Link href="/safety/new" className={`${btn.dark} min-h-24 flex-col`}>
          <span className="font-display text-2xl font-bold">Report a hazard</span>
          <span className="text-base font-medium">Unsafe condition, near miss or accident</span>
        </Link>
      </div>

      <Card>
        <SectionTitle>Your attendance today</SectionTitle>
        {last && lastIsToday ? (
          <div className="space-y-2">
            <p className="font-display text-2xl font-bold">
              {onSite ? "On site" : "Checked out"} <span className="text-ink-soft">· {fmtTime(last.event_time, tz)}</span>
            </p>
            <SyncBadge status={last.sync_status} />
          </div>
        ) : (
          <p className="text-ink-soft">No scan yet today ({fmtDate(today)}). Scan the site QR code when you arrive.</p>
        )}
        <div className="mt-3"><LinkButton href="/attendance">See my attendance</LinkButton></div>
      </Card>

      <Card>
        <SectionTitle action={<Link href="/safety" className="font-semibold underline underline-offset-4">All my reports</Link>}>
          Your open safety reports
        </SectionTitle>
        {(reports as SafetyReport[] | null)?.length ? (
          <ul className="divide-y-2 divide-ink/10">
            {(reports as SafetyReport[]).map((r) => (
              <li key={r.id} className="py-2">
                <Link href={`/safety/${r.id}`} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{r.ref} · {label(r.type)}</span>
                  <SafetyBadge status={r.status} />
                </Link>
                <p className="truncate text-ink-soft">{r.location}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft">You have no open reports.</p>
        )}
      </Card>
      <SafetyReminder />
    </div>
  );
}

/* ---------------- engineer / manager ---------------- */
async function StaffHome({ name }: { name: string }) {
  const ctx = await getCtx();
  const supabase = await db();
  const tz = ctx.project.timezone;
  const manager = ctx.role === "manager";
  await supabase.rpc("sync_deadline_notifications");

  const [{ data: sum }, { data: attention }, { data: waiting }] = await Promise.all([
    supabase.rpc("project_summary", { p_project: ctx.project.id }),
    supabase.from("activities_view").select("*").neq("status", "completed")
      .order("planned_end", { ascending: true, nullsFirst: false }).limit(40),
    supabase.from("safety_reports_view").select("*").in("status", ["submitted", "action_required"])
      .order("created_at", { ascending: false }).limit(6),
  ]);
  const s = sum as Summary | null;
  const today = todayIn(tz);
  const flagged = ((attention as Activity[] | null) ?? [])
    .filter((a) => a.status === "delayed" || (a.planned_end && a.planned_end < today))
    .slice(0, 5);
  const reports = (waiting as SafetyReport[] | null) ?? [];
  const urgent = reports.filter((r) => r.severity === "high" || r.severity === "critical");

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Hello, ${name}`}
        subtitle={`${ctx.project.name}${ctx.project.location ? " · " + ctx.project.location : ""}`}
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Link href="/attendance/scan" className={btn.primary}>Scan QR code</Link>
        <Link href="/safety/new" className={btn.dark}>Report a hazard</Link>
        <Link href="/activities" className={btn.ghost}>Update progress</Link>
        <Link href="/notifications" className={btn.ghost}>Notifications</Link>
      </div>

      {urgent.length > 0 ? (
        <Card urgent>
          <SectionTitle>Urgent safety reports ({urgent.length})</SectionTitle>
          <ul className="divide-y-2 divide-ink/10">
            {urgent.map((r) => (
              <li key={r.id} className="py-2">
                <Link href={`/safety/${r.id}`} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{r.ref} · {label(r.type)} · {r.location}</span>
                  <span className="flex gap-2"><SeverityBadge severity={r.severity} /><SafetyBadge status={r.status} /></span>
                </Link>
                <p className="text-ink-soft">{r.description.slice(0, 120)}</p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-ink-soft">A report stays here until a person has reviewed it and acted. Opening it does not make the area safe.</p>
        </Card>
      ) : null}

      <Card>
        <SectionTitle action={<Link href="/project" className="font-semibold underline underline-offset-4">Project details</Link>}>
          Overall progress
        </SectionTitle>
        <ProgressBar value={s?.progress ?? 0} />
        {s ? (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Stat value={s.activities.total} name="Activities" />
            <Stat value={s.activities.in_progress} name="In progress" />
            <Stat value={s.activities.completed} name="Completed" tone="go" />
            <Stat value={s.activities.delayed} name="Delayed" tone={s.activities.delayed ? "signal" : undefined} />
            <Stat value={s.activities.overdue} name="Past planned end" tone={s.activities.overdue ? "wait" : undefined} />
          </div>
        ) : null}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <SectionTitle action={<Link href="/activities" className="font-semibold underline underline-offset-4">All activities</Link>}>
            Delayed or past deadline
          </SectionTitle>
          {flagged.length ? (
            <ul className="divide-y-2 divide-ink/10">
              {flagged.map((a) => (
                <li key={a.id} className="py-2">
                  <Link href={`/activities/${a.id}`} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{a.name}</span>
                    <ActivityBadge status={a.status} />
                  </Link>
                  <p className="text-ink-soft">
                    Planned end {fmtDate(a.planned_end)} · {a.progress_pct}%{a.delay_reason ? ` · ${a.delay_reason}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-soft">Nothing is delayed or past its planned end.</p>
          )}
        </Card>

        <Card>
          <SectionTitle action={<Link href="/safety" className="font-semibold underline underline-offset-4">All reports</Link>}>
            Safety reports needing attention
          </SectionTitle>
          {reports.length ? (
            <ul className="divide-y-2 divide-ink/10">
              {reports.map((r) => (
                <li key={r.id} className="py-2">
                  <Link href={`/safety/${r.id}`} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{r.ref} · {label(r.type)}</span>
                    <SafetyBadge status={r.status} />
                  </Link>
                  <p className="truncate text-ink-soft">{r.location} · {fmtDateTime(r.created_at, tz)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-soft">No reports are waiting for review or action.</p>
          )}
        </Card>
      </div>

      {s ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <SectionTitle action={<Link href="/attendance" className="font-semibold underline underline-offset-4">Daily list</Link>}>
              Attendance today
            </SectionTitle>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat value={s.attendance.on_site} name="On site now" />
              <Stat value={s.attendance.present + s.attendance.late} name={`Checked in of ${s.attendance.expected}`} />
              <Stat value={s.attendance.late} name="Late" tone={s.attendance.late ? "wait" : undefined} />
              <Stat value={s.attendance.absent} name="Not checked in" tone={s.attendance.absent ? "signal" : undefined} />
            </div>
            {s.pending_corrections > 0 ? (
              <p className="mt-3">
                <Link href="/attendance/corrections" className="font-semibold underline underline-offset-4">
                  {s.pending_corrections} correction{s.pending_corrections === 1 ? "" : "s"} waiting for review
                </Link>
              </p>
            ) : null}
          </Card>
          {manager ? (
            <Card>
              <SectionTitle action={<Link href="/safety" className="font-semibold underline underline-offset-4">Open the list</Link>}>
                Safety summary
              </SectionTitle>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat value={s.safety.submitted} name="Submitted" tone={s.safety.submitted ? "wait" : undefined} />
                <Stat value={s.safety.under_review} name="Under review" />
                <Stat value={s.safety.action_required} name="Action required" tone={s.safety.action_required ? "signal" : undefined} />
                <Stat value={s.safety.resolved} name="Resolved" tone="go" />
              </div>
              <p className="mt-3 text-ink-soft">
                {s.safety.urgent_open} high or critical report{s.safety.urgent_open === 1 ? "" : "s"} still open.
              </p>
            </Card>
          ) : (
            <Card>
              <SectionTitle>On this site today</SectionTitle>
              <p className="text-ink-soft">
                {s.attendance.on_site} {s.attendance.on_site === 1 ? "person is" : "people are"} checked in right now.
              </p>
            </Card>
          )}
        </div>
      ) : null}

      <SafetyReminder />
    </div>
  );
}
