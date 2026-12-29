import type { Metadata } from "next";
import Link from "next/link";
import { getCtx, isStaff } from "@/lib/auth";
import { getMembers } from "@/lib/data";
import { nowLocalInput } from "@/lib/format";
import { isUuid } from "@/lib/form";
import { Card, PageHeader } from "@/components/ui";
import { CorrectionForm } from "./correction-form";

export const metadata: Metadata = { title: "Request a correction" };

export default async function CorrectPage({ searchParams }: { searchParams: Promise<{ user?: string; date?: string }> }) {
  const ctx = await getCtx();
  const { user = "", date = "" } = await searchParams;
  const staff = isStaff(ctx.role);
  const members = staff ? (await getMembers()).filter((m) => m.role !== "manager") : [];
  const defaultUser = staff && isUuid(user) ? user : ctx.userId;
  const now = nowLocalInput(ctx.project.timezone);
  const defaultTime = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T${now.slice(11)}` : now;
  const people = staff
    ? [...members, ...(members.some((m) => m.id === ctx.userId) ? [] : [{ id: ctx.userId, full_name: ctx.profile.full_name, role: ctx.role }])]
    : [];

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader
        title="Request a correction"
        subtitle={<Link href="/attendance" className="underline underline-offset-4">Back to attendance</Link>}
      />
      <Card>
        <p className="mb-4 max-w-prose text-ink-soft">
          Use this when a scan failed or you forgot to scan. A project manager reviews the request.
          The original records are never changed: an approved request adds a new record that is marked as a correction.
        </p>
        <CorrectionForm people={people} defaultUser={defaultUser} defaultTime={defaultTime} staff={staff} />
      </Card>
    </div>
  );
}
