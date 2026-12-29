"use server";

import { revalidatePath } from "next/cache";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { errorCode, friendlyError, type FormState } from "@/lib/errors";
import { isUuid, str } from "@/lib/form";
import { localInputToIso } from "@/lib/format";
import type { AttendanceEvent, SyncStatus } from "@/lib/types";

export type ScanResult =
  | { ok: true; event: AttendanceEvent; time: string; sync: SyncStatus }
  | { ok: false; code: string | null; error: string };

/**
 * Check in / out. The server validates the code, the project and duplicates and stamps the
 * real time. The answer is only "ok" when the record is stored (synchronized) - never earlier.
 */
export async function recordScan(code: string, event: AttendanceEvent): Promise<ScanResult> {
  if (event !== "check_in" && event !== "check_out") {
    return { ok: false, code: "invalid", error: "Choose check in or check out first." };
  }
  const clean = String(code ?? "").trim().slice(0, 200);
  if (!clean) return { ok: false, code: "invalid_code", error: "No code was read. Try again." };
  await getCtx();
  const supabase = await db();
  const { data, error } = await supabase.rpc("record_attendance", { p_code: clean, p_event: event });
  if (error || !data) return { ok: false, code: errorCode(error), error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true, event: data.event_type, time: data.event_time, sync: data.sync_status };
}

/** A worker asks for their own missing scan to be added; staff can ask on behalf of anyone. */
export async function requestCorrection(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  const event = str(fd, "event") as AttendanceEvent;
  if (event !== "check_in" && event !== "check_out") return { error: "Choose check in or check out." };
  const when = str(fd, "time");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) return { error: "Enter the date and time that should be recorded." };
  const user = isStaff(ctx.role) && str(fd, "user") ? str(fd, "user") : ctx.userId;
  if (!isUuid(user)) return { error: "Choose a person from the list." };

  const supabase = await db();
  const { error } = await supabase.rpc("request_correction", {
    p_project: ctx.project.id, p_user: user, p_event: event,
    p_time: localInputToIso(when, ctx.project.timezone), p_reason: str(fd, "reason"), p_attendance: null,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "Correction request sent. A project manager will review it. The original record is not changed." };
}

/** Manager decision. Approving adds a NEW record linked to the request; the original is never edited. */
export async function reviewCorrection(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (ctx.role !== "manager") return { error: "Only a project manager can review corrections." };
  const id = str(fd, "id");
  const decision = str(fd, "decision");
  if (!isUuid(id) || (decision !== "approve" && decision !== "reject")) return { error: "Choose approve or reject." };
  const supabase = await db();
  const { error } = await supabase.rpc("review_correction", {
    p_id: id, p_approve: decision === "approve", p_note: str(fd, "note") || null,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: decision === "approve" ? "Approved. A new attendance record was added." : "Rejected. The requester was notified." };
}
