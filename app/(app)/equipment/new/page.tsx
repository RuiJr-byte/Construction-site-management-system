import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { getMembers } from "@/lib/data";
import { Card, PageHeader } from "@/components/ui";
import { EquipmentForm } from "../equipment-form";
import { createEquipment } from "@/app/actions-equipment";

export const metadata: Metadata = { title: "Add equipment" };

export default async function NewEquipmentPage() {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) redirect("/equipment");
  const members = await getMembers();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Add equipment"
        subtitle={<Link href="/equipment" className="underline underline-offset-4">Back to equipment</Link>}
      />
      <Card>
        <EquipmentForm action={createEquipment} members={members} submitLabel="Register equipment" />
      </Card>
    </div>
  );
}
