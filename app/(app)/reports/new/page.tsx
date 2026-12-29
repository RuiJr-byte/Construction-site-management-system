import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { todayIn } from "@/lib/format";
import type { Activity, DailyRow, Equipment } from "@/lib/types";
import { Card, PageHeader } from "@/components/ui";
import { DailyReportForm } from "../report-form";

export const metadata: Metadata = { title: "New daily site report" };

export default async function NewDailyReportPage() {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) redirect("/dashboard");
  const today = todayIn(ctx.project.timezone);
  const supabase = await db();

  const [{ data: acts }, { data: eqs }, { data: att }] = await Promise.all([
    supabase
      .from("activities_view")
      .select("id, name, status, site_area")
      .neq("status", "completed")
      .order("planned_end", { ascending: true, nullsFirst: false }),
    supabase
      .from("equipment_view")
      .select("id, name, asset_code, status")
      .neq("status", "out_of_service")
      .order("name", { ascending: true }),
    supabase.rpc("daily_attendance", { p_project: ctx.project.id, p_date: today }),
  ]);

  const checkedInToday = ((att as DailyRow[] | null) ?? []).filter((r) => r.status !== "absent").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="New daily site report"
        subtitle={<Link href="/reports" className="underline underline-offset-4">Back to daily reports</Link>}
      />
      <Card>
        <DailyReportForm
          defaultDate={today}
          defaultWorkersCount={checkedInToday}
          activities={(acts as Activity[] | null) ?? []}
          equipment={(eqs as Equipment[] | null) ?? []}
        />
      </Card>
    </div>
  );
}
