import type { Metadata } from "next";
import Link from "next/link";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { label } from "@/lib/format";
import type { Profile, Role } from "@/lib/types";
import { Badge, Card, LinkButton, Notice, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage() {
  const ctx = await getCtx();
  const supabase = await db();
  const [{ data: members }, { data: profiles }] = await Promise.all([
    supabase.from("project_members").select("user_id, role").eq("project_id", ctx.project.id),
    supabase.from("profiles").select("*").order("full_name"),
  ]);
  const roleOf = new Map((members as { user_id: string; role: Role }[] | null)?.map((m) => [m.user_id, m.role]));
  const people = ((profiles as Profile[] | null) ?? []).filter((p) => roleOf.has(p.id));
  const hasKey = !!process.env.SUPABASE_SERVICE_ROLE_KEY;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users and roles"
        subtitle="Nobody can join the project on their own. Accounts are created here."
        actions={<LinkButton href="/admin/users/new" variant="primary">Add user</LinkButton>}
      />
      {!hasKey ? (
        <Notice kind="warn">
          Creating accounts needs <code>SUPABASE_SERVICE_ROLE_KEY</code> in <code>.env.local</code>. It stays on the server and is never sent to the browser.
        </Notice>
      ) : null}
      <Card className="overflow-x-auto p-0 sm:p-0">
        <table className="w-full min-w-[40rem] text-left">
          <caption className="sr-only">People on this project</caption>
          <thead className="border-b-2 border-ink bg-concrete">
            <tr>
              <th scope="col" className="px-3 py-2">Name</th>
              <th scope="col" className="px-3 py-2">Employee ID</th>
              <th scope="col" className="px-3 py-2">Role</th>
              <th scope="col" className="px-3 py-2">Account</th>
              <th scope="col" className="px-3 py-2"><span className="sr-only">Edit</span></th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-ink/10">
            {people.map((p) => (
              <tr key={p.id}>
                <th scope="row" className="px-3 py-2 font-semibold">{p.full_name}<span className="block text-sm font-normal text-ink-soft">{p.email}</span></th>
                <td className="px-3 py-2">{p.employee_id ?? "-"}</td>
                <td className="px-3 py-2">{label(roleOf.get(p.id)!)}</td>
                <td className="px-3 py-2"><Badge tone={p.status === "active" ? "go" : "neutral"}>{label(p.status)}</Badge></td>
                <td className="px-3 py-2"><Link href={`/admin/users/${p.id}`} className="font-semibold underline underline-offset-4">Edit</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
