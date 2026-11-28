import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { isUuid } from "@/lib/form";
import type { Profile, Role } from "@/lib/types";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { EditUserForm, ResetPasswordForm } from "./user-forms";

export const metadata: Metadata = { title: "Edit user" };

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await db();
  const [{ data: member }, { data: profile }] = await Promise.all([
    supabase.from("project_members").select("user_id, role").eq("project_id", ctx.project.id).eq("user_id", id).maybeSingle(),
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
  ]);
  if (!member || !profile) notFound();
  const p = profile as Profile;
  const self = id === ctx.userId;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader title={p.full_name} subtitle={<Link href="/admin" className="underline underline-offset-4">Back to users</Link>} />
      <Card>
        <SectionTitle>Details, role and access</SectionTitle>
        <EditUserForm profile={p} role={(member as { role: Role }).role} self={self} />
      </Card>
      <Card>
        <SectionTitle>Reset password</SectionTitle>
        <ResetPasswordForm userId={p.id} />
      </Card>
    </div>
  );
}
