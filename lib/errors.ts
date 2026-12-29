/** Database functions raise errors as "code|Message for people". */
export function friendlyError(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return "Something went wrong. Try again.";
  const msg = error.message ?? "";
  const i = msg.indexOf("|");
  if (i > 0 && /^[a-z_]+$/.test(msg.slice(0, i))) return msg.slice(i + 1);
  if (error.code === "42501" || /permission denied|row-level security/i.test(msg)) {
    return "You do not have permission to do that.";
  }
  if (/fetch failed|network|ECONNREFUSED/i.test(msg)) {
    return "Could not reach the server. Check your connection and try again.";
  }
  if (error.code === "23505") return "That value is already used by someone else.";
  return msg || "Something went wrong. Try again.";
}
export function errorCode(error: { message?: string } | null | undefined): string | null {
  const msg = error?.message ?? "";
  const i = msg.indexOf("|");
  return i > 0 && /^[a-z_]+$/.test(msg.slice(0, i)) ? msg.slice(0, i) : null;
}
export type FormState = { ok?: string; error?: string } | undefined;
