import type { Metadata } from "next";
import { getCtx } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";
import { ProjectForm } from "./project-form";

export const metadata: Metadata = { title: "Project details" };

export default async function ProjectSettingsPage() {
  const { project } = await getCtx();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Project details" subtitle="The time zone sets what counts as today and as late for attendance." />
      <Card><ProjectForm project={project} /></Card>
    </div>
  );
}
