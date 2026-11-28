"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { createAdminClient } from "@/utils/supabase/admin";
import type { FormState } from "@/lib/errors";

const INACCESSIBLE = "This account is not active on a project. Ask your project manager to check your access.";

export async function signIn(_prev: FormState, fd: FormData): Promise<FormState> {
  const idRaw = String(fd.get("identifier") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  const next = String(fd.get("next") ?? "");
  if (!idRaw || !password) return { error: "Enter your email or employee ID and your password." };

  let email = idRaw.toLowerCase();
  if (!idRaw.includes("@")) {
    // employee ID -> e-mail (needs the server key; otherwise ask for the e-mail)
    const admin = createAdminClient();
    if (!admin) return { error: "Sign in with your email address." };
    const { data } = await admin.from("profiles").select("email").eq("employee_id", idRaw).maybeSingle();
    if (!data) return { error: "Email, employee ID or password is incorrect." };
    email = data.email;
  }

  const supabase = await db();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/banned|disabled|not allowed/i.test(error.message)) return { error: INACCESSIBLE };
    if (/fetch|network|ECONN/i.test(error.message)) {
      return { error: "Could not reach the server. Check your connection and try again." };
    }
    return { error: "Email, employee ID or password is incorrect." };
  }

  // The account must be approved by a manager: active profile + a project.
  const { data: project } = await supabase.rpc("current_project");
  if (!project) {
    await supabase.auth.signOut();
    return { error: INACCESSIBLE };
  }
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function signOut() {
  const supabase = await db();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestReset(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!email.includes("@")) return { error: "Enter the email address of your account." };
  const h = await headers();
  const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const supabase = await db();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/reset-password` });
  // Same answer whether or not the account exists, so the form cannot be used to find accounts.
  return { ok: "If an account exists for that email, a reset link is on its way. It can take a few minutes." };
}

export async function setNewPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords do not match." };
  const supabase = await db();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "This reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect("/dashboard");
}
