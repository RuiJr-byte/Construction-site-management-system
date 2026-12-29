import "server-only";
import { cache } from "react";
import { db } from "@/lib/supabase";
import type { Role } from "@/lib/types";

export interface Member { id: string; full_name: string; role: Role }

/** Names and roles of the people on the signed-in person's project (nothing more is exposed). */
export const getMembers = cache(async (): Promise<Member[]> => {
  const supabase = await db();
  const { data } = await supabase.from("member_directory").select("id, full_name, role").order("full_name");
  return (data as Member[] | null) ?? [];
});

/** Where a notification leads. */
export function notificationHref(kind: string | null, id: string | null, staff: boolean): string {
  if (kind === "safety_report" && id) return `/safety/${id}`;
  if (kind === "activity" && id) return `/activities/${id}`;
  if (kind === "equipment" && id) return `/equipment/${id}`;
  if (kind === "daily_report" && id) return `/reports/${id}`;
  if (kind === "task") return "/tasks";
  if (kind === "correction") return staff ? "/attendance/corrections" : "/attendance";
  if (kind === "attendance") return "/attendance";
  return "/notifications";
}
