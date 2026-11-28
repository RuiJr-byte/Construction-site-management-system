"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { friendlyError, type FormState } from "@/lib/errors";
import { isUuid, str, strOrNull } from "@/lib/form";
import { localInputToIso } from "@/lib/format";
import { removePhoto, uploadPhoto } from "@/lib/photos";

const TYPES = ["unsafe_condition", "near_miss", "accident", "other"];
const SEVERITIES = ["low", "medium", "high", "critical"];
const STATUSES = ["submitted", "under_review", "action_required", "resolved"];

/** Anyone on the project can report. The database adds the reference, alerts and the first log entry. */
export async function submitReport(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  const type = str(fd, "type");
  const severity = str(fd, "severity");
  const description = str(fd, "description");
  const location = str(fd, "location");
  const when = str(fd, "occurred_at");
  if (!TYPES.includes(type)) return { error: "Choose what kind of report this is." };
  if (!SEVERITIES.includes(severity)) return { error: "Choose how severe it is." };
  if (description.length < 5) return { error: "Describe what you saw (at least a few words)." };
  if (!location) return { error: "Say where it is." };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) return { error: "Enter when it happened." };

  const supabase = await db();
  const photo = await uploadPhoto(supabase, ctx.project.id, "safety", fd.get("photo"));
  if (photo.error) return { error: photo.error };

  const { data, error } = await supabase
    .from("safety_reports")
    .insert({
      project_id: ctx.project.id, reporter_id: ctx.userId, type, severity, description, location,
      occurred_at: localInputToIso(when, ctx.project.timezone), photo_path: photo.path,
    })
    .select("id")
    .single();
  if (error || !data) {
    await removePhoto(supabase, photo.path);
    return { error: friendlyError(error) };
  }
  revalidatePath("/", "layout");
  redirect(`/safety/${data.id}?submitted=1`);
}

/** Staff: move a report along (submitted > under review > action required > resolved), assign, add a note. */
export async function updateReport(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can review safety reports." };
  const id = str(fd, "id");
  const status = str(fd, "status");
  const assignee = str(fd, "assigned_to");
  if (!isUuid(id) || !STATUSES.includes(status)) return { error: "Choose a status." };
  if (assignee && !isUuid(assignee)) return { error: "Choose the responsible person from the list." };
  const supabase = await db();
  const { error } = await supabase.rpc("update_safety_report", {
    p_id: id, p_status: status, p_assigned_to: assignee || null, p_note: strOrNull(fd, "note"),
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "Saved. The reporter has been notified of the change." };
}

export async function addAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can record follow-up actions." };
  const id = str(fd, "id");
  const assignee = str(fd, "assigned_to");
  if (!isUuid(id)) return { error: "Report not found." };
  const supabase = await db();
  const { error } = await supabase.rpc("add_safety_action", {
    p_report: id, p_description: str(fd, "description"), p_assigned_to: assignee && isUuid(assignee) ? assignee : null,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "Follow-up action added." };
}

export async function completeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can complete follow-up actions." };
  const id = str(fd, "action_id");
  if (!isUuid(id)) return { error: "Action not found." };
  const supabase = await db();
  const { error } = await supabase.rpc("complete_safety_action", { p_action: id });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "Marked as done." };
}
