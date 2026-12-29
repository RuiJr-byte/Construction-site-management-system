import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

const MAX_BYTES = 8 * 1024 * 1024;
const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/gif": "gif",
};

export type PhotoKind = "progress" | "safety" | "equipment" | "daily";

/**
 * Upload an optional photo to the private "photos" bucket.
 * Path = <project_id>/<kind>/<random>.<ext>. Returns { path: null } when no photo was chosen.
 */
export async function uploadPhoto(
  supabase: SupabaseClient, projectId: string, kind: PhotoKind, value: FormDataEntryValue | null,
): Promise<{ path: string | null; error?: string }> {
  if (!(value instanceof File) || value.size === 0) return { path: null };
  if (!value.type.startsWith("image/") || !EXT[value.type]) {
    return { path: null, error: "The photo must be a JPEG, PNG, WebP or HEIC image." };
  }
  if (value.size > MAX_BYTES) return { path: null, error: "The photo is larger than 8 MB. Choose a smaller one." };
  const path = `${projectId}/${kind}/${randomUUID()}.${EXT[value.type]}`;
  const { error } = await supabase.storage.from("photos").upload(path, value, { contentType: value.type });
  if (error) return { path: null, error: "The photo could not be uploaded. Try again, or submit without it." };
  return { path };
}

/** Upload up to `maxCount` optional photos, rolling back already-uploaded files on failure. */
export async function uploadPhotos(
  supabase: SupabaseClient, projectId: string, kind: PhotoKind, values: FormDataEntryValue[], maxCount = 4,
): Promise<{ paths: string[]; error?: string }> {
  const files = values.filter((v): v is File => v instanceof File && v.size > 0);
  if (files.length === 0) return { paths: [] };
  if (files.length > maxCount) return { paths: [], error: `You can attach up to ${maxCount} photos at once.` };
  const paths: string[] = [];
  for (const file of files) {
    const res = await uploadPhoto(supabase, projectId, kind, file);
    if (res.error) {
      await Promise.all(paths.map((p) => removePhoto(supabase, p)));
      return { paths: [], error: res.error };
    }
    if (res.path) paths.push(res.path);
  }
  return { paths };
}

export async function removePhoto(supabase: SupabaseClient, path: string | null) {
  if (path) await supabase.storage.from("photos").remove([path]).catch(() => {});
}

export async function removePhotos(supabase: SupabaseClient, paths: string[]) {
  if (paths.length) await supabase.storage.from("photos").remove(paths).catch(() => {});
}

/** Short-lived links so private photos can be shown to the people allowed to see them. */
export async function signedPhotoUrls(supabase: SupabaseClient, paths: (string | null)[]) {
  const out: Record<string, string> = {};
  await Promise.all(
    paths.filter((p): p is string => !!p).map(async (p) => {
      const { data } = await supabase.storage.from("photos").createSignedUrl(p, 3600);
      if (data?.signedUrl) out[p] = data.signedUrl;
    }),
  );
  return out;
}
