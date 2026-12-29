import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { NewUserForm } from "./new-user-form";

export const metadata: Metadata = { title: "Add user" };

export default function NewUserPage() {
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader title="Add user" subtitle={<Link href="/admin" className="underline underline-offset-4">Back to users</Link>} />
      <Card><NewUserForm /></Card>
    </div>
  );
}
