"use server";

import { revalidatePath } from "next/cache";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { friendlyError, type FormState } from "@/lib/errors";
import { dateOrNull, isUuid, str, strOrNull } from "@/lib/form";
import type { TaskStatus } from "@/lib/types";

const TASK_STATUSES: TaskStatus[] = ["assigned", "in_progress", "done"];

/** Engineers and managers assign a work task to a worker on the project. */
export async function assignWorkerTask(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can assign tasks." };

  const worker_id = str(fd, "worker_id");
  const activity_id = str(fd, "activity_id");
  const title = str(fd, "title");
  if (!isUuid(worker_id)) return { error: "Choose the worker from the list." };
  if (activity_id && !isUuid(activity_id)) return { error: "Invalid activity selection." };
  if (!title) return { error: "Give the task a clear title." };

  const supabase = await db();
  const { error } = await supabase.from("task_assignments").insert({
    project_id: ctx.project.id,
    activity_id: activity_id || null,
    worker_id,
    assigned_by: ctx.userId,
    title,
    instructions: strOrNull(fd, "instructions"),
    site_area: strOrNull(fd, "site_area"),
    due_date: dateOrNull(fd, "due_date"),
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "Task assigned. The worker has received a notification." };
}

/** Assigned worker or staff updates task progress (assigned -> in_progress -> done). */
export async function updateTaskStatus(_prev: FormState, fd: FormData): Promise<FormState> {
  await getCtx();
  const id = str(fd, "id");
  const status = str(fd, "status") as TaskStatus;
  if (!isUuid(id) || !TASK_STATUSES.includes(status)) return { error: "Invalid task update." };

  const supabase = await db();
  const { error } = await supabase.rpc("update_task_status", {
    p_task: id,
    p_status: status,
    p_note: strOrNull(fd, "worker_note"),
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: status === "done" ? "Task marked as completed." : "Task status updated." };
}

/** Engineers and managers remove a task assignment. */
export async function removeTaskAssignment(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can remove tasks." };
  const id = str(fd, "id");
  if (!isUuid(id)) return { error: "Task not found." };

  const supabase = await db();
  const { error } = await supabase.from("task_assignments").delete().eq("id", id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "Task removed." };
}
