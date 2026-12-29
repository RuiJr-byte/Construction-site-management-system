import type { Metadata } from "next";
import Link from "next/link";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDate, fmtDateTime, fmtTime, todayIn, label } from "@/lib/format";
import type { Activity, AttendanceRow, Equipment, SafetyReport, Summary, TaskAssignment } from "@/lib/types";
import {
  ActivityBadge, Card, EquipmentBadge, LinkButton, PageHeader, ProgressBar,
  SafetyBadge, SectionTitle, SeverityBadge, Stat, SyncBadge, SafetyReminder, IconDot, TaskBadge,
} from "@/components/ui";
import { ArrowRight, Bell, CheckSquare, FileText, ListChecks, ScanLine, TriangleAlert, Wrench, type LucideIcon } from "lucide-react";

const sectionLink = "inline-flex min-h-11 shrink-0 whitespace-nowrap items-center gap-1 font-semibold text-steel underline-offset-4 hover:underline";

/** Big task button on the worker home: icon, title, one line of help, arrow. */
function TaskButton({ href, icon: Icon, title, help, tone }: { href: string; icon: LucideIcon; title: string; help: string; tone: "hivis" | "steel" }) {
  const look = tone === "hivis"
    ? "bg-hivis text-ink border-hivis-deep hover:bg-hivis-deep"
    : "bg-steel text-white border-steel-deep hover:bg-steel-deep";
  const dot = tone === "hivis" ? "bg-ink/10" : "bg-white/15";
  return (
    <Link href={href} className={`group flex min-h-24 items-center gap-4 rounded-xl border px-4 py-4 transition-[background-color,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:active:scale-100 ${look}`}>
      <span className={`grid size-14 shrink-0 place-items-center rounded-full ${dot}`} aria-hidden><Icon className="size-7" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[1.75rem] font-bold uppercase leading-none tracking-wide">{title}</span>
        <span className="mt-1 block font-medium leading-snug opacity-90">{help}</span>
      </span>
      <ArrowRight className="size-6 shrink-0 transition-transform duration-200 ease-out group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

/** Quick action tile on the staff home. */
function QuickAction({ href, icon: Icon, children, primary = false }: { href: string; icon: LucideIcon; children: string; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={`flex min-h-14 min-w-0 items-center gap-3 rounded-xl border px-3.5 py-2 font-semibold leading-tight transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100 ${
        primary ? "border-hivis-deep bg-hivis text-ink hover:bg-hivis-deep" : "border-line bg-paper text-ink hover:border-ink/30 hover:bg-steel-tint/50"
      }`}
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-full ${primary ? "bg-ink/10" : "bg-steel-tint text-steel"}`} aria-hidden>
        <Icon className="size-[1.15rem]" />
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </Link>
  );
}

export const metadata: Metadata = { title: "Home" };

export default async function Dashboard() {
  const ctx = await getCtx();
  const first = ctx.profile.full_name.split(" ")[0];
  return ctx.role === "worker" ? <WorkerHome name={first} /> : <StaffHome name={first} />;
}

/* ---------------- worker: short, clear, focused ---------------- */
async function WorkerHome({ name }: { name: string }) {
  const ctx = await getCtx();
  const supabase = await db();
  const tz = ctx.project.timezone;
  const [{ data: att }, { data: reports }, { data: myTasks }, { data: downEq }] = await Promise.all([
    supabase.from("attendance_view").select("*").eq("user_id", ctx.userId)
      .order("event_time", { ascending: false }).limit(1),
    supabase.from("safety_reports_view").select("*").eq("reporter_id", ctx.userId)
      .neq("status", "resolved").order("created_at", { ascending: false }).limit(3),
    supabase.from("task_assignments_view").select("*").eq("worker_id", ctx.userId)
      .neq("status", "done").order("due_date", { ascending: true, nullsFirst: false }).limit(4),
    supabase.from("equipment_view").select("id, name, asset_code, status, location")
      .in("status", ["under_maintenance", "out_of_service"]).limit(4),
  ]);
  const last = (att as AttendanceRow[] | null)?.[0];
  const today = todayIn(tz);
  const lastIsToday = last && todayIn(tz) === new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(last.event_time));
  const onSite = !!last && lastIsToday && last.event_type === "check_in";
  const tasks = (myTasks as TaskAssignment[] | null) ?? [];
  const unavailableEquipment = (downEq as Equipment[] | null) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title={`Hello, ${name}`} subtitle={ctx.project.name} />

      <div className="grid gap-3 sm:grid-cols-2">
        <TaskButton href="/attendance/scan" icon={ScanLine} tone="hivis" title={onSite ? "Check out" : "Check in"} help="Scan the site QR code" />
        <TaskButton href="/safety/new" icon={TriangleAlert} tone="steel" title="Report a hazard" help="Unsafe condition, near miss or accident" />
      </div>

      <Card>
        <SectionTitle action={<Link href="/tasks" className={sectionLink}>All my tasks</Link>}>
          Your assigned tasks
        </SectionTitle>
        {tasks.length > 0 ? (
          <ul className="divide-y divide-line">
            {tasks.map((t) => (
              <li key={t.id}>
                <Link href="/tasks" className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-concrete/70">
                  <IconDot tone="steel"><CheckSquare /></IconDot>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{t.title}</span>
                      <TaskBadge status={t.status} />
                    </span>
                    <span className="block truncate text-sm text-ink-soft">
                      {t.site_area ? `${t.site_area} · ` : ""}
                      {t.due_date ? `Due ${fmtDate(t.due_date)}` : "Open task"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft">You have no open tasks assigned right now.</p>
        )}
      </Card>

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

      {unavailableEquipment.length > 0 ? (
        <Card>
          <SectionTitle action={<Link href="/equipment" className={sectionLink}>Equipment list</Link>}>
            Unavailable equipment ({unavailableEquipment.length})
          </SectionTitle>
          <ul className="divide-y divide-line">
            {unavailableEquipment.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link href={`/equipment/${e.id}`} className="font-semibold hover:underline">
                  {e.name} ({e.asset_code}){e.location ? ` · ${e.location}` : ""}
                </Link>
                <EquipmentBadge status={e.status} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <SectionTitle action={<Link href="/safety" className={sectionLink}>All my reports</Link>}>
          Your open safety reports
        </SectionTitle>
        {(reports as SafetyReport[] | null)?.length ? (
          <ul className="divide-y divide-line">
            {(reports as SafetyReport[]).map((r) => (
              <li key={r.id}>
                <Link href={`/safety/${r.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-concrete/70">
                  <IconDot tone="wait"><TriangleAlert /></IconDot>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{r.ref} · {label(r.type)}</span>
                      <SafetyBadge status={r.status} />
                    </span>
                    <span className="block truncate text-ink-soft">{r.location}</span>
                  </span>
                </Link>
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
  await supabase.rpc("sync_deadline_notifications");

  const [{ data: sum }, { data: attention }, { data: waiting }, { data: faultedEq }] = await Promise.all([
    supabase.rpc("project_summary", { p_project: ctx.project.id }),
    supabase.from("activities_view").select("*").neq("status", "completed")
      .order("planned_end", { ascending: true, nullsFirst: false }).limit(40),
    supabase.from("safety_reports_view").select("*").in("status", ["submitted", "action_required"])
      .order("created_at", { ascending: false }).limit(6),
    supabase.from("equipment_view").select("*")
      .in("status", ["under_maintenance", "out_of_service"]).order("updated_at", { ascending: false }).limit(5),
  ]);
  const s = sum as Summary | null;
  const today = todayIn(tz);
  const flagged = ((attention as Activity[] | null) ?? [])
    .filter((a) => a.status === "delayed" || (a.planned_end && a.planned_end < today))
    .slice(0, 5);
  const reports = (waiting as SafetyReport[] | null) ?? [];
  const urgent = reports.filter((r) => r.severity === "high" || r.severity === "critical");
  const unavailableEq = (faultedEq as Equipment[] | null) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Hello, ${name}`}
        subtitle={`${ctx.project.name}${ctx.project.location ? " · " + ctx.project.location : ""}`}
      />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
        <QuickAction href="/attendance/scan" icon={ScanLine} primary>Scan QR code</QuickAction>
        <QuickAction href="/safety/new" icon={TriangleAlert}>Report a hazard</QuickAction>
        <QuickAction href="/activities" icon={ListChecks}>Update progress</QuickAction>
        <QuickAction href="/reports/new" icon={FileText}>Daily site report</QuickAction>
        <QuickAction href="/equipment" icon={Wrench}>Equipment</QuickAction>
        <QuickAction href="/notifications" icon={Bell}>Notifications</QuickAction>
      </div>

      {urgent.length > 0 ? (
        <Card urgent>
          <SectionTitle>Urgent safety reports ({urgent.length})</SectionTitle>
          <ul className="divide-y divide-line">
            {urgent.map((r) => (
              <li key={r.id}>
                <Link href={`/safety/${r.id}`} className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-signal-tint/50">
                  <IconDot tone="signal"><TriangleAlert /></IconDot>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{r.ref} · {label(r.type)} · {r.location}</span>
                      <span className="flex gap-2"><SeverityBadge severity={r.severity} /><SafetyBadge status={r.status} /></span>
                    </span>
                    <span className="block text-ink-soft">{r.description.slice(0, 120)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-ink-soft">A report stays here until a person has reviewed it and acted. Opening it does not make the area safe.</p>
        </Card>
      ) : null}

      <Card>
        <SectionTitle action={<Link href="/project" className={sectionLink}>Project details &amp; charts</Link>}>
          Overall progress
        </SectionTitle>
        <ProgressBar value={s?.progress ?? 0} />
        {s ? (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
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
          <SectionTitle action={<Link href="/activities" className={sectionLink}>All activities</Link>}>
            Delayed or past deadline
          </SectionTitle>
          {flagged.length ? (
            <ul className="divide-y divide-line">
              {flagged.map((a) => (
                <li key={a.id}>
                  <Link href={`/activities/${a.id}`} className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-concrete/70">
                    <IconDot tone={a.status === "delayed" ? "signal" : "wait"}><ListChecks /></IconDot>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">{a.name}</span>
                        <ActivityBadge status={a.status} />
                      </span>
                      <span className="block text-ink-soft">
                        Planned end {fmtDate(a.planned_end)} · {a.progress_pct}%{a.delay_reason ? ` · ${a.delay_reason}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-soft">Nothing is delayed or past its planned end.</p>
          )}
        </Card>

        <Card>
          <SectionTitle action={<Link href="/safety" className={sectionLink}>All reports</Link>}>
            Safety reports needing attention
          </SectionTitle>
          {reports.length ? (
            <ul className="divide-y divide-line">
              {reports.map((r) => (
                <li key={r.id}>
                  <Link href={`/safety/${r.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-concrete/70">
                    <IconDot tone={r.status === "action_required" ? "signal" : "wait"}><TriangleAlert /></IconDot>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">{r.ref} · {label(r.type)}</span>
                        <SafetyBadge status={r.status} />
                      </span>
                      <span className="block truncate text-ink-soft">{r.location} · {fmtDateTime(r.created_at, tz)}</span>
                    </span>
                  </Link>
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
            <SectionTitle action={<Link href="/attendance" className={sectionLink}>Daily list</Link>}>
              Attendance today
            </SectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              <Stat value={s.attendance.on_site} name="On site now" />
              <Stat value={s.attendance.present + s.attendance.late} name={`Checked in of ${s.attendance.expected}`} />
              <Stat value={s.attendance.late} name="Late" tone={s.attendance.late ? "wait" : undefined} />
              <Stat value={s.attendance.absent} name="Not checked in" tone={s.attendance.absent ? "signal" : undefined} />
            </div>
            {s.pending_corrections > 0 ? (
              <p className="mt-3">
                <Link href="/attendance/corrections" className={sectionLink}>
                  {s.pending_corrections} correction{s.pending_corrections === 1 ? "" : "s"} waiting for review
                </Link>
              </p>
            ) : null}
          </Card>

          <Card urgent={unavailableEq.some((e) => e.status === "out_of_service")}>
            <SectionTitle action={<Link href="/equipment" className={sectionLink}>All equipment</Link>}>
              Equipment status
            </SectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              <Stat value={s.equipment?.available ?? 0} name="Available" tone="go" />
              <Stat value={s.equipment?.in_use ?? 0} name="In use" />
              <Stat value={s.equipment?.under_maintenance ?? 0} name="Under maintenance" tone={s.equipment?.under_maintenance ? "wait" : undefined} />
              <Stat value={s.equipment?.out_of_service ?? 0} name="Out of service" tone={s.equipment?.out_of_service ? "signal" : undefined} />
            </div>
            {unavailableEq.length > 0 ? (
              <p className="mt-3 text-sm text-ink-soft">
                Unavailable: {unavailableEq.map((e) => e.name).join(", ")}.
              </p>
            ) : null}
          </Card>

          <Card>
            <SectionTitle action={<Link href="/safety" className={sectionLink}>Open the list</Link>}>
              Safety summary
            </SectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              <Stat value={s.safety.submitted} name="Submitted" tone={s.safety.submitted ? "wait" : undefined} />
              <Stat value={s.safety.under_review} name="Under review" />
              <Stat value={s.safety.action_required} name="Action required" tone={s.safety.action_required ? "signal" : undefined} />
              <Stat value={s.safety.resolved} name="Resolved" tone="go" />
            </div>
            <p className="mt-3 text-sm text-ink-soft">
              {s.safety.urgent_open} high or critical report{s.safety.urgent_open === 1 ? "" : "s"} still open.
            </p>
          </Card>

          <Card>
            <SectionTitle action={<Link href="/reports" className={sectionLink}>Daily reports</Link>}>
              Daily log &amp; worker tasks
            </SectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              <Stat value={s.daily_reports?.today ?? 0} name="Report logged today" tone={s.daily_reports?.today ? "go" : "wait"} />
              <Stat value={s.daily_reports?.total ?? 0} name="Total daily reports" />
              <Stat value={s.tasks?.open ?? 0} name="Open worker tasks" />
              <Stat value={s.tasks?.done ?? 0} name="Completed tasks" tone="go" />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <LinkButton href="/reports/new" variant="primary">Write daily report</LinkButton>
              <LinkButton href="/tasks">Worker tasks</LinkButton>
            </div>
          </Card>
        </div>
      ) : null}

      <SafetyReminder />
    </div>
  );
}
