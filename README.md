# Site Manager: Smart Construction Site Monitoring and Management System

Capstone project. Web app (Next.js 16 + Supabase) for attendance by QR code, activity progress and safety reports on a construction site, with three roles: **worker**, **site engineer / supervisor** and **project manager**.

## What it does

| Area | Worker | Engineer | Manager |
|---|---|---|---|
| Sign in (email or employee ID), reset password, profile, notifications, help | yes | yes | yes |
| Check in / out by scanning the site QR code (or typing the code) | yes | yes | yes |
| Own attendance history, correction requests | yes | yes | yes |
| Report hazards with photo; follow status by reference number | yes | yes | yes |
| Daily attendance list with search and filters | | yes | yes |
| Activities: add, update progress (0-100 %), status, delay reason, photos | | yes | yes |
| Review safety reports, assign, follow-up actions, status workflow | | yes | yes |
| Project overview, milestones, deadlines, summaries | | yes | yes |
| Approve / reject attendance corrections, edit activity plans | | | yes |
| Create and deactivate users, roles, QR codes, project settings | | | yes |

Business rules (one check-in at a time, no future or duplicate scans, delayed needs a reason, completed = 100 %, resolved safety reports need a note, corrections add a new record and never edit the original, role-based row security) are enforced **in the database** (`supabase/migrations`), not only in the screens.

## Run it with your Supabase project

1. Create a Supabase project. In **Authentication > Providers > Email** turn **off "Allow new users to sign up"** (accounts are created by the manager).
2. Run the files in `supabase/migrations` **in order** in the SQL editor (or `supabase db push`): first `20261122000000_release1.sql` (also creates the private `photos` storage bucket), then `20261127000000_qr_validity.sql` (validity period for QR codes). Run each file only once.
3. Copy `.env.example` to `.env.local` and fill in the URL, the publishable key and the **service role key** (server only).
4. `npm install`
5. Create the first project and manager: `node scripts/seed.mjs` creates demo data (project, 1 manager, 1 engineer, 2 workers, a QR code, activities). For real use, create your own project row and a first manager account, then add everyone else from **Admin > Users**.
6. `npm run dev` and open http://localhost:3000.

Demo logins from the seed (password `Site-Demo-2026!`): `manager@site.test`, `engineer@site.test`, `worker1@site.test` (employee ID `EMP-101`), `worker2@site.test`.

Print the QR code from **Admin > QR codes** and place it at the entrance. On phones the camera needs HTTPS (any hosted deployment; `localhost` also works).

## Tests

- Database rules and security: `bash supabase/tests/run.sh` (101 checks, needs a local Postgres).
- End to end in a real browser: `npm run build && npm run start`, then `node tests/e2e.cjs` (51 checks across the three roles). These ran against a local stand-in for Supabase (`tools/mock-supabase`) because the real service was not reachable from the build environment, so do one smoke test against your real project.

## Known limits (Release 1)

- No offline queue: if the phone has no signal a scan is **not recorded** and the screen says so (nothing is ever shown as confirmed before the server confirms it).
- Notifications are in-app only (no email/SMS/push). Language is English only.
- Photos are limited to 8 MB each.

## QR validity, appearance

- A QR code can have a **valid from / valid until** period (project time zone; both optional). Outside it, check-in is refused with a clear message; people already on site can still check out, and a manager can change the period or deactivate the code at any time.
- **Appearance** (side menu): wallpaper presets, a custom colour or your own picture. The choice is stored in the browser of that device only.
