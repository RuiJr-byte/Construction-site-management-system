import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { getMembers } from "@/lib/data";
import { signedPhotoUrls } from "@/lib/photos";
import { fmtDateTime, label } from "@/lib/format";
import { isUuid } from "@/lib/form";
import type { Equipment, EquipmentLog } from "@/lib/types";
import { Badge, Card, EquipmentBadge, PageHeader, SectionTitle } from "@/components/ui";
import { FaultReportForm, StaffEquipmentUpdateForm } from "./equipment-actions";
import { EquipmentForm } from "../equipment-form";
import { editEquipmentDetails } from "@/app/actions-equipment";

export const metadata: Metadata = { title: "Equipment details" };

export default async function EquipmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  const staff = isStaff(ctx.role);
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await db();
  const [{ data: eqRow }, { data: logRows }, members] = await Promise.all([
    supabase.from("equipment_view").select("*").eq("id", id).maybeSingle(),
    supabase.from("equipment_logs_view").select("*").eq("equipment_id", id).order("created_at", { ascending: false }).limit(50),
    staff ? getMembers() : Promise.resolve([]),
  ]);
  const e = eqRow as Equipment | null;
  if (!e) notFound();
  const logs = (logRows as EquipmentLog[] | null) ?? [];
  const photos = await signedPhotoUrls(supabase, logs.map((l) => l.photo_path));
  const tz = ctx.project.timezone;

  return (
    <div className="space-y-5">
      <PageHeader
        title={e.name}
        subtitle={<Link href="/equipment" className="underline underline-offset-4">Back to equipment</Link>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{e.asset_code}</Badge>
            <EquipmentBadge status={e.status} />
          </div>
        }
      />

      <Card urgent={e.status === "out_of_service"}>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm text-ink-soft">Category</dt><dd className="font-semibold">{e.category}</dd></div>
          <div><dt className="text-sm text-ink-soft">Identification number</dt><dd className="font-semibold">{e.asset_code}</dd></div>
          <div><dt className="text-sm text-ink-soft">Location / work area</dt><dd className="font-semibold">{e.location ?? "-"}</dd></div>
          <div><dt className="text-sm text-ink-soft">Responsible operator</dt><dd className="font-semibold">{e.operator_name ?? "Unassigned"}</dd></div>
        </dl>
        {e.notes ? <p className="mt-3 border-t border-line pt-3 text-ink-soft">{e.notes}</p> : null}
      </Card>

      {staff ? (
        <Card>
          <SectionTitle>Record usage, maintenance or status change</SectionTitle>
          <StaffEquipmentUpdateForm equipment={e} members={members} />
        </Card>
      ) : null}

      <Card>
        <SectionTitle>Report a fault</SectionTitle>
        <p className="mb-3 text-sm text-ink-soft">
          Reporting a fault flags this equipment for maintenance and alerts site engineers and the project manager.
        </p>
        <FaultReportForm equipment={e} />
      </Card>

      <Card>
        <SectionTitle>Usage &amp; maintenance history</SectionTitle>
        {logs.length === 0 ? (
          <p className="text-ink-soft">No usage, maintenance or fault records yet.</p>
        ) : (
          <ol className="space-y-4">
            {logs.map((l) => (
              <li
                key={l.id}
                className={`border-l-4 pl-3 ${l.kind === "fault" ? "border-signal" : "border-ink/30"}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={l.kind === "fault" ? "signal" : "neutral"}>{label(l.kind)}</Badge>
                  <EquipmentBadge status={l.status_after} />
                </div>
                <p className="mt-1 text-sm text-ink-soft">
                  {l.author_name ?? "Member"} · {fmtDateTime(l.created_at, tz)}
                  {l.location ? ` · Area: ${l.location}` : ""}
                  {l.operator_name ? ` · Operator: ${l.operator_name}` : ""}
                </p>
                <p className="mt-1">{l.note}</p>
                {l.photo_path && photos[l.photo_path] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photos[l.photo_path]} alt="Equipment log photo" className="mt-2 max-h-64 rounded-md border border-ink/20" />
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </Card>

      {ctx.role === "manager" ? (
        <Card>
          <SectionTitle>Edit equipment details</SectionTitle>
          <EquipmentForm action={editEquipmentDetails} equipment={e} submitLabel="Save equipment details" />
        </Card>
      ) : null}
    </div>
  );
}
