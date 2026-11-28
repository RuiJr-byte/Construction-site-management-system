import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase";

/** Signed in but not an active member of a project: sign out and explain. */
export async function GET(request: NextRequest) {
  const supabase = await db();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login?error=inaccessible", request.url));
}
