import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import type { Profile, Project, Role } from "@/lib/types";

export interface Ctx {
  userId: string;
  profile: Profile;
  project: Project;
  role: Role;
}

/** Current signed-in person, their role and project. Redirects when they cannot use the app. */
export const getCtx = cache(async (): Promise<Ctx> => {
  const supabase = await db();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  const { data: projectId } = await supabase.rpc("current_project");
  if (!profile || profile.status !== "active" || !projectId) redirect("/auth/inaccessible");

  const [{ data: project }, { data: role }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", projectId).single(),
    supabase.rpc("member_role", { p_project: projectId }),
  ]);
  if (!project || !role) redirect("/auth/inaccessible");
  return { userId: user.id, profile: profile as Profile, project: project as Project, role: role as Role };
});

export const isStaff = (r: Role) => r === "engineer" || r === "manager";
