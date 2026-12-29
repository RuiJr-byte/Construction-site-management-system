import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase";
import { todayIn } from "@/lib/format";
import type { Activity, DailyReport, DailyRow, Equipment, Project, Role, SafetyReport } from "@/lib/types";

function csvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  // Prevent spreadsheet formula injection while preserving readable text
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))];
  return "\uFEFF" + lines.join("\r\n");
}

function csvResponse(filename: string, csv: string) {
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: NextRequest) {
  const supabase = await db();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: projectId } = await supabase.rpc("current_project");
  if (!projectId) return NextResponse.json({ error: "No active project" }, { status: 403 });

  const [{ data: projectRow }, { data: roleRow }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", projectId).single(),
    supabase.rpc("member_role", { p_project: projectId }),
  ]);
  const project = projectRow as Project | null;
  const role = roleRow as Role | null;
  if (!project || (role !== "engineer" && role !== "manager")) {
    return NextResponse.json({ error: "Only engineers and managers can export project reports." }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") ?? "activities";
  const today = todayIn(project.timezone);

  if (type === "activities") {
    const { data } = await supabase
      .from("activities_view")
      .select("*")
      .order("planned_start", { ascending: true, nullsFirst: false });
    const rows = ((data as Activity[] | null) ?? []).map((a) => [
      a.name,
      a.is_milestone ? "Yes" : "No",
      a.status,
      a.progress_pct,
      a.site_area ?? "",
      a.engineer_name ?? "",
      a.planned_start ?? "",
      a.planned_end ?? "",
      a.actual_start ?? "",
      a.actual_end ?? "",
      a.delay_reason ?? "",
    ]);
    return csvResponse(
      `activities-${today}.csv`,
      toCsv(
        [
          "Activity",
          "Milestone",
          "Status",
          "Progress (%)",
          "Site Area",
          "Responsible Engineer",
          "Planned Start",
          "Planned End",
          "Actual Start",
          "Actual End",
          "Delay Reason",
        ],
        rows,
      ),
    );
  }

  if (type === "attendance") {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("date") ?? "") ? sp.get("date")! : today;
    const { data } = await supabase.rpc("daily_attendance", { p_project: project.id, p_date: date });
    const rows = ((data as DailyRow[] | null) ?? []).map((r) => [
      date,
      r.member_name,
      r.employee_id ?? "",
      r.member_role,
      r.status,
      r.first_in ?? "",
      r.last_out ?? "",
      r.events,
      r.last_sync ?? "",
    ]);
    return csvResponse(
      `attendance-${date}.csv`,
      toCsv(
        ["Date", "Name", "Employee ID", "Role", "Status", "First Check-In (UTC)", "Last Check-Out (UTC)", "Scan Count", "Sync Status"],
        rows,
      ),
    );
  }

  if (type === "attendance_month") {
    const month = /^\d{4}-\d{2}$/.test(sp.get("month") ?? "") ? sp.get("month")! : today.slice(0, 7);
    const startIso = `${month}-01T00:00:00Z`;
    const [y, m] = month.split("-").map(Number);
    const nextMonthIso = new Date(Date.UTC(y, m, 1)).toISOString();

    const { data } = await supabase
      .from("attendance_view")
      .select("*")
      .eq("project_id", project.id)
      .gte("event_time", startIso)
      .lt("event_time", nextMonthIso)
      .order("event_time", { ascending: true });
    const rows = ((data as Array<{ event_time: string; member_name: string | null; event_type: string; source: string; sync_status: string }> | null) ?? []).map(
      (r) => [r.event_time, r.member_name ?? "", r.event_type, r.source, r.sync_status],
    );
    return csvResponse(
      `attendance-log-${month}.csv`,
      toCsv(["Timestamp (UTC)", "Member", "Event", "Source", "Sync Status"], rows),
    );
  }

  if (type === "safety") {
    const { data } = await supabase
      .from("safety_reports_view")
      .select("*")
      .order("created_at", { ascending: false });
    const rows = ((data as SafetyReport[] | null) ?? []).map((r) => [
      r.ref,
      r.type,
      r.severity,
      r.status,
      r.location,
      r.occurred_at,
      r.reporter_name ?? "",
      r.assignee_name ?? "",
      r.description,
    ]);
    return csvResponse(
      `safety-reports-${today}.csv`,
      toCsv(["Reference", "Type", "Severity", "Status", "Location", "Occurred At (UTC)", "Reporter", "Assigned To", "Description"], rows),
    );
  }

  if (type === "equipment") {
    const { data } = await supabase
      .from("equipment_view")
      .select("*")
      .order("asset_code", { ascending: true });
    const rows = ((data as Equipment[] | null) ?? []).map((e) => [
      e.asset_code,
      e.name,
      e.category,
      e.status,
      e.location ?? "",
      e.operator_name ?? "",
      e.notes ?? "",
      e.updated_at,
    ]);
    return csvResponse(
      `equipment-${today}.csv`,
      toCsv(["Asset Code", "Name", "Category", "Status", "Location", "Operator", "Notes", "Updated At (UTC)"], rows),
    );
  }

  if (type === "daily_reports") {
    const { data } = await supabase
      .from("daily_reports_view")
      .select("*")
      .order("report_date", { ascending: false });
    const rows = ((data as DailyReport[] | null) ?? []).map((r) => [
      r.report_date,
      r.author_name ?? "",
      r.weather,
      r.temperature_c ?? "",
      r.workers_on_site,
      r.site_conditions ?? "",
      r.work_completed,
      r.equipment_summary ?? "",
      r.issues_delays ?? "",
      r.safety_observations ?? "",
      r.notes ?? "",
    ]);
    return csvResponse(
      `daily-site-reports-${today}.csv`,
      toCsv(
        [
          "Date",
          "Author",
          "Weather",
          "Temperature (C)",
          "Workers On Site",
          "Site Conditions",
          "Work Completed",
          "Equipment Summary",
          "Problems / Delays",
          "Safety Observations",
          "Notes",
        ],
        rows,
      ),
    );
  }

  return NextResponse.json({ error: "Unknown export type" }, { status: 400 });
}
