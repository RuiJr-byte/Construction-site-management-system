# Site Manager: Smart Construction Site Monitoring and Management System

Capstone project. Web app (Next.js 16 + Supabase) for attendance by QR code, activity progress, equipment management, daily site reports, worker task assignments and safety reporting on a construction site, with three roles: **worker**, **site engineer / supervisor** and **project manager**.

## What it does

| Area | Worker | Engineer | Manager |
|---|---|---|---|
| Sign in (email or employee ID), reset password, profile, language (`EN`/`PT`), notifications, help | yes | yes | yes |
| Check in / out by scanning the site QR code (or typing the code) | yes | yes | yes |
| Own attendance history, correction requests | yes | yes | yes |
| View assigned tasks, start tasks & mark completed with notes | yes | yes | yes |
| View equipment availability & location; report equipment faults with photo | yes | yes | yes |
| Report hazards with photo (online or queued offline); follow status by reference number | yes | yes | yes |
| Daily attendance list with search, filters & CSV export | | yes | yes |
| Activities: add, update progress (0–100 %), status, delay reason, photos, assign worker tasks | | yes | yes |
| Equipment register: add items, update status/operator/location, log usage & maintenance | | yes | yes |
| Daily site reports: weather, site conditions, work completed, workforce, equipment & up to 4 photos | | yes | yes |
| Review safety reports, assign, follow-up actions, status workflow & live Realtime urgent alerts | | yes | yes |
| Project overview, Planned vs. Actual schedule charts, distributions, CSV exports & printable PDFs | | yes | yes |
| Approve / reject attendance corrections, edit activity & equipment details | | | yes |
| Create and deactivate users, roles, QR codes (with validity periods), project settings | | | yes |

Business rules (one check-in at a time, QR validity windows, delayed needs a reason, completed = 100 %, resolved safety reports need a note, corrections add a new record and never edit the original, fault reports flag equipment unavailable and alert staff, role-based row level security) are enforced **in the database** (`supabase/migrations`), not only in the screens.

## Run it with your Supabase project

1. Create a Supabase project. In **Authentication > Providers > Email** turn **off "Allow new users to sign up"** (accounts are created by the manager).
2. Run the files in `supabase/migrations` **in order** in the SQL editor (or `supabase db push`):
   - `20261122000000_release1.sql` (core tables, RLS, RPCs and private `photos` storage bucket)
   - `20261127000000_qr_validity.sql` (validity period for QR codes)
   - `20261229000000_release2.sql` (equipment, daily site reports, worker task assignments, `EN`/`PT` language preference, Realtime urgent alerts)
3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (or `.env`).
4. `npm install`
5. Seed demo data: `node --experimental-websocket scripts/seed.mjs` (on Node 22+: `npm run seed`) creates a demo project, 1 manager, 1 engineer, 2 workers, a QR code, 7 activities, 5 equipment items, 2 daily site reports and 3 worker task assignments.
6. `npm run dev` and open http://localhost:3000.

Demo logins from the seed (password `Site-Demo-2026!`): `manager@site.test` (`EMP-001`), `engineer@site.test` (`EMP-002`), `worker1@site.test` (`EMP-101`), `worker2@site.test` (`EMP-102`).

## Offline sync, PWA & exports

- **Offline device outbox (`IndexedDB`):** Hazard reports, activity progress updates and equipment fault reports submitted without signal are stored locally on the device and explicitly badged **Saved on this device** (never claiming server confirmation early). They synchronize automatically when connectivity returns or via **Synchronize all now**. QR attendance scans still require live server verification.
- **Installable PWA:** Includes `/manifest.webmanifest` and `/sw.js` static bundle caching for home-screen installation on site phones.
- **Exports:** Authenticated CSV downloads (`/api/export`) and print-styled PDF views are available on Project Overview, Attendance, Activities, Equipment, Daily Reports and Safety.
