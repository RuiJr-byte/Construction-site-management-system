import type { Metadata } from "next";
import Link from "next/link";
import { getCtx } from "@/lib/auth";
import { nowLocalInput } from "@/lib/format";
import { Card, PageHeader, SafetyReminder } from "@/components/ui";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Report a hazard" };

export default async function NewReportPage() {
  const ctx = await getCtx();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Report a hazard" subtitle={<Link href="/safety" className="underline underline-offset-4">Back to reports</Link>} />
      <SafetyReminder />
      <Card>
        <ReportForm defaultTime={nowLocalInput(ctx.project.timezone)} />
      </Card>
    </div>
  );
}
