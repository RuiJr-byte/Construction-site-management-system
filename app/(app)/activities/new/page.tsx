import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { getMembers } from "@/lib/data";
import { Card, PageHeader } from "@/components/ui";
import { ActivityForm } from "../activity-form";
import { createActivity } from "@/app/actions-activities";

export const metadata: Metadata = { title: "Add activity" };

export default async function NewActivityPage() {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) redirect("/dashboard");
  const engineers = (await getMembers()).filter((m) => m.role !== "worker");
  return (
    <div className="space-y-5">
      <PageHeader title="Add activity" subtitle={<Link href="/activities" className="underline underline-offset-4">Back to activities</Link>} />
      <Card className="max-w-2xl">
        <ActivityForm action={createActivity} engineers={engineers} submitLabel="Add activity" />
        <p className="mt-3 text-sm text-ink-soft">New activities start as pending at 0 %. Update the progress from the activity page.</p>
      </Card>
    </div>
  );
}
