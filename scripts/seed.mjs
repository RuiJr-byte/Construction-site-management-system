// Creates a demo project, a QR code, one manager, one engineer, two workers and some activities.
// Safe to run twice. Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// (read from the environment or from .env.local).   npm run seed
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  try {
    for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {}
}
loadEnv();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (in .env.local) first.");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const PASSWORD = process.env.SEED_PASSWORD ?? "Site-Demo-2026!";
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const must = (r, what) => { if (r.error) { console.error(`${what}:`, r.error.message); process.exit(1); } return r.data; };

let { data: project } = await sb.from("projects").select("*").limit(1).maybeSingle();
if (!project) {
  project = must(await sb.from("projects").insert({
    name: "Riverside Apartments - Block A", location: "Lot 14, Riverside Avenue",
    description: "Eight-storey residential block with a basement car park.",
    start_date: day(-60), end_date: day(200), status: "active", timezone: "Europe/Lisbon", work_start: "08:00",
  }).select().single(), "project");
  console.log("Created project:", project.name);
}

const people = [
  ["manager@site.test", "Maria Santos", "EMP-001", "manager"],
  ["engineer@site.test", "Eli Costa", "EMP-002", "engineer"],
  ["worker1@site.test", "Will Ferreira", "EMP-101", "worker"],
  ["worker2@site.test", "Wanda Silva", "EMP-102", "worker"],
];
const ids = {};
for (const [email, name, emp, role] of people) {
  const { data: existing } = await sb.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) { ids[role + email] = existing.id; continue; }
  const created = await sb.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } });
  if (created.error) { console.error(email, created.error.message); process.exit(1); }
  must(await sb.rpc("admin_register_member", {
    p_user: created.data.user.id, p_project: project.id, p_full_name: name, p_email: email,
    p_employee_id: emp, p_phone: null, p_role: role,
  }), "register " + email);
  ids[role + email] = created.data.user.id;
  console.log("Created", role, email);
}
const eng = ids["engineerengineer@site.test"];
const mgr = ids["managermanager@site.test"];

const { count } = await sb.from("qr_codes").select("id", { count: "exact", head: true }).eq("project_id", project.id);
if (!count) {
  const qr = must(await sb.from("qr_codes").insert({ project_id: project.id, label: "Main gate" }).select().single(), "qr");
  console.log("Created QR code:", qr.code_value);
}

const { count: actCount } = await sb.from("activities").select("id", { count: "exact", head: true }).eq("project_id", project.id);
if (!actCount) {
  const rows = [
    ["Site clearance and hoarding", "Remove vegetation, install perimeter hoarding.", -60, -45, -58, -44, "completed", 100, null, "Whole site", true],
    ["Excavation and basement slab", "Bulk excavation, shoring and blinding.", -44, -10, -43, null, "in_progress", 80, null, "Basement", false],
    ["Piling", "Bored piles for the tower core.", -40, -5, -38, null, "delayed", 55, "Rig breakdown, replacement arrives next week.", "Core", false],
    ["Ground floor columns and slab", "Formwork, rebar and pour.", -5, 30, -2, null, "in_progress", 25, null, "Level 0", true],
    ["Level 1-3 structural frame", "Repeat floor cycle.", 25, 90, null, null, "pending", 0, null, "Levels 1-3", false],
    ["Drainage and utilities trench", "Foul and storm drains, water and power ducts.", -3, 4, -3, null, "in_progress", 60, null, "East boundary", false],
    ["Site offices and welfare", "Offices, canteen and wash facilities.", 5, 20, null, null, "pending", 0, null, "Entrance", false],
  ];
  const payload = rows.map(([name, description, ps, pe, as, ae, status, progress_pct, delay_reason, site_area, is_milestone]) => ({
    project_id: project.id, name, description, planned_start: day(ps), planned_end: day(pe),
    actual_start: as === null ? null : day(as), actual_end: ae === null ? null : day(ae),
    status, progress_pct, delay_reason, site_area, is_milestone, engineer_id: eng, created_by: mgr,
  }));
  must(await sb.from("activities").insert(payload), "activities");
  console.log("Created", payload.length, "activities");
}
console.log("\nDemo logins (password for all: " + PASSWORD + ")");
for (const [email, , , role] of people) console.log(" ", role.padEnd(9), email);
