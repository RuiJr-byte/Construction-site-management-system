/** Small helpers to read form fields safely in server actions. */
export const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
export const strOrNull = (fd: FormData, key: string) => str(fd, key) || null;
export const dateOrNull = (fd: FormData, key: string) => {
  const v = str(fd, key);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};
export const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
