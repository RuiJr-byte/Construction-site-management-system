"use server";

import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { createAdminClient } from "@/utils/supabase/admin";
import { friendlyError, type FormState } from "@/lib/errors";
import { localInputToIso } from "@/lib/format";
import { dateOrNull, isUuid, str, strOrNull } from "@/lib/form";

const ROLES = ["worker", "engineer", "manager"];
const NO_ADMIN = "The server key is not configured, so accounts cannot be created or changed from the app. Add SUPABASE_SERVICE_ROLE_KEY to .env.local.";

async function requireManager() {
  const ctx = await getCtx();
  return ctx.role === "manager" ? ctx : null;
}

/** FR-04 / FR-26: only a manager creates accounts. Nobody can join a project on their own. */
export async function createMember(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireManager();
  if (!ctx) return { error: "Only a project manager can create accounts." };
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const full_name = str(fd, "full_name");
  const role = str(fd, "role");
  if (!full_name) return { error: "Enter the person's name." };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "The temporary password needs at least 8 characters." };
  if (!ROLES.includes(role)) return { error: "Choose a role." };

  const admin = createAdminClient();
  if (!admin) return { error: NO_ADMIN };
  const created = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name },
  });
  if (created.error || !created.data.user) {
    if (/already|registered|exists/i.test(created.error?.message ?? "")) {
      return { error: "An account with that email already exists." };
    }
    return { error: created.error?.message ?? "The account could not be created." };
  }
  const { error } = await admin.rpc("admin_register_member", {
    p_user: created.data.user.id, p_project: ctx.project.id, p_full_name: full_name, p_email: email,
    p_employee_id: str(fd, "employee_id"), p_phone: str(fd, "phone"), p_role: role,
  });
  if (error) {
    await admin.auth.admin.deleteUser(created.data.user.id); // do not leave a half-created account
    return { error: friendlyError(error) };
  }
  revalidatePath("/", "layout");
  return { ok: `Account created for ${full_name}. Give them the email and the temporary password; they can change it in their profile.` };
}

export async function updateMember(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireManager();
  if (!ctx) return { error: "Only a project manager can manage users." };
  const user = str(fd, "user_id");
  const role = str(fd, "role");
  const status = str(fd, "status");
  if (!isUuid(user) || !ROLES.includes(role) || (status !== "active" && status !== "inactive")) {
    return { error: "Check the form and try again." };
  }
  const supabase = await db();
  const { error } = await supabase.rpc("admin_update_member", {
    p_project: ctx.project.id, p_user: user, p_full_name: str(fd, "full_name"),
    p_employee_id: str(fd, "employee_id"), p_phone: str(fd, "phone"), p_role: role, p_status: status,
  });
  if (error) return { error: friendlyError(error) };

  // A deactivated person can no longer sign in at all; reactivating lifts that.
  const admin = createAdminClient();
  if (admin) {
    await admin.auth.admin.updateUserById(user, { ban_duration: status === "inactive" ? "876000h" : "none" });
  }
  revalidatePath("/", "layout");
  return { ok: "User saved." };
}

export async function resetMemberPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireManager();
  if (!ctx) return { error: "Only a project manager can reset passwords." };
  const user = str(fd, "user_id");
  const password = String(fd.get("password") ?? "");
  if (!isUuid(user)) return { error: "User not found." };
  if (password.length < 8) return { error: "The new password needs at least 8 characters." };
  const supabase = await db();
  // Only people on this manager's project (the directory view is limited to the project).
  const { data: member } = await supabase.from("member_directory").select("id").eq("id", user).maybeSingle();
  if (!member) return { error: "That person is not on this project." };
  const admin = createAdminClient();
  if (!admin) return { error: NO_ADMIN };
  const { error } = await admin.auth.admin.updateUserById(user, { password });
  if (error) return { error: error.message };
  return { ok: "Password changed. Give the person the new temporary password." };
}

/** Reads the optional "valid from / valid until" fields (typed in the project time zone). */
function readValidity(fd: FormData, tz: string): { from: string | null; until: string | null } | { error: string } {
  const conv = (name: string) => {
    const v = str(fd, name);
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? localInputToIso(v, tz) : null;
  };
  const from = conv("valid_from");
  const until = conv("valid_until");
  if (from && until && new Date(until) <= new Date(from)) return { error: "The end of the validity period must be after its start." };
  if (until && new Date(until) <= new Date()) return { error: "The end of the validity period is already in the past." };
  return { from, until };
}

export async function createQr(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireManager();
  if (!ctx) return { error: "Only a project manager can manage QR codes." };
  const v = readValidity(fd, ctx.project.timezone);
  if ("error" in v) return { error: v.error };
  const supabase = await db();
  const { error } = await supabase.from("qr_codes").insert({
    project_id: ctx.project.id, label: str(fd, "label") || "Main gate", valid_from: v.from, valid_until: v.until,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "New QR code created. Print it and place it at the entrance." };
}

export async function updateQrValidity(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireManager();
  if (!ctx) return { error: "Only a project manager can manage QR codes." };
  const id = str(fd, "id");
  if (!isUuid(id)) return { error: "QR code not found." };
  const v = readValidity(fd, ctx.project.timezone);
  if ("error" in v) return { error: v.error };
  const supabase = await db();
  const { data, error } = await supabase.from("qr_codes").update({ valid_from: v.from, valid_until: v.until }).eq("id", id).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "QR code not found." };
  revalidatePath("/", "layout");
  return { ok: v.from || v.until ? "Validity period saved." : "Validity period removed: the code has no time limit." };
}

export async function setQrActive(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireManager();
  if (!ctx) return { error: "Only a project manager can manage QR codes." };
  const id = str(fd, "id");
  if (!isUuid(id)) return { error: "QR code not found." };
  const active = str(fd, "active") === "true";
  const supabase = await db();
  const { data, error } = await supabase
    .from("qr_codes")
    .update({ active, deactivated_at: active ? null : new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "QR code not found." };
  revalidatePath("/", "layout");
  return { ok: active ? "QR code is active again." : "QR code deactivated. Scans of it are now rejected." };
}

export async function updateProject(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireManager();
  if (!ctx) return { error: "Only a project manager can change project details." };
  const name = str(fd, "name");
  if (!name) return { error: "The project needs a name." };
  const start = dateOrNull(fd, "start_date");
  const end = dateOrNull(fd, "end_date");
  if (start && end && end < start) return { error: "The end date cannot be before the start date." };
  const work_start = str(fd, "work_start");
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(work_start)) return { error: "Enter the normal start time of work." };
  const supabase = await db();
  const { data, error } = await supabase
    .from("projects")
    .update({
      name, location: strOrNull(fd, "location"), description: strOrNull(fd, "description"),
      start_date: start, end_date: end, status: str(fd, "status"),
      timezone: str(fd, "timezone") || "UTC", work_start,
    })
    .eq("id", ctx.project.id)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "The project could not be updated." };
  revalidatePath("/", "layout");
  return { ok: "Project details saved." };
}
