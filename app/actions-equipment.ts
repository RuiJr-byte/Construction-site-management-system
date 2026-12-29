"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { friendlyError, type FormState } from "@/lib/errors";
import { isUuid, str, strOrNull } from "@/lib/form";
import { removePhoto, uploadPhoto } from "@/lib/photos";
import type { EquipmentLogKind, EquipmentStatus } from "@/lib/types";

const STATUSES: EquipmentStatus[] = ["available", "in_use", "under_maintenance", "out_of_service"];
const LOG_KINDS: EquipmentLogKind[] = ["usage", "maintenance", "status_change"];

/** Engineers and managers register site equipment items. */
export async function createEquipment(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can add equipment." };
  const name = str(fd, "name");
  const category = str(fd, "category");
  const asset_code = str(fd, "asset_code").toUpperCase();
  const status = (str(fd, "status") || "available") as EquipmentStatus;
  const operator = str(fd, "operator_id");
  if (!name) return { error: "Enter the equipment name." };
  if (!category) return { error: "Choose or enter a category." };
  if (!asset_code) return { error: "Enter an identification / asset number." };
  if (!STATUSES.includes(status)) return { error: "Choose a valid status." };
  if (operator && !isUuid(operator)) return { error: "Choose an operator from the project list." };

  const supabase = await db();
  const { data, error } = await supabase
    .from("equipment")
    .insert({
      project_id: ctx.project.id,
      name,
      category,
      asset_code,
      status,
      location: strOrNull(fd, "location"),
      operator_id: operator && status !== "under_maintenance" && status !== "out_of_service" ? operator : null,
      notes: strOrNull(fd, "notes"),
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (error || !data) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  redirect(`/equipment/${data.id}`);
}

/** Staff edit basic equipment metadata (name, category, asset code, default location). */
export async function editEquipmentDetails(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can edit equipment details." };
  const id = str(fd, "id");
  const name = str(fd, "name");
  const category = str(fd, "category");
  const asset_code = str(fd, "asset_code").toUpperCase();
  if (!isUuid(id)) return { error: "Equipment not found." };
  if (!name || !category || !asset_code) return { error: "Name, category and asset number are required." };

  const supabase = await db();
  const { error } = await supabase
    .from("equipment")
    .update({
      name,
      category,
      asset_code,
      location: strOrNull(fd, "location"),
      notes: strOrNull(fd, "notes"),
    })
    .eq("id", id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "Equipment details saved." };
}

/** Staff record usage, operator assignment, maintenance or status change. */
export async function recordEquipmentUpdate(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can update equipment status." };
  const id = str(fd, "id");
  const kind = str(fd, "kind") as EquipmentLogKind;
  const status = str(fd, "status") as EquipmentStatus;
  const operator = str(fd, "operator_id");
  const note = str(fd, "note");
  if (!isUuid(id)) return { error: "Equipment not found." };
  if (!LOG_KINDS.includes(kind)) return { error: "Choose the type of log entry." };
  if (!STATUSES.includes(status)) return { error: "Choose the equipment status." };
  if (note.length < 3) return { error: "Add a short usage or maintenance note." };
  if (operator && !isUuid(operator)) return { error: "Choose an operator from the list." };

  const supabase = await db();
  const photo = await uploadPhoto(supabase, ctx.project.id, "equipment", fd.get("photo"));
  if (photo.error) return { error: photo.error };

  const { error } = await supabase.rpc("record_equipment_update", {
    p_equipment: id,
    p_kind: kind,
    p_status: status,
    p_location: strOrNull(fd, "location"),
    p_operator: operator || null,
    p_note: note,
    p_photo_path: photo.path,
  });
  if (error) {
    await removePhoto(supabase, photo.path);
    return { error: friendlyError(error) };
  }
  revalidatePath("/", "layout");
  return { ok: "Equipment status and log updated." };
}

/** Any project member (worker, engineer, manager) reports an equipment fault. */
export async function reportEquipmentFault(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  const id = str(fd, "id");
  const note = str(fd, "note");
  const outOfService = fd.get("out_of_service") === "on";
  if (!isUuid(id)) return { error: "Choose the equipment item." };
  if (note.length < 5) return { error: "Describe the fault or problem (at least a few words)." };

  const supabase = await db();
  const photo = await uploadPhoto(supabase, ctx.project.id, "equipment", fd.get("photo"));
  if (photo.error) return { error: photo.error };

  const { error } = await supabase.rpc("report_equipment_fault", {
    p_equipment: id,
    p_out_of_service: outOfService,
    p_location: strOrNull(fd, "location"),
    p_note: note,
    p_photo_path: photo.path,
  });
  if (error) {
    await removePhoto(supabase, photo.path);
    return { error: friendlyError(error) };
  }
  revalidatePath("/", "layout");
  return { ok: "Fault reported. Engineers and managers have been alerted." };
}
