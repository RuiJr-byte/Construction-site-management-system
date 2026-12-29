"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { friendlyError, type FormState } from "@/lib/errors";
import { dateOrNull, isUuid, str, strOrNull } from "@/lib/form";
import { removePhoto, uploadPhoto } from "@/lib/photos";

const STATUSES = ["pending", "in_progress", "delayed", "completed"] as const;

function checkDates(start: string | null, end: string | null): string | null {
  if (start && end && end < start) return "The planned end cannot be before the planned start.";
  return null;
}

/** Engineers and managers add activities (they start as pending, 0 %). */
export async function createActivity(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can add activities." };
  const name = str(fd, "name");
  if (!name) return { error: "Give the activity a name." };
  const planned_start = dateOrNull(fd, "planned_start");
  const planned_end = dateOrNull(fd, "planned_end");
  const dateError = checkDates(planned_start, planned_end);
  if (dateError) return { error: dateError };
  const engineer = str(fd, "engineer_id");
  if (engineer && !isUuid(engineer)) return { error: "Choose the responsible engineer from the list." };

  const supabase = await db();
  const { data, error } = await supabase
    .from("activities")
    .insert({
      project_id: ctx.project.id, name, description: strOrNull(fd, "description"),
      planned_start, planned_end, site_area: strOrNull(fd, "site_area"),
      is_milestone: fd.get("is_milestone") === "on",
      engineer_id: engineer || null, created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (error || !data) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  redirect(`/activities/${data.id}`);
}

/** Manager edits the activity's plan (name, dates, responsible engineer, area). */
export async function editActivity(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (ctx.role !== "manager") return { error: "Only a project manager can change the activity plan." };
  const id = str(fd, "id");
  const name = str(fd, "name");
  if (!isUuid(id)) return { error: "Activity not found." };
  if (!name) return { error: "Give the activity a name." };
  const planned_start = dateOrNull(fd, "planned_start");
  const planned_end = dateOrNull(fd, "planned_end");
  const dateError = checkDates(planned_start, planned_end);
  if (dateError) return { error: dateError };
  const engineer = str(fd, "engineer_id");

  const supabase = await db();
  const { data, error } = await supabase
    .from("activities")
    .update({
      name, description: strOrNull(fd, "description"), planned_start, planned_end,
      site_area: strOrNull(fd, "site_area"), is_milestone: fd.get("is_milestone") === "on",
      engineer_id: engineer && isUuid(engineer) ? engineer : null,
    })
    .eq("id", id)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "Activity not found, or you cannot change it." };
  revalidatePath("/", "layout");
  return { ok: "Activity plan saved." };
}

/**
 * Record progress. The database enforces the rules (0-100 %, completed = 100 %,
 * delayed needs a reason); we repeat the friendly checks here for fast feedback.
 */
export async function updateProgress(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can update progress." };
  const id = str(fd, "id");
  const status = str(fd, "status") as (typeof STATUSES)[number];
  const raw = str(fd, "progress");
  if (!isUuid(id)) return { error: "Activity not found." };
  if (!STATUSES.includes(status)) return { error: "Choose a status." };
  if (!/^\d{1,3}$/.test(raw)) return { error: "Progress must be a whole number from 0 to 100." };
  const progress = Number(raw);
  if (progress > 100) return { error: "Progress must be between 0 and 100 %." };
  if (status === "delayed" && !str(fd, "delay_reason")) return { error: "Explain why the activity is delayed." };

  const supabase = await db();
  const photo = await uploadPhoto(supabase, ctx.project.id, "progress", fd.get("photo"));
  if (photo.error) return { error: photo.error };

  const { error } = await supabase.rpc("update_activity_progress", {
    p_activity: id, p_progress: progress, p_status: status,
    p_note: strOrNull(fd, "note"), p_delay_reason: strOrNull(fd, "delay_reason"), p_photo_path: photo.path,
  });
  if (error) {
    await removePhoto(supabase, photo.path);
    return { error: friendlyError(error) };
  }
  revalidatePath("/", "layout");
  return { ok: "Progress saved. The overall project progress has been recalculated." };
}
