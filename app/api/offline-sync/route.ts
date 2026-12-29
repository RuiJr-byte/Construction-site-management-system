import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { friendlyError } from "@/lib/errors";
import { isUuid, str, strOrNull } from "@/lib/form";
import { localInputToIso } from "@/lib/format";
import { removePhoto, uploadPhoto } from "@/lib/photos";
import type { Project, Role } from "@/lib/types";

const SAFETY_TYPES = ["unsafe_condition", "near_miss", "accident", "other"];
const SEVERITIES = ["low", "medium", "high", "critical"];
const ACT_STATUSES = ["pending", "in_progress", "delayed", "completed"];

export async function POST(request: NextRequest) {
  const supabase = await db();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Your session expired. Sign in again to synchronize." }, { status: 401 });

  const { data: projectId } = await supabase.rpc("current_project");
  if (!projectId) return NextResponse.json({ ok: false, error: "No active project found." }, { status: 403 });

  const [{ data: projectRow }, { data: roleRow }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", projectId).single(),
    supabase.rpc("member_role", { p_project: projectId }),
  ]);
  const project = projectRow as Project | null;
  const role = roleRow as Role | null;
  if (!project || !role) return NextResponse.json({ ok: false, error: "Project access unavailable." }, { status: 403 });

  const fd = await request.formData();
  const kind = str(fd, "outbox_kind");

  if (kind === "safety_report") {
    const type = str(fd, "type");
    const severity = str(fd, "severity");
    const description = str(fd, "description");
    const location = str(fd, "location");
    const when = str(fd, "occurred_at");
    if (!SAFETY_TYPES.includes(type) || !SEVERITIES.includes(severity)) {
      return NextResponse.json({ ok: false, error: "Invalid report type or severity." }, { status: 400 });
    }
    if (description.length < 5 || !location) {
      return NextResponse.json({ ok: false, error: "Description and location are required." }, { status: 400 });
    }
    const occurred_at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)
      ? localInputToIso(when, project.timezone)
      : new Date().toISOString();

    const photo = await uploadPhoto(supabase, project.id, "safety", fd.get("photo"));
    if (photo.error) return NextResponse.json({ ok: false, error: photo.error }, { status: 400 });

    const { data, error } = await supabase
      .from("safety_reports")
      .insert({
        project_id: project.id,
        reporter_id: user.id,
        type,
        severity,
        description,
        location,
        occurred_at,
        photo_path: photo.path,
      })
      .select("id, ref")
      .single();

    if (error || !data) {
      await removePhoto(supabase, photo.path);
      return NextResponse.json({ ok: false, error: friendlyError(error) }, { status: 400 });
    }
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, id: data.id, ref: data.ref });
  }

  if (kind === "progress_update") {
    if (role !== "engineer" && role !== "manager") {
      return NextResponse.json({ ok: false, error: "Only engineers and managers can update progress." }, { status: 403 });
    }
    const id = str(fd, "id");
    const status = str(fd, "status");
    const progress = Number(str(fd, "progress"));
    if (!isUuid(id) || !ACT_STATUSES.includes(status) || Number.isNaN(progress) || progress < 0 || progress > 100) {
      return NextResponse.json({ ok: false, error: "Invalid activity progress payload." }, { status: 400 });
    }

    const photo = await uploadPhoto(supabase, project.id, "progress", fd.get("photo"));
    if (photo.error) return NextResponse.json({ ok: false, error: photo.error }, { status: 400 });

    const { error } = await supabase.rpc("update_activity_progress", {
      p_activity: id,
      p_progress: progress,
      p_status: status,
      p_note: strOrNull(fd, "note"),
      p_delay_reason: strOrNull(fd, "delay_reason"),
      p_photo_path: photo.path,
    });
    if (error) {
      await removePhoto(supabase, photo.path);
      return NextResponse.json({ ok: false, error: friendlyError(error) }, { status: 400 });
    }
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true });
  }

  if (kind === "equipment_fault") {
    const id = str(fd, "id");
    const note = str(fd, "note");
    const outOfService = fd.get("out_of_service") === "on";
    if (!isUuid(id) || note.length < 5) {
      return NextResponse.json({ ok: false, error: "Equipment ID and fault description are required." }, { status: 400 });
    }

    const photo = await uploadPhoto(supabase, project.id, "equipment", fd.get("photo"));
    if (photo.error) return NextResponse.json({ ok: false, error: photo.error }, { status: 400 });

    const { error } = await supabase.rpc("report_equipment_fault", {
      p_equipment: id,
      p_out_of_service: outOfService,
      p_location: strOrNull(fd, "location"),
      p_note: note,
      p_photo_path: photo.path,
    });
    if (error) {
      await removePhoto(supabase, photo.path);
      return NextResponse.json({ ok: false, error: friendlyError(error) }, { status: 400 });
    }
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "Unsupported offline item type." }, { status: 400 });
}
