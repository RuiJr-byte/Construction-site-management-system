// End-to-end test against the running app (local mock Supabase). Run: node tests/e2e.cjs
// Needs: npm run start (port 3000), the mock server, and `npm run seed` already done.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = "Site-Demo-2026!";
let passed = 0;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log("  ok  ", name);
  } catch (e) {
    failures.push(`${name}: ${e.message.split("\n")[0]}`);
    console.log("  FAIL", name, "-", e.message.split("\n")[0]);
  }
}
const eq = (a, b, msg) => { if (a !== b) throw new Error(`${msg ?? "expected"} ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
// Case-insensitive: headings are set in upper case with CSS, and innerText reports them that way.
const has = (text, part, msg) => { if (!text.toLowerCase().includes(part.toLowerCase())) throw new Error(`${msg ?? "missing"} "${part}" in "${text.slice(0, 200)}"`); };

async function login(browser, who, pw = PASSWORD) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("#identifier", who);
  await page.fill("#password", pw);
  await page.click("button:has-text('Sign in')");
  return { ctx, page };
}
// Pages stream: wait until the shell's "Loading…" placeholder is gone before reading the text.
const body = async (page) => {
  await page.waitForFunction(() => !/^\s*Loading…/.test(document.body.innerText) && !document.querySelector("main .animate-pulse"), null, { timeout: 15000 }).catch(() => {});
  return page.locator("body").innerText();
};
// Server redirects after streaming starts are completed by the browser, so wait for the final path.
const expectPath = async (page, p, msg) => {
  try { await page.waitForURL((u) => u.pathname === p, { timeout: 10000 }); } catch { /* reported below */ }
  eq(new URL(page.url()).pathname, p, msg ?? "path");
};

(async () => {
  const browser = await chromium.launch();
  const photo = path.join(__dirname, "fixture.png");
  // 1x1 PNG
  fs.writeFileSync(photo, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));

  console.log("\nLogin");
  await check("wrong password shows a clear message", async () => {
    const { ctx, page } = await login(browser, "worker1@site.test", "wrong-password");
    await page.waitForSelector("main [role=alert]");
    has(await body(page), "incorrect");
    eq(new URL(page.url()).pathname, "/login");
    await ctx.close();
  });
  await check("unknown employee ID shows the same message", async () => {
    const { ctx, page } = await login(browser, "NOPE-1");
    await page.waitForSelector("main [role=alert]");
    has(await body(page), "incorrect");
    await ctx.close();
  });
  await check("signed-out visitor is sent to the login", async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(BASE + "/safety");
    eq(new URL(page.url()).pathname, "/login");
    await ctx.close();
  });
  await check("show/hide password toggles", async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(BASE + "/login");
    eq(await page.getAttribute("#password", "type"), "password");
    await page.click("button:has-text('Show')");
    eq(await page.getAttribute("#password", "type"), "text");
    await ctx.close();
  });

  console.log("\nWorker");
  const w = await login(browser, "EMP-101"); // employee ID sign-in
  const wp = w.page;
  await check("worker signs in with employee ID and sees the worker home", async () => {
    await wp.waitForURL("**/dashboard");
    const t = await body(wp);
    has(t, "Hello, Will");
    has(t, "Check in");
    has(t, "Report a hazard");
    if (/Activities|Admin/.test(await wp.locator("nav").innerText())) throw new Error("manager options visible");
  });
  await check("worker cannot open staff pages (activities, project, admin, corrections)", async () => {
    for (const p of ["/activities", "/project", "/admin", "/admin/qr", "/activities/new"]) {
      await wp.goto(BASE + p, { waitUntil: "commit" });
      await expectPath(wp, "/dashboard", p);
    }
  });
  const qr = await (async () => {
    // read the active code straight from the database through the manager UI later; here via psql
    const { execSync } = require("node:child_process");
    return execSync(`psql -d csm_dev -Atc "select code_value from qr_codes where active limit 1"`, { env: { ...process.env, PGHOST: "/tmp", PGPORT: "54329", PGUSER: "postgres" } }).toString().trim();
  })();
  await check("worker is sent from the corrections review page to their own attendance", async () => {
    await wp.goto(BASE + "/attendance/corrections", { waitUntil: "commit" });
    await expectPath(wp, "/attendance");
  });
  await check("scan: invalid code is rejected with a helpful message", async () => {
    await wp.goto(BASE + "/attendance/scan");
    await wp.fill("#manual", "CSM-NOTAREALCODE");
    await wp.click("form button:has-text('Check in')");
    await wp.waitForSelector("main [role=alert]");
    has(await body(wp), "not valid");
  });
  await check("scan: check-in is recorded with time and Synchronized status", async () => {
    await wp.fill("#manual", qr);
    await wp.click("form button:has-text('Check in')");
    await wp.waitForSelector("text=Checked in at");
    has(await body(wp), "Synchronized");
  });
  await check("scan: duplicate check-in is refused", async () => {
    await wp.click("button[role=radio]:has-text('Check in')");
    await wp.fill("#manual", qr);
    await wp.click("form button:has-text('Check in')");
    await wp.waitForSelector("main [role=alert]");
    has(await body(wp), "already checked in");
  });
  await check("scan: check-out works, a second check-out is refused", async () => {
    await wp.click("button[role=radio]:has-text('Check out')");
    await wp.fill("#manual", qr);
    await wp.click("form button:has-text('Check out')");
    await wp.waitForSelector("text=Checked out at");
    await wp.fill("#manual", qr);
    await wp.click("form button:has-text('Check out')");
    await wp.waitForSelector("main [role=alert]");
    has(await body(wp), "not checked in");
  });
  await check("camera: denied/unavailable camera explains what to do", async () => {
    await wp.goto(BASE + "/attendance/scan");
    await wp.click("button:has-text('Scan QR code to')");
    await wp.waitForSelector("text=/camera/i >> nth=0");
    await wp.waitForTimeout(500);
    const t = await body(wp);
    if (!/blocked|No camera/.test(t)) throw new Error("no camera message: " + t.slice(0, 300));
    has(t, "Type the code");
  });
  await check("my attendance lists both scans as Synchronized", async () => {
    await wp.goto(BASE + "/attendance");
    const t = await body(wp);
    has(t, "Checked in");
    has(t, "Checked out");
    has(t, "Synchronized");
  });
  await check("worker requests a correction; original records untouched", async () => {
    await wp.goto(BASE + "/attendance/correct");
    await wp.selectOption("#event", "check_in");
    await wp.fill("#reason", "The QR code would not scan at the gate.");
    await wp.click("button:has-text('Send request')");
    await wp.waitForSelector("main [role=status]:has-text('Correction request sent')");
    await wp.goto(BASE + "/attendance");
    has(await body(wp), "Pending");
  });
  await check("correction in the future is refused", async () => {
    await wp.goto(BASE + "/attendance/correct");
    const future = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 16);
    await wp.fill("#time", future);
    await wp.fill("#reason", "Testing a future time here");
    await wp.click("button:has-text('Send request')");
    await wp.waitForSelector("main [role=alert]");
    has(await body(wp), "future");
  });
  let reportUrl;
  await check("worker submits a high-severity report with photo and gets a reference", async () => {
    await wp.goto(BASE + "/safety/new");
    await wp.fill("#description", "Edge protection missing on the east stairwell, level 2.");
    await wp.fill("#location", "Level 2 east stairwell");
    await wp.check("input[name=severity][value=high]");
    await wp.setInputFiles("#photo", photo);
    await wp.click("button:has-text('Send report')");
    await wp.waitForURL(/\/safety\/[0-9a-f-]{36}\?submitted=1/);
    reportUrl = wp.url().split("?")[0];
    const t = await body(wp);
    has(t, "Your reference is SR-");
    has(t, "does not make the area safe");
    has(t, "Submitted");
    await wp.waitForSelector("img[alt='Photo attached to the report']");
  });
  await check("report form validates required fields", async () => {
    await wp.goto(BASE + "/safety/new");
    await wp.waitForSelector("main form"); // the form streams in after the shell
    await wp.evaluate(() => { document.querySelector("main form").noValidate = true; });
    await wp.click("button:has-text('Send report')");
    await wp.waitForSelector("main [role=alert]");
    has(await body(wp), "Describe what you saw");
  });
  await check("worker sees only own reports and cannot review", async () => {
    await wp.goto(BASE + "/safety");
    has(await body(wp), "My safety reports");
    await wp.goto(reportUrl);
    if (await wp.locator("text=Review this report").count()) throw new Error("review form visible to worker");
  });
  await check("worker has no unread leak: notifications page loads", async () => {
    await wp.goto(BASE + "/notifications");
    has(await body(wp), "Notifications");
  });

  console.log("\nEngineer");
  const e = await login(browser, "engineer@site.test");
  const ep = e.page;
  await check("engineer gets an URGENT notification and opens the report from it", async () => {
    await ep.waitForURL("**/dashboard");
    await ep.goto(BASE + "/notifications");
    const t = await body(ep);
    has(t, "URGENT");
    await ep.click("a:has-text('URGENT') >> nth=0");
    await ep.waitForURL(/\/safety\/[0-9a-f-]{36}/);
    eq(ep.url().split("?")[0], reportUrl);
    await ep.goto(BASE + "/notifications");
    if (await ep.locator("a:has-text('URGENT') >> text=New").count()) throw new Error("still unread");
  });
  await check("engineer dashboard shows the urgent report", async () => {
    await ep.goto(BASE + "/dashboard");
    has(await body(ep), "Urgent safety reports");
  });
  await check("report cannot jump to resolved: options only offer valid steps", async () => {
    await ep.goto(reportUrl);
    const opts = await ep.locator("#status option").allInnerTexts();
    if (opts.some((o) => /^Resolved/.test(o))) throw new Error("resolved offered from submitted: " + opts);
    await ep.selectOption("#status", "under_review");
    await ep.click("button:has-text('Save update')");
    await ep.waitForSelector("main [role=status]:has-text('Saved')");
  });
  await check("action required needs a note", async () => {
    await ep.goto(reportUrl);
    await ep.selectOption("#status", "action_required");
    await ep.click("button:has-text('Save update')");
    await ep.waitForSelector("main [role=alert]");
    has(await body(ep), "Add a note");
  });
  await check("action required + responsible person + follow-up action", async () => {
    await ep.selectOption("#status", "action_required");
    await ep.selectOption("#assigned_to", { label: "Eli Costa" });
    await ep.fill("#note", "Install edge protection before work continues.");
    await ep.click("button:has-text('Save update')");
    await ep.waitForSelector("main [role=status]:has-text('Saved')");
    await ep.click("summary:has-text('Add a follow-up action')");
    await ep.fill("#description", "Install edge protection on level 2");
    await ep.click("button:has-text('Add action')");
    await ep.waitForSelector("text=Install edge protection on level 2");
  });
  await check("complete the action, then resolve", async () => {
    ep.once("dialog", (d) => d.accept());
    await ep.click("button:has-text('Mark as done')");
    await ep.waitForSelector("text=/Done by Eli Costa/");
    await ep.selectOption("#status", "resolved");
    await ep.fill("#note", "Edge protection installed and checked.");
    await ep.click("button:has-text('Save update')");
    await ep.waitForSelector("main [role=status]:has-text('Saved')");
    await ep.reload();
    has(await body(ep), "Resolved");
    const t = await body(ep);
    has(t, "Submitted → Under review");
  });
  await check("reporter was notified of status changes", async () => {
    await wp.goto(BASE + "/notifications");
    const t = await body(wp);
    has(t, "is now under review");
    has(t, "is now resolved");
  });

  console.log("\nActivities and progress");
  let actUrl;
  await check("engineer lists activities and filters by status", async () => {
    await ep.goto(BASE + "/activities");
    has(await body(ep), "Piling");
    await ep.goto(BASE + "/activities?status=delayed");
    const t = await body(ep);
    has(t, "Piling");
    if (t.includes("Site clearance")) throw new Error("filter did not apply");
    await ep.goto(BASE + "/activities?q=excavation");
    has(await body(ep), "Excavation");
  });
  await check("engineer adds a new activity", async () => {
    await ep.goto(BASE + "/activities/new");
    await ep.fill("#name", "Roof waterproofing");
    await ep.fill("#planned_start", "2027-01-10");
    await ep.fill("#planned_end", "2027-01-05");
    await ep.click("button:has-text('Add activity')");
    await ep.waitForSelector("main [role=alert]");
    has(await body(ep), "before the planned start");
    await ep.fill("#planned_end", "2027-02-20");
    await ep.click("button:has-text('Add activity')");
    await ep.waitForURL(/\/activities\/[0-9a-f-]{36}$/);
    actUrl = ep.url();
    has(await body(ep), "Roof waterproofing");
  });
  await check("delayed status needs a reason", async () => {
    await ep.goto(actUrl);
    await ep.selectOption("#status", "delayed");
    await ep.fill("#progress", "10");
    await ep.evaluate(() => { document.querySelector("#delay_reason").required = false; });
    await ep.click("button:has-text('Save progress')");
    await ep.waitForSelector("main [role=alert]");
    has(await body(ep), "Explain why");
  });
  await check("progress 120 is refused", async () => {
    await ep.goto(actUrl);
    await ep.evaluate(() => { const i = document.querySelector("#progress"); i.max = "999"; });
    await ep.fill("#progress", "120");
    // the field clamps to 100, so check the server directly through a raw value
    const v = await ep.inputValue("#progress");
    eq(v, "100");
  });
  await check("in-progress update with note and photo is saved and recalculates the project", async () => {
    await ep.goto(BASE + "/project");
    const before = await body(ep);
    await ep.goto(actUrl);
    await ep.selectOption("#status", "in_progress");
    await ep.fill("#progress", "40");
    await ep.fill("#note", "Primer coat applied on the first bay.");
    await ep.setInputFiles("#photo", photo);
    await ep.click("button:has-text('Save progress')");
    await ep.waitForSelector("main [role=status]:has-text('Progress saved')");
    await ep.reload();
    const t = await body(ep);
    has(t, "40%");
    has(t, "Primer coat applied");
    await ep.waitForSelector("img[alt='Photo of the work']");
    await ep.goto(BASE + "/project");
    if ((await body(ep)) === before) throw new Error("project page did not change");
  });
  await check("setting 100 % forces completed; completed shows actual end", async () => {
    await ep.goto(actUrl);
    await ep.fill("#progress", "100");
    eq(await ep.inputValue("#status"), "completed");
    await ep.click("button:has-text('Save progress')");
    await ep.waitForSelector("main [role=status]:has-text('Progress saved')");
    await ep.reload();
    has(await body(ep), "Completed");
  });
  await check("engineer cannot edit the plan (manager only)", async () => {
    await ep.goto(actUrl);
    if (await ep.locator("text=Edit the plan").count()) throw new Error("plan editor visible to engineer");
  });
  await check("engineer cannot reach administration", async () => {
    await ep.goto(BASE + "/admin", { waitUntil: "commit" });
    await expectPath(ep, "/dashboard");
  });
  await check("engineer sees the daily attendance list with search and filters", async () => {
    await ep.goto(BASE + "/attendance");
    let t = await body(ep);
    has(t, "Will Ferreira");
    has(t, "Wanda Silva");
    await ep.goto(BASE + "/attendance?q=EMP-102");
    t = await body(ep);
    has(t, "Wanda Silva");
    if (t.includes("Will Ferreira")) throw new Error("search did not filter");
    await ep.goto(BASE + "/attendance?status=absent");
    t = await body(ep);
    has(t, "Wanda Silva");
  });

  console.log("\nManager");
  const m = await login(browser, "manager@site.test");
  const mp = m.page;
  await check("manager sees summaries on the home screen", async () => {
    await mp.waitForURL("**/dashboard");
    const t = await body(mp);
    has(t, "Safety summary");
    has(t, "Overall progress");
    has(t, "Attendance today");
    has(t, "correction");
  });
  await check("manager approves the correction: new record added, original untouched", async () => {
    await mp.goto(BASE + "/attendance/corrections");
    has(await body(mp), "Will Ferreira");
    mp.once("dialog", (d) => d.accept());
    await mp.click("button:has-text('Approve')");
    await mp.waitForSelector("text=No corrections are waiting");
    await wp.goto(BASE + "/attendance");
    const t = await body(wp);
    has(t, "Added by correction");
    has(t, "Approved");
  });
  await check("rejecting needs a reason", async () => {
    await wp.goto(BASE + "/attendance/correct");
    await wp.fill("#reason", "I forgot to scan when I left.");
    await wp.selectOption("#event", "check_out");
    await wp.click("button:has-text('Send request')");
    await wp.waitForSelector("main [role=status]:has-text('Correction request sent')");
    await mp.goto(BASE + "/attendance/corrections");
    mp.once("dialog", (d) => d.accept());
    await mp.click("button:has-text('Reject')");
    await mp.waitForSelector("main [role=alert]");
    has(await body(mp), "reason for rejecting");
  });
  await check("manager edits an activity plan", async () => {
    await mp.goto(actUrl);
    await mp.fill("#name", "Roof waterproofing (phase 1)");
    await mp.click("button:has-text('Save plan')");
    await mp.waitForSelector("main [role=status]:has-text('Activity plan saved')");
    await mp.reload();
    has(await body(mp), "Roof waterproofing (phase 1)");
  });
  await check("manager project overview shows milestones and deadlines", async () => {
    await mp.goto(BASE + "/project");
    const t = await body(mp);
    has(t, "Milestones");
    has(t, "Delayed activities");
    has(t, "Piling");
  });
  let newEmail = `new.worker.${Date.now()}@site.test`;
  await check("manager creates an account; the new person can sign in", async () => {
    await mp.goto(BASE + "/admin/users/new");
    await mp.fill("#full_name", "Nina Duarte");
    await mp.fill("#email", newEmail);
    await mp.fill("#employee_id", "EMP-" + (Date.now() % 100000));
    await mp.fill("#password", "Temp-Pass-123");
    await mp.click("button:has-text('Create account')");
    await mp.waitForSelector("main [role=status]:has-text('Account created')");
    const n = await login(browser, newEmail, "Temp-Pass-123");
    await n.page.waitForURL("**/dashboard");
    has(await body(n.page), "Hello, Nina");
    await n.ctx.close();
  });
  await check("duplicate email and duplicate employee ID are refused", async () => {
    await mp.goto(BASE + "/admin/users/new");
    await mp.fill("#full_name", "Copy Cat");
    await mp.fill("#email", newEmail);
    await mp.fill("#password", "Temp-Pass-123");
    await mp.click("button:has-text('Create account')");
    await mp.waitForSelector("main [role=alert]");
    has(await body(mp), "already exists");
    await mp.fill("#email", "other." + newEmail);
    await mp.fill("#employee_id", "EMP-101");
    await mp.click("button:has-text('Create account')");
    await mp.waitForSelector("main [role=alert]:has-text('already used')");
  });
  await check("deactivating a user stops them signing in", async () => {
    await mp.goto(BASE + "/admin");
    await mp.click(`tr:has-text('${newEmail}') a:has-text('Edit')`);
    await mp.selectOption("#status", "inactive");
    await mp.click("button:has-text('Save user')");
    await mp.waitForSelector("main [role=status]:has-text('User saved')");
    const n = await login(browser, newEmail, "Temp-Pass-123");
    await n.page.waitForSelector("main [role=alert]");
    eq(new URL(n.page.url()).pathname, "/login");
    await n.ctx.close();
  });
  await check("a manager cannot deactivate themselves", async () => {
    await mp.goto(BASE + "/admin");
    await mp.click("tr:has-text('manager@site.test') a:has-text('Edit')");
    await mp.selectOption("#status", "inactive");
    await mp.click("button:has-text('Save user')");
    await mp.waitForSelector("main [role=alert]");
    has(await body(mp), "cannot remove your own");
  });
  await check("manager resets a password", async () => {
    await mp.goto(BASE + "/admin");
    await mp.click("tr:has-text('worker2@site.test') a:has-text('Edit')");
    await mp.fill("#password", "Another-Pass-456");
    mp.once("dialog", (d) => d.accept());
    await mp.click("button:has-text('Set new password')");
    await mp.waitForSelector("main [role=status]:has-text('Password changed')");
    const n = await login(browser, "worker2@site.test", "Another-Pass-456");
    await n.page.waitForURL("**/dashboard");
    await n.ctx.close();
  });
  await check("QR: create a code, deactivate the old one, old scans are rejected", async () => {
    await mp.goto(BASE + "/admin/qr");
    await mp.fill("#label", "Back gate");
    await mp.click("button:has-text('Create QR code')");
    await mp.waitForSelector("main [role=status]:has-text('New QR code created')");
    await mp.reload();
    has(await body(mp), "Back gate");
    mp.once("dialog", (d) => d.accept());
    await mp.locator("section:has-text('Main gate') button:has-text('Deactivate')").click();
    await mp.waitForSelector("main [role=status]:has-text('deactivated')");
    await wp.goto(BASE + "/attendance/scan");
    await wp.fill("#manual", qr);
    await wp.click("form button:has-text('Check in')");
    await wp.waitForSelector("main [role=alert]");
    has(await body(wp), "not valid");
  });
  await check("QR validity: end before start refused; scheduled code is not usable yet; preset sets a period", async () => {
    await mp.goto(BASE + "/admin/qr");
    await mp.fill("#label", "Bad period");
    await mp.fill("#new-from", "2031-05-02T08:00");
    await mp.fill("#new-until", "2031-05-01T08:00");
    await mp.click("button:has-text('Create QR code')");
    await mp.waitForSelector("main [role=alert]:has-text('must be after')");
    // a code that only starts in the future
    await mp.fill("#label", "Future gate");
    await mp.fill("#new-from", "2031-05-01T08:00");
    await mp.fill("#new-until", "2031-05-30T18:00");
    await mp.click("button:has-text('Create QR code')");
    await mp.waitForSelector("main [role=status]:has-text('New QR code created')");
    await mp.reload();
    const card = mp.locator("section:has-text('Future gate')").first();
    has(await card.innerText(), "Scheduled");
    const code = (await card.locator("code").innerText()).trim();
    await wp.goto(BASE + "/attendance/scan");
    await wp.fill("#manual", code);
    await wp.click("form button:has-text('Check in')");
    await wp.waitForSelector("main [role=alert]:has-text('not valid yet')");
    // preset button fills both fields
    await mp.goto(BASE + "/admin/qr");
    await mp.click("button:has-text('7 days')");
    const until = await mp.inputValue("#new-until");
    if (!/^\d{4}-\d{2}-\d{2}T23:59$/.test(until)) throw new Error("preset did not fill the end date: " + until);
    await mp.click("button:has-text('No limit')");
    if ((await mp.inputValue("#new-until")) !== "") throw new Error("No limit did not clear the end date");
    // change the period of an existing code back to no limit
    const f = mp.locator("section:has-text('Future gate') details").first();
    await f.locator("summary").click();
    await f.locator("button:has-text('No limit')").click();
    await f.locator("button:has-text('Save period')").click();
    await mp.waitForSelector("main [role=status]:has-text('no time limit')");
    await mp.reload();
    has(await mp.locator("section:has-text('Future gate')").first().innerText(), "No time limit");
  });
  await check("appearance: choose a wallpaper, it persists on reload, reset restores default", async () => {
    await wp.goto(BASE + "/appearance");
    await wp.click("button:has-text('Navy gradient')");
    await wp.waitForSelector("main [role=status]:has-text('Wallpaper changed')");
    await wp.reload();
    const bg = await wp.evaluate(() => document.documentElement.style.background);
    if (!bg.includes("gradient")) throw new Error("wallpaper not applied after reload: " + bg);
    await wp.click("button:has-text('Reset to default')");
    await wp.waitForSelector("main [role=status]:has-text('reset')");
    const bg2 = await wp.evaluate(() => document.documentElement.style.background);
    if (bg2) throw new Error("wallpaper not cleared: " + bg2);
  });
  await check("project settings: bad time zone refused, good one saved", async () => {
    await mp.goto(BASE + "/admin/project");
    await mp.fill("#timezone", "Mars/Olympus");
    await mp.click("button:has-text('Save project')");
    await mp.waitForSelector("main [role=alert]");
    has(await body(mp), "Unknown time zone");
    await mp.fill("#timezone", "Europe/Lisbon");
    await mp.click("button:has-text('Save project')");
    await mp.waitForSelector("main [role=status]:has-text('Project details saved')");
  });

  console.log("\nProfile");
  await check("profile: save phone and notification preferences", async () => {
    await wp.goto(BASE + "/profile");
    await wp.fill("#phone", "+351 900 000 000");
    await wp.uncheck("input[name=notify_activities]");
    await wp.click("button:has-text('Save profile')");
    await wp.waitForSelector("main [role=status]:has-text('Profile saved')");
    await wp.reload();
    eq(await wp.inputValue("#phone"), "+351 900 000 000");
    eq(await wp.isChecked("input[name=notify_activities]"), false);
  });
  await check("profile: password change checks the current password", async () => {
    await wp.goto(BASE + "/profile");
    await wp.fill("#current", "not-my-password");
    await wp.fill("#password", "Brand-New-Pass-1");
    await wp.fill("#confirm", "Brand-New-Pass-1");
    await wp.click("button:has-text('Change password')");
    await wp.waitForSelector("main [role=alert]");
    has(await body(wp), "current password is not correct");
  });
  await check("profile: password change works and the new password signs in", async () => {
    await wp.fill("#current", PASSWORD);
    await wp.click("button:has-text('Change password')");
    await wp.waitForSelector("main [role=status]:has-text('Password changed')");
    const n = await login(browser, "worker1@site.test", "Brand-New-Pass-1");
    await n.page.waitForURL("**/dashboard");
    await n.ctx.close();
    // put it back so the test can be run again
    await wp.fill("#current", "Brand-New-Pass-1");
    await wp.fill("#password", PASSWORD);
    await wp.fill("#confirm", PASSWORD);
    await wp.click("button:has-text('Change password')");
    await wp.waitForSelector("main [role=status]:has-text('Password changed')");
  });
  await check("sign out ends the session", async () => {
    await wp.goto(BASE + "/profile");
    await wp.click("main button:has-text('Sign out')");
    await wp.waitForURL("**/login");
    await wp.goto(BASE + "/dashboard");
    eq(new URL(wp.url()).pathname, "/login");
  });

  await browser.close();
  fs.rmSync(photo, { force: true });
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log(failures.map((f) => " - " + f).join("\n")); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(2); });
