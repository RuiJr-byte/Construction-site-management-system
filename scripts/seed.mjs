// Creates a demo project, a QR code, one manager, one engineer, two workers, activities,
// site equipment, daily site reports and worker task assignments.
// Safe to run twice. Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// (read from the environment, .env.local or .env).   npm run seed
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    try {
      for (const line of fs.readFileSync(file, "utf8").split("\n")) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    } catch {}
  }
}
loadEnv();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (in .env.local or .env) first.");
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
  if (existing) { ids[email] = existing.id; continue; }
  const created = await sb.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } });
  if (created.error) { console.error(email, created.error.message); process.exit(1); }
  must(await sb.rpc("admin_register_member", {
    p_user: created.data.user.id, p_project: project.id, p_full_name: name, p_email: email,
    p_employee_id: emp, p_phone: null, p_role: role,
  }), "register " + email);
  ids[email] = created.data.user.id;
  console.log("Created", role, email);
}
const mgr = ids["manager@site.test"];
const eng = ids["engineer@site.test"];
const w1 = ids["worker1@site.test"];
const w2 = ids["worker2@site.test"];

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

const { data: allActivities } = await sb.from("activities").select("id, name, site_area").eq("project_id", project.id);
const actByName = Object.fromEntries((allActivities ?? []).map((a) => [a.name, a]));

const { count: eqCount } = await sb.from("equipment").select("id", { count: "exact", head: true }).eq("project_id", project.id);
if (!eqCount) {
  const eqRows = must(await sb.from("equipment").insert([
    {
      project_id: project.id, name: "Tower Crane TC-01", category: "Lifting & cranes", asset_code: "EQ-CRN-01",
      status: "in_use", location: "Level 0", operator_id: w1, notes: "Daily wind-speed check completed at 07:45.", created_by: eng,
    },
    {
      project_id: project.id, name: "Concrete Boom Pump CP-02", category: "Concrete & earthworks", asset_code: "EQ-PMP-02",
      status: "available", location: "North yard", operator_id: null, notes: "Washed out and ready for Level 0 slab pour.", created_by: eng,
    },
    {
      project_id: project.id, name: "Hydraulic Piling Rig PR-04", category: "Heavy machinery", asset_code: "EQ-PIL-04",
      status: "under_maintenance", location: "Core", operator_id: null, notes: "Rotary head hydraulic seal leak awaiting replacement part.", created_by: eng,
    },
    {
      project_id: project.id, name: "Diesel Generator 100 kVA", category: "Power & generators", asset_code: "EQ-GEN-01",
      status: "in_use", location: "Entrance compound", operator_id: w2, notes: "Fuel at 75 %; next service at 500 h.", created_by: mgr,
    },
    {
      project_id: project.id, name: "Mobile Scissor Lift SL-07", category: "Scaffolding & access", asset_code: "EQ-LFT-07",
      status: "available", location: "Basement", operator_id: null, notes: "Battery charged overnight.", created_by: eng,
    },
  ]).select(), "equipment");

  const rig = eqRows.find((e) => e.asset_code === "EQ-PIL-04");
  if (rig) {
    must(await sb.from("equipment_logs").insert({
      equipment_id: rig.id, project_id: project.id, author_id: eng, kind: "fault",
      status_after: "under_maintenance", location: "Core", note: "Hydraulic pressure drop on rotary head; technician scheduled.",
    }), "equipment_logs");
  }
  console.log("Created", eqRows.length, "equipment items");
}

const { data: allEq } = await sb.from("equipment").select("id, asset_code").eq("project_id", project.id);
const eqIds = (allEq ?? []).slice(0, 2).map((e) => e.id);

const { count: drCount } = await sb.from("daily_reports").select("id", { count: "exact", head: true }).eq("project_id", project.id);
if (!drCount) {
  const actIds = [actByName["Ground floor columns and slab"]?.id, actByName["Drainage and utilities trench"]?.id].filter(Boolean);
  must(await sb.from("daily_reports").insert([
    {
      project_id: project.id, report_date: day(-1), author_id: eng, weather: "cloudy", temperature_c: 17,
      site_conditions: "Dry access road, light morning breeze.",
      work_completed: "Completed rebar tying for Grid A-D columns on Level 0 and laid 18 m of storm drainage pipe along the east boundary.",
      activity_ids: actIds, equipment_ids: eqIds, workers_on_site: 3,
      equipment_summary: "Tower Crane TC-01 (6.5 h), Generator 100 kVA (8 h).",
      issues_delays: "Piling Rig PR-04 remains under maintenance awaiting replacement hydraulic seal.",
      safety_observations: "Morning toolbox talk held on working near open trenches; edge barriers inspected.",
    },
    {
      project_id: project.id, report_date: day(0), author_id: eng, weather: "clear", temperature_c: 20,
      site_conditions: "Clear skies, good visibility across crane radius.",
      work_completed: "Shuttering erected on Level 0 north columns and backfilling started on east drainage trench section 1.",
      activity_ids: actIds, equipment_ids: eqIds, workers_on_site: 3,
      equipment_summary: "Tower Crane TC-01 lifting column formwork panels.",
      issues_delays: null,
      safety_observations: "All harnesses and crane slings checked prior to lifting.",
    },
  ]), "daily_reports");
  console.log("Created 2 daily site reports");
}

const { count: tkCount } = await sb.from("task_assignments").select("id", { count: "exact", head: true }).eq("project_id", project.id);
if (!tkCount && w1 && w2) {
  must(await sb.from("task_assignments").insert([
    {
      project_id: project.id, activity_id: actByName["Ground floor columns and slab"]?.id ?? null,
      worker_id: w1, assigned_by: eng, title: "Install column formwork shutters (Grid A1–A4)",
      instructions: "Check plumb alignment and oil tie rods before closing shutters.", site_area: "Level 0",
      due_date: day(2), status: "in_progress",
    },
    {
      project_id: project.id, activity_id: actByName["Drainage and utilities trench"]?.id ?? null,
      worker_id: w2, assigned_by: eng, title: "Install trench edge barriers & warning signage",
      instructions: "Secure rigid barriers 1.2 m back from east trench edge along full 25 m run.", site_area: "East boundary",
      due_date: day(1), status: "assigned",
    },
    {
      project_id: project.id, activity_id: actByName["Excavation and basement slab"]?.id ?? null,
      worker_id: w1, assigned_by: mgr, title: "Clear blinding concrete curing sheets in Zone B",
      instructions: "Stack reusable sheets in the north storage bay.", site_area: "Basement",
      due_date: day(-1), status: "done", worker_note: "Cleared and stacked in North bay.", completed_at: new Date().toISOString(),
    },
  ]), "task_assignments");
  console.log("Created 3 worker task assignments");
}

console.log("\nDemo logins (password for all: " + PASSWORD + ")");
for (const [email, , , role] of people) console.log(" ", role.padEnd(9), email);
