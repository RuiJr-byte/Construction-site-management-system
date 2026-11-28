import { NextResponse, type NextRequest } from "next/server";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { isUuid } from "@/lib/form";
import { notificationHref } from "@/lib/data";

/** Opens the item a notification is about and marks the notification as read. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getCtx();
  if (!isUuid(id)) return NextResponse.redirect(new URL("/notifications", request.url));
  const supabase = await db();
  const { data } = await supabase.from("notifications").select("*").eq("id", id).maybeSingle();
  if (!data) return NextResponse.redirect(new URL("/notifications", request.url));
  if (!data.is_read) await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  return NextResponse.redirect(new URL(notificationHref(data.target_kind, data.target_id, isStaff(ctx.role)), request.url));
}
