// LOCAL TEST ONLY - a tiny stand-in for Supabase (Auth + REST + Storage) on top of a real
// Postgres database, so the whole app can be exercised without a Supabase account.
// Row level security is enforced by Postgres itself (same roles and claims as Supabase).
// Usage: PGDATABASE=csm_dev node tools/mock-supabase/server.mjs
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const PORT = Number(process.env.MOCK_PORT ?? 54330);
const SECRET = "mock-jwt-secret-for-local-tests-only";
export const ANON_KEY = "mock-anon-key";
export const SERVICE_KEY = "mock-service-key";
const STORAGE_DIR = path.resolve(process.env.MOCK_STORAGE ?? ".mock-data/storage");
fs.mkdirSync(STORAGE_DIR, { recursive: true });

pg.types.setTypeParser(1082, (v) => v); // date -> 'YYYY-MM-DD'
pg.types.setTypeParser(20, (v) => parseInt(v, 10));
const pool = new pg.Pool({
  host: process.env.PGHOST ?? "/tmp", port: Number(process.env.PGPORT ?? 54329),
  user: process.env.PGUSER ?? "postgres", database: process.env.PGDATABASE ?? "csm_dev", max: 8,
});

/* ---------- tiny JWT (HS256) ---------- */
const b64 = (b) => Buffer.from(b).toString("base64url");
function sign(payload) {
  const h = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = b64(JSON.stringify(payload));
  const s = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${s}`;
}
function verify(token) {
  const [h, p, s] = (token ?? "").split(".");
  if (!s) return null;
  const good = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url");
  if (good !== s) return null;
  const payload = JSON.parse(Buffer.from(p, "base64url").toString());
  return payload.exp * 1000 > Date.now() ? payload : null;
}
const hashPw = (pw) => crypto.createHash("sha256").update("salt:" + pw).digest("hex");

const refreshTokens = new Map(); // token -> user id
function sessionFor(user) {
  const now = Math.floor(Date.now() / 1000);
  const access = sign({
    sub: user.id, aud: "authenticated", role: "authenticated", email: user.email,
    exp: now + 3600, iat: now, session_id: crypto.randomUUID(),
  });
  const refresh = crypto.randomUUID();
  refreshTokens.set(refresh, user.id);
  return { access_token: access, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: refresh, user: userJson(user) };
}
const userJson = (u) => ({
  id: u.id, aud: "authenticated", role: "authenticated", email: u.email,
  email_confirmed_at: u.email_confirmed_at, app_metadata: { provider: "email" },
  user_metadata: u.raw_user_meta_data ?? {}, created_at: u.created_at,
});

/* ---------- helpers ---------- */
const send = (res, status, body, headers = {}) => {
  const data = body === undefined ? "" : typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*", ...headers });
  res.end(data);
};
const readBody = (req) => new Promise((resolve) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => resolve(Buffer.concat(chunks)));
});
const ident = (s) => {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s)) throw Object.assign(new Error(`bad identifier ${s}`), { http: 400 });
  return `"${s}"`;
};

function callerFrom(req) {
  const auth = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (auth === SERVICE_KEY) return { role: "service_role", claims: { role: "service_role" } };
  const payload = verify(auth);
  if (payload?.role === "authenticated") return { role: "authenticated", claims: payload };
  return { role: "anon", claims: { role: "anon" } };
}

/** Run fn inside a transaction with the same role/claims PostgREST would set. */
async function asCaller(caller, fn) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true), set_config('role', $3, true)",
      [JSON.stringify(caller.claims), caller.claims.sub ?? "", caller.role]);
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

function pgError(res, e, caller) {
  if (e.http) return send(res, e.http, { code: "PGRST100", message: e.message });
  const code = e.code ?? "XX000";
  let status = 400;
  if (code === "42501") status = caller.role === "anon" ? 401 : 403;
  else if (code.startsWith("23")) status = code === "23505" ? 409 : 409;
  else if (code === "42P01") status = 404;
  return send(res, status, { code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
}

/* ---------- filters ---------- */
const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function filterSql(url, params) {
  const where = [];
  const add = (col, op, raw, neg) => {
    const c = ident(col);
    let sql;
    const val = (v) => { params.push(v); return `$${params.length}`; };
    if (op === "is") sql = `${c} is ${raw === "null" ? "null" : raw === "true" ? "true" : "false"}`;
    else if (op === "in") {
      const items = raw.replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/^"|"$/g, ""));
      sql = `${c}::text = any(${val(items)}::text[])`;
    } else {
      const map = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike" };
      if (!map[op]) throw Object.assign(new Error(`unsupported operator ${op}`), { http: 400 });
      const v = op === "like" || op === "ilike" ? raw.replace(/\*/g, "%") : raw;
      sql = `${c} ${map[op]} ${val(v)}`;
    }
    return neg ? `not (${sql})` : sql;
  };
  for (const [k, v] of url.searchParams.entries()) {
    if (RESERVED.has(k)) continue;
    if (k === "or" || k === "and") {
      const inner = v.replace(/^\(|\)$/g, "");
      const parts = inner.split(/,(?![^()]*\))/).map((p) => {
        const [col, op, ...rest] = p.split(".");
        return add(col, op, rest.join("."));
      });
      where.push(`(${parts.join(k === "or" ? " or " : " and ")})`);
      continue;
    }
    let [op, ...rest] = v.split(".");
    let neg = false;
    if (op === "not") { neg = true; [op, ...rest] = rest; }
    where.push(add(k, op, rest.join("."), neg));
  }
  return where.length ? ` where ${where.join(" and ")}` : "";
}

function selectList(url) {
  const sel = url.searchParams.get("select") ?? "*";
  if (sel.includes("(")) throw Object.assign(new Error("embedded resources are not supported by the mock"), { http: 400 });
  return sel === "*" ? "*" : sel.split(",").map((s) => ident(s.trim())).join(", ");
}
function orderSql(url) {
  const o = url.searchParams.get("order");
  if (!o) return "";
  return " order by " + o.split(",").map((part) => {
    const [col, ...mods] = part.split(".");
    return `${ident(col)} ${mods.includes("desc") ? "desc" : "asc"}${mods.includes("nullsfirst") ? " nulls first" : ""}${mods.includes("nullslast") ? " nulls last" : ""}`;
  }).join(", ");
}

/* ---------- REST ---------- */
async function rest(req, res, url, rel, bodyBuf) {
  const caller = callerFrom(req);
  const prefer = req.headers.prefer ?? "";
  const wantRows = /return=representation/.test(prefer);
  try {
    if (rel.startsWith("rpc/")) return await rpc(req, res, url, rel.slice(4), bodyBuf, caller);
    const table = `public.${ident(rel)}`;
    const params = [];
    const out = await asCaller(caller, async (c) => {
      if (req.method === "GET" || req.method === "HEAD") {
        const sql = `select ${selectList(url)} from ${table}${filterSql(url, params)}${orderSql(url)}` +
          (url.searchParams.get("limit") ? ` limit ${parseInt(url.searchParams.get("limit"))}` : "") +
          (url.searchParams.get("offset") ? ` offset ${parseInt(url.searchParams.get("offset"))}` : "");
        return (await c.query(sql, params)).rows;
      }
      const body = JSON.parse(bodyBuf.toString() || "{}");
      if (req.method === "POST") {
        const rows = Array.isArray(body) ? body : [body];
        const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
        const cl = cols.map(ident).join(", ");
        const sql = `insert into ${table} (${cl}) select ${cl} from json_populate_recordset(null::${table}, $1)` +
          (wantRows ? " returning *" : "");
        return (await c.query(sql, [JSON.stringify(rows)])).rows;
      }
      if (req.method === "PATCH") {
        const cols = Object.keys(body);
        params.push(JSON.stringify(body));
        const cl = cols.map(ident).join(", ");
        const where = filterSql(url, params);
        const sql = `update ${table} set (${cl}) = (select ${cl} from json_populate_record(null::${table}, $1))${where}` +
          (wantRows ? " returning *" : "");
        return (await c.query(sql, params)).rows;
      }
      if (req.method === "DELETE") {
        const sql = `delete from ${table}${filterSql(url, params)}` + (wantRows ? " returning *" : "");
        return (await c.query(sql, params)).rows;
      }
      throw Object.assign(new Error("method not allowed"), { http: 405 });
    });
    const single = /vnd\.pgrst\.object\+json/.test(req.headers.accept ?? "");
    const shape = (rows) => rows;
    if (single && (req.method === "GET" || wantRows)) {
      if (out.length !== 1) {
        return send(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned",
          details: `The result contains ${out.length} rows`, hint: null });
      }
    }
    const body = single ? out[0] : shape(out);
    if (req.method === "GET" || req.method === "HEAD") return send(res, 200, body);
    if (req.method === "POST") return send(res, 201, wantRows ? body : undefined);
    return wantRows ? send(res, 200, body) : send(res, 204);
  } catch (e) {
    return pgError(res, e, caller);
  }
}

async function rpc(req, res, url, fn, bodyBuf, caller) {
  const args = req.method === "GET" ? Object.fromEntries(url.searchParams) : JSON.parse(bodyBuf.toString() || "{}");
  const out = await asCaller(caller, async (c) => {
    const meta = (await c.query(
      `select p.proretset, t.typtype, t.typname from pg_proc p join pg_type t on t.oid = p.prorettype
       where p.pronamespace = 'public'::regnamespace and p.proname = $1 limit 1`, [fn])).rows[0];
    if (!meta) throw Object.assign(new Error(`Could not find the function public.${fn}`), { code: "PGRST202", http: 404 });
    const keys = Object.keys(args);
    const params = keys.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
    const call = `public.${ident(fn)}(${keys.map((k, i) => `${ident(k)} := $${i + 1}`).join(", ")})`;
    const r = await c.query(`select * from ${call}`, params);
    if (meta.proretset) return r.rows;
    if (meta.typname === "void") return null;
    if (meta.typtype === "c") return r.rows[0];
    return r.rows[0][r.fields[0].name];
  });
  if (out === null) return send(res, 204);
  // JSON-encode explicitly: a bare string (uuid, enum) must be sent quoted, like PostgREST does.
  return send(res, 200, JSON.stringify(out));
}

/* ---------- Auth ---------- */
async function auth(req, res, url, sub, bodyBuf) {
  const body = bodyBuf.length && req.headers["content-type"]?.includes("json") ? JSON.parse(bodyBuf.toString()) : {};
  const bearer = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  const getUserRow = async (id) => (await pool.query("select * from auth.users where id=$1", [id])).rows[0];

  if (sub === "token" && req.method === "POST") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      const u = (await pool.query("select * from auth.users where lower(email)=lower($1)", [body.email ?? ""])).rows[0];
      if (!u || u.encrypted_password !== hashPw(body.password ?? "")) {
        return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
      }
      if (u.banned_until && new Date(u.banned_until) > new Date()) {
        return send(res, 400, { code: 400, error_code: "user_banned", msg: "User is banned" });
      }
      return send(res, 200, sessionFor(u));
    }
    if (grant === "refresh_token") {
      const id = refreshTokens.get(body.refresh_token);
      if (!id) return send(res, 400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
      refreshTokens.delete(body.refresh_token);
      const u = await getUserRow(id);
      if (!u || (u.banned_until && new Date(u.banned_until) > new Date())) {
        return send(res, 400, { code: 400, error_code: "user_banned", msg: "User is banned" });
      }
      return send(res, 200, sessionFor(u));
    }
  }
  if (sub === "user" && req.method === "GET") {
    const p = verify(bearer);
    if (!p) return send(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
    const u = await getUserRow(p.sub);
    if (!u || (u.banned_until && new Date(u.banned_until) > new Date())) {
      return send(res, 403, { code: 403, error_code: "user_banned", msg: "User from sub claim in JWT does not exist" });
    }
    return send(res, 200, userJson(u));
  }
  if (sub === "user" && req.method === "PUT") {
    const p = verify(bearer);
    if (!p) return send(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
    if (body.password) await pool.query("update auth.users set encrypted_password=$2 where id=$1", [p.sub, hashPw(body.password)]);
    return send(res, 200, userJson(await getUserRow(p.sub)));
  }
  if (sub === "logout") return send(res, 204);
  if (sub === "recover") return send(res, 200, {});
  if (sub === "signup") return send(res, 422, { code: 422, error_code: "signup_disabled", msg: "Signups not allowed for this instance" });
  if (sub === "admin/users" && req.method === "POST") {
    if (bearer !== SERVICE_KEY) return send(res, 403, { code: 403, error_code: "not_admin", msg: "User not allowed" });
    try {
      const r = await pool.query(
        "insert into auth.users (email, encrypted_password, raw_user_meta_data) values (lower($1), $2, $3) returning *",
        [body.email, hashPw(body.password ?? ""), JSON.stringify(body.user_metadata ?? {})]);
      return send(res, 200, userJson(r.rows[0]));
    } catch (e) {
      if (e.code === "23505") return send(res, 422, { code: 422, error_code: "email_exists", msg: "A user with this email address has already been registered" });
      throw e;
    }
  }
  const m = sub.match(/^admin\/users\/([0-9a-f-]+)$/);
  if (m && req.method === "PUT") {
    if (bearer !== SERVICE_KEY) return send(res, 403, { code: 403, error_code: "not_admin", msg: "User not allowed" });
    if (body.ban_duration !== undefined) {
      const none = body.ban_duration === "none";
      await pool.query("update auth.users set banned_until = $2 where id=$1", [m[1], none ? null : new Date(Date.now() + 100 * 365 * 864e5)]);
    }
    if (body.password) await pool.query("update auth.users set encrypted_password=$2 where id=$1", [m[1], hashPw(body.password)]);
    return send(res, 200, userJson(await getUserRow(m[1])));
  }
  if (m && req.method === "DELETE") {
    if (bearer !== SERVICE_KEY) return send(res, 403, { code: 403, error_code: "not_admin", msg: "User not allowed" });
    await pool.query("delete from auth.users where id=$1", [m[1]]);
    return send(res, 200, {});
  }
  return send(res, 404, { code: 404, msg: `mock auth: ${req.method} ${sub} not implemented` });
}

/* ---------- Storage ---------- */
async function storage(req, res, url, rest_, bodyBuf) {
  const caller = callerFrom(req);
  try {
    // upload: POST /object/:bucket/<path>
    let m = rest_.match(/^object\/sign\/([^/]+)\/(.+)$/);
    if (m && req.method === "GET") {
      const [, bucket, file] = m;
      const tok = verify(url.searchParams.get("token"));
      if (!tok || tok.url !== `${bucket}/${decodeURIComponent(file)}`) return send(res, 400, { error: "invalid token" });
      const fp = path.join(STORAGE_DIR, bucket, decodeURIComponent(file));
      if (!fs.existsSync(fp)) return send(res, 404, { error: "not found" });
      return send(res, 200, fs.readFileSync(fp), { "content-type": "application/octet-stream" });
    }
    if (m && req.method === "POST") {
      const [, bucket, file] = m;
      const name = decodeURIComponent(file);
      const ok = await asCaller(caller, async (c) =>
        (await c.query("select 1 from storage.objects where bucket_id=$1 and name=$2", [bucket, name])).rowCount);
      if (!ok) return send(res, 400, { statusCode: "404", error: "not_found", message: "Object not found" });
      const exp = Math.floor(Date.now() / 1000) + (JSON.parse(bodyBuf.toString() || "{}").expiresIn ?? 3600);
      const token = sign({ url: `${bucket}/${name}`, exp });
      return send(res, 200, { signedURL: `/object/sign/${bucket}/${file}?token=${token}` });
    }
    m = rest_.match(/^object\/([^/]+)\/(.+)$/);
    if (m && req.method === "POST") {
      const [, bucket, file] = m;
      const name = decodeURIComponent(file);
      await asCaller(caller, async (c) => {
        await c.query("insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3)",
          [bucket, name, caller.claims.sub ?? null]);
      });
      const fp = path.join(STORAGE_DIR, bucket, name);
      fs.mkdirSync(path.dirname(fp), { recursive: true });
      fs.writeFileSync(fp, bodyBuf);
      return send(res, 200, { Key: `${bucket}/${name}`, Id: crypto.randomUUID() });
    }
    return send(res, 404, { message: `mock storage: ${req.method} ${rest_} not implemented` });
  } catch (e) {
    if (e.code === "42501") return send(res, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
    return pgError(res, e, caller);
  }
}

/* ---------- server ---------- */
http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return send(res, 204, undefined, { "access-control-allow-headers": "*", "access-control-allow-methods": "*" });
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const bodyBuf = await readBody(req);
  try {
    if (url.pathname.startsWith("/auth/v1/")) return await auth(req, res, url, url.pathname.slice(9), bodyBuf);
    if (url.pathname.startsWith("/rest/v1/")) return await rest(req, res, url, decodeURIComponent(url.pathname.slice(9)), bodyBuf);
    if (url.pathname.startsWith("/storage/v1/")) return await storage(req, res, url, url.pathname.slice(12), bodyBuf);
    if (url.pathname === "/health") return send(res, 200, { ok: true });
    return send(res, 404, { message: "not found" });
  } catch (e) {
    console.error(e);
    return send(res, 500, { message: String(e.message ?? e) });
  }
}).listen(PORT, () => console.log(`mock supabase on http://localhost:${PORT} (db ${process.env.PGDATABASE ?? "csm_dev"})`));
