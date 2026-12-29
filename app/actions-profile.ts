"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { friendlyError, type FormState } from "@/lib/errors";
import { isUuid, str } from "@/lib/form";

export async function updateProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  const lang = str(fd, "preferred_language") === "pt" ? "pt" : "en";
  const supabase = await db();
  const { error } = await supabase
    .from("profiles")
    .update({
      phone: str(fd, "phone") || null,
      preferred_language: lang,
      notify_safety: fd.get("notify_safety") === "on",
      notify_activities: fd.get("notify_activities") === "on",
      notify_attendance: fd.get("notify_attendance") === "on",
    })
    .eq("id", ctx.userId);
  if (error) return { error: friendlyError(error) };
  const store = await cookies();
  store.set("csm_lang", lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
  return { ok: lang === "pt" ? "Perfil guardado." : "Profile saved." };
}

export async function changePassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  const current = String(fd.get("current") ?? "");
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (!current) return { error: "Enter your current password." };
  if (password.length < 8) return { error: "Use at least 8 characters for the new password." };
  if (password !== confirm) return { error: "The two new passwords do not match." };
  if (password === current) return { error: "Choose a password different from the current one." };
  const supabase = await db();
  // Prove it is really the account owner before changing anything.
  const check = await supabase.auth.signInWithPassword({ email: ctx.profile.email, password: current });
  if (check.error) return { error: "The current password is not correct." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { ok: "Password changed." };
}

export async function markAllRead(): Promise<FormState> {
  await getCtx();
  const supabase = await db();
  const { error } = await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "All notifications marked as read." };
}

export async function markRead(fd: FormData) {
  await getCtx();
  const id = str(fd, "id");
  if (!isUuid(id)) redirect("/notifications");
  const supabase = await db();
  await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  revalidatePath("/", "layout");
}
