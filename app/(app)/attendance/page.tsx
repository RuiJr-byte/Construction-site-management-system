import type { Metadata } from "next";
import Link from "next/link";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDay, fmtTime, label, todayIn } from "@/lib/format";
import { CorrectionList } from "@/components/correction-list";
import type { AttendanceRow, Correction, DailyRow } from "@/lib/types";
import {
  AttendanceBadge, Badge, Card, Empty, LinkButton, PageHeader, SectionTitle, Stat, SyncBadge, btn, inputCls,
} from "@/components/ui";

export const metadata: Metadata = { title: "Attendance" };

type SP = Promise<{ date?: string; q?: string; status?: string }>;

export default async function AttendancePage({ searchParams }: { searchParams: SP }) {
  const ctx = await getCtx();
  return isStaff(ctx.role) ? <StaffView searchParams={searchParams} /> : <WorkerView />;
}

/* ---------------- worker: own history ---------------- */
async function WorkerView() {
  const ctx = await getCtx();
  const tz = ctx.project.timezone;
  const supabase = await db();
  const [{ data: att }, { data: cor }] = await Promise.all([
    supabase.from("attendance_view").select("*").eq("user_id", ctx.userId).order("event_time", { ascending: false }).limit(60),
    supabase.from("corrections_view").select("*").eq("subject_user_id", ctx.userId).order("created_at", { ascending: false }).limit(10),
  ]);
  const rows = (att as AttendanceRow[] | null) ?? [];
  const corrections = (cor as Correction[] | null) ?? [];

  const byDay = new Map<string, AttendanceRow[]>();
  for (const r of rows) {
    const d = fmtDay(r.event_time, tz);
    byDay.set(d, [...(byDay.get(d) ?? []), r]);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="My attendance"
        subtitle="Every scan you made, with the time the server recorded."
        actions={<>
          <LinkButton href="/attendance/scan" variant="primary">Scan QR code</LinkButton>
          <LinkButton href="/attendance/correct">Request a correction</LinkButton>
        </>}
      />
      {rows.length === 0 ? (
        <Empty title="No scans yet" action={<LinkButton href="/attendance/scan" variant="primary">Scan the site QR code</LinkButton>}>
          When you check in or out, the record appears here.
        </Empty>
      ) : (
        [...byDay.entries()].map(([day, list]) => (
          <Card key={day}>
            <SectionTitle>{day}</SectionTitle>
            <ul className="divide-y divide-line">
              {list.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="font-semibold">
                    {r.event_type === "check_in" ? "Checked in" : "Checked out"} · {fmtTime(r.event_time, tz)}
                    {r.source === "correction" ? <> <Badge tone="info">Added by correction</Badge></> : null}
                  </span>
                  <SyncBadge status={r.sync_status} />
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}
      {corrections.length ? (
        <Card>
          <SectionTitle>My correction requests</SectionTitle>
          <CorrectionList items={corrections} tz={tz} />
        </Card>
      ) : null}
    </div>
  );
}

/* ---------------- engineer / manager: daily list ---------------- */
async function StaffView({ searchParams }: { searchParams: SP }) {
  const ctx = await getCtx();
  const tz = ctx.project.timezone;
  const today = todayIn(tz);
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const q = (sp.q ?? "").trim().toLowerCase();
  const status = ["present", "late", "absent"].includes(sp.status ?? "") ? sp.status! : "";

  const supabase = await db();
  const { data } = await supabase.rpc("daily_attendance", { p_project: ctx.project.id, p_date: date });
  const all = (data as DailyRow[] | null) ?? [];
  const rows = all.filter(
    (r) =>
      (!status || r.status === status) &&
      (!q || r.member_name.toLowerCase().includes(q) || (r.employee_id ?? "").toLowerCase().includes(q)),
  );
  const count = (s: string) => all.filter((r) => r.status === s).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance"
        subtitle={`${fmtDay(date + "T12:00:00Z", "UTC")} · late means checked in after ${ctx.project.work_start.slice(0, 5)}`}
        actions={<>
          <a href={`/api/export?type=attendance&date=${date}`} className={btn.ghost}>Export CSV</a>
          <LinkButton href="/attendance/corrections">Corrections</LinkButton>
          <LinkButton href="/attendance/correct">Request a correction</LinkButton>
        </>}
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat value={count("present")} name="Present" tone="go" />
        <Stat value={count("late")} name="Late" tone={count("late") ? "wait" : undefined} />
        <Stat value={count("absent")} name="Not checked in" tone={count("absent") ? "signal" : undefined} />
        <Stat value={all.filter((r) => r.last_event === "check_in").length} name="On site now" />
      </div>

      <form method="get" className="flex flex-wrap items-end gap-2" role="search">
        <div>
          <label htmlFor="date" className="mb-1 block font-semibold">Date</label>
          <input id="date" name="date" type="date" defaultValue={date} max={today} className={inputCls} />
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="q" className="mb-1 block font-semibold">Name or employee ID</label>
          <input id="q" name="q" defaultValue={sp.q ?? ""} className={inputCls} />
        </div>
        <div>
          <label htmlFor="status" className="mb-1 block font-semibold">Status</label>
          <select id="status" name="status" defaultValue={status} className={inputCls}>
            <option value="">All</option>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="absent">Absent</option>
          </select>
        </div>
        <button className={btn.dark}>Filter</button>
        {sp.q || status || sp.date ? <Link href="/attendance" className={btn.ghost}>Today</Link> : null}
      </form>

      {rows.length === 0 ? (
        <Empty title={all.length ? "No one matches" : "No one to show"}>
          {all.length ? "Try a different search or clear the filters." : "There are no workers or engineers on this project yet."}
        </Empty>
      ) : (
        <Card className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full min-w-[40rem] text-left">
            <caption className="sr-only">Daily attendance list</caption>
            <thead className="border-b-2 border-ink bg-concrete">
              <tr>
                <th scope="col" className="px-3 py-2">Name</th>
                <th scope="col" className="px-3 py-2">ID</th>
                <th scope="col" className="px-3 py-2">Status</th>
                <th scope="col" className="px-3 py-2">In</th>
                <th scope="col" className="px-3 py-2">Out</th>
                <th scope="col" className="px-3 py-2">Record</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.member_id}>
                  <th scope="row" className="px-3 py-2 font-semibold">
                    {r.member_name}
                    <span className="block text-sm font-normal text-ink-soft">{label(r.member_role)}</span>
                  </th>
                  <td className="px-3 py-2">{r.employee_id ?? "-"}</td>
                  <td className="px-3 py-2"><AttendanceBadge status={r.status} /></td>
                  <td className="px-3 py-2 tabular-nums">{fmtTime(r.first_in, tz)}</td>
                  <td className="px-3 py-2 tabular-nums">{fmtTime(r.last_out, tz)}</td>
                  <td className="px-3 py-2">
                    {r.last_sync ? <SyncBadge status={r.last_sync} /> : <span className="text-ink-soft">-</span>}
                    <Link
                      href={`/attendance/correct?user=${r.member_id}&date=${date}`}
                      className="mt-1 block text-sm font-semibold underline underline-offset-4"
                    >
                      Correct
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
