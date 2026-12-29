// All dates are shown in the project's time zone so everybody sees the same clock.
export function fmtTime(iso: string | null | undefined, tz: string) {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso));
}
export function fmtDateTime(iso: string | null | undefined, tz: string) {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: tz,
  }).format(new Date(iso));
}
export function fmtDay(iso: string | null | undefined, tz: string) {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: tz }).format(new Date(iso));
}
/** 'YYYY-MM-DD' plain dates (no time zone shift) */
export function fmtDate(d: string | null | undefined) {
  if (!d) return "-";
  const [y, m, day] = d.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, day)));
}
export function todayIn(tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date()); // YYYY-MM-DD
}
/** value for <input type="datetime-local"> in the project time zone */
export function nowLocalInput(tz: string) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date());
  return parts.replace(" ", "T");
}
/** value for <input type="datetime-local"> some days from now, in the project time zone */
export function localInputPlusDays(tz: string, days: number, endOfDay = false) {
  const d = new Date(Date.now() + days * 86_400_000);
  const v = new Intl.DateTimeFormat("sv-SE", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(d).replace(" ", "T");
  return endOfDay ? `${v.slice(0, 10)}T23:59` : v;
}
/** Convert a datetime-local value typed in the project time zone to a UTC ISO string. */
export function localInputToIso(value: string, tz: string) {
  const [d, t] = value.split("T");
  const [y, mo, da] = d.split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, da, h, mi);
  const asTz = new Date(new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).format(new Date(guess)) + " UTC").getTime();
  return new Date(guess - (asTz - guess)).toISOString();
}
export const label = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
