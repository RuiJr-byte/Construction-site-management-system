"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { friendlyError, type FormState } from "@/lib/errors";
import { dateOrNull, isUuid, str, strOrNull } from "@/lib/form";
import { removePhotos, uploadPhotos } from "@/lib/photos";
import type { WeatherCondition } from "@/lib/types";

const WEATHERS: WeatherCondition[] = ["clear", "cloudy", "rain", "wind", "extreme_heat", "other"];

/** Engineers and managers submit a daily site report with optional supporting photos. */
export async function submitDailyReport(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) return { error: "Only engineers and managers can submit daily site reports." };

  const report_date = dateOrNull(fd, "report_date");
  const weather = (str(fd, "weather") || "clear") as WeatherCondition;
  const work_completed = str(fd, "work_completed");
  const tempRaw = str(fd, "temperature_c");
  const workersRaw = str(fd, "workers_on_site");

  if (!report_date) return { error: "Choose the report date." };
  if (!WEATHERS.includes(weather)) return { error: "Choose the weather condition." };
  if (work_completed.length < 5) return { error: "Describe the work carried out today (at least a few words)." };

  let temperature_c: number | null = null;
  if (tempRaw !== "") {
    const n = Number(tempRaw);
    if (!Number.isInteger(n) || n < -40 || n > 65) {
      return { error: "Enter a realistic temperature in °C (between -40 and 65)." };
    }
    temperature_c = n;
  }

  let workers_on_site = 0;
  if (workersRaw !== "") {
    const w = Number(workersRaw);
    if (!Number.isInteger(w) || w < 0 || w > 5000) {
      return { error: "Workers count must be a whole number (0 or more)." };
    }
    workers_on_site = w;
  }

  const activity_ids = fd.getAll("activity_ids").map(String).filter(isUuid);
  const equipment_ids = fd.getAll("equipment_ids").map(String).filter(isUuid);

  const supabase = await db();
  const photos = await uploadPhotos(supabase, ctx.project.id, "daily", fd.getAll("photos"), 4);
  if (photos.error) return { error: photos.error };

  const { data, error } = await supabase
    .from("daily_reports")
    .insert({
      project_id: ctx.project.id,
      report_date,
      author_id: ctx.userId,
      weather,
      temperature_c,
      site_conditions: strOrNull(fd, "site_conditions"),
      work_completed,
      activity_ids,
      equipment_ids,
      workers_on_site,
      equipment_summary: strOrNull(fd, "equipment_summary"),
      issues_delays: strOrNull(fd, "issues_delays"),
      safety_observations: strOrNull(fd, "safety_observations"),
      notes: strOrNull(fd, "notes"),
      photo_paths: photos.paths,
    })
    .select("id")
    .single();

  if (error || !data) {
    await removePhotos(supabase, photos.paths);
    return { error: friendlyError(error) };
  }
  revalidatePath("/", "layout");
  redirect(`/reports/${data.id}?submitted=1`);
}
