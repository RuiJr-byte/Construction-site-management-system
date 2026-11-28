-- =====================================================================
-- Smart Construction Site Monitoring and Management System
-- Release 1 schema: accounts + roles, dashboard summaries, activities,
-- QR attendance (+ corrections), safety reports, notifications.
--
-- Run this whole file once in the Supabase SQL editor (or with the
-- Supabase CLI: `supabase db push`). It is safe to read top to bottom:
--   1. types   2. tables   3. helper functions   4. business functions
--   5. triggers   6. views   7. row level security   8. grants   9. storage
-- Business rules that must never be skipped (valid progress, status flow,
-- duplicate scans, traceable corrections) live in the database, not only
-- in the screens.
-- =====================================================================

-- ---------- 1. types ----------
create type public.user_role         as enum ('worker', 'engineer', 'manager');
create type public.account_status    as enum ('active', 'inactive');
create type public.activity_status   as enum ('pending', 'in_progress', 'delayed', 'completed');
create type public.safety_type       as enum ('unsafe_condition', 'near_miss', 'accident', 'other');
create type public.severity_level    as enum ('low', 'medium', 'high', 'critical');
create type public.safety_status     as enum ('submitted', 'under_review', 'action_required', 'resolved');
create type public.attendance_event  as enum ('check_in', 'check_out');
create type public.sync_status       as enum ('saved', 'pending', 'synchronized');
create type public.correction_status as enum ('pending', 'approved', 'rejected');
create type public.notification_type as enum (
  'urgent_safety', 'review_waiting', 'safety_status', 'assignment',
  'activity_delayed', 'deadline', 'correction_request', 'correction_decision'
);

-- ---------- 2. tables ----------
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  location    text,
  description text,
  start_date  date,
  end_date    date,
  status      text not null default 'active' check (status in ('planning', 'active', 'on_hold', 'completed')),
  timezone    text not null default 'UTC',
  work_start  time not null default '08:00',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (length(trim(full_name)) > 0),
  email       text not null,
  employee_id text unique,
  phone       text,
  status      public.account_status not null default 'active',
  notify_safety     boolean not null default true,
  notify_activities boolean not null default true,
  notify_attendance boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.project_members (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       public.user_role not null,
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);
create index on public.project_members (user_id);

create table public.activities (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  name          text not null check (length(trim(name)) > 0),
  description   text,
  planned_start date,
  planned_end   date,
  actual_start  date,
  actual_end    date,
  status        public.activity_status not null default 'pending',
  progress_pct  integer not null default 0 check (progress_pct between 0 and 100),
  delay_reason  text,
  engineer_id   uuid references public.profiles (id) on delete set null,
  site_area     text,
  is_milestone  boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (planned_end is null or planned_start is null or planned_end >= planned_start),
  -- consistency rules from the requirements: completed means 100 %, delayed needs a reason
  check (status <> 'completed' or progress_pct = 100),
  check (status <> 'delayed' or length(trim(coalesce(delay_reason, ''))) > 0)
);
create index on public.activities (project_id, status);

create table public.progress_updates (
  id           uuid primary key default gen_random_uuid(),
  activity_id  uuid not null references public.activities (id) on delete cascade,
  user_id      uuid references public.profiles (id) on delete set null,
  progress_pct integer not null check (progress_pct between 0 and 100),
  status       public.activity_status not null,
  note         text,
  delay_reason text,
  photo_path   text,
  created_at   timestamptz not null default now()
);
create index on public.progress_updates (activity_id, created_at desc);

create table public.qr_codes (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects (id) on delete cascade,
  label          text not null default 'Main gate',
  code_value     text not null unique
                 default ('CSM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))),
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  deactivated_at timestamptz
);

create table public.attendance (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  qr_id          uuid references public.qr_codes (id) on delete set null,
  event_type     public.attendance_event not null,
  event_time     timestamptz not null default now(),
  sync_status    public.sync_status not null default 'synchronized',
  source         text not null default 'qr' check (source in ('qr', 'correction')),
  correction_id  uuid,
  created_at     timestamptz not null default now()
);
create index on public.attendance (user_id, event_time desc);
create index on public.attendance (project_id, event_time desc);

create table public.correction_requests (
  id                      uuid primary key default gen_random_uuid(),
  project_id              uuid not null references public.projects (id) on delete cascade,
  subject_user_id         uuid not null references public.profiles (id) on delete cascade,
  requested_by            uuid not null references public.profiles (id) on delete cascade,
  attendance_id           uuid references public.attendance (id) on delete set null,
  requested_event         public.attendance_event not null,
  requested_time          timestamptz not null,
  reason                  text not null check (length(trim(reason)) >= 5),
  status                  public.correction_status not null default 'pending',
  reviewed_by             uuid references public.profiles (id) on delete set null,
  reviewed_at             timestamptz,
  review_note             text,
  resulting_attendance_id uuid references public.attendance (id) on delete set null,
  created_at              timestamptz not null default now()
);
create index on public.correction_requests (project_id, status);
alter table public.attendance
  add constraint attendance_correction_fk foreign key (correction_id)
  references public.correction_requests (id) on delete set null;

create table public.safety_reports (
  id           uuid primary key default gen_random_uuid(),
  ref          text unique,
  project_id   uuid not null references public.projects (id) on delete cascade,
  reporter_id  uuid not null references public.profiles (id) on delete cascade,
  type         public.safety_type not null,
  description  text not null check (length(trim(description)) >= 5),
  location     text not null check (length(trim(location)) > 0),
  occurred_at  timestamptz not null,
  severity     public.severity_level not null,
  status       public.safety_status not null default 'submitted',
  assigned_to  uuid references public.profiles (id) on delete set null,
  photo_path   text,
  resolved_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on public.safety_reports (project_id, status);
create index on public.safety_reports (reporter_id);
create sequence public.safety_ref_seq;

create table public.safety_actions (
  id          uuid primary key default gen_random_uuid(),
  report_id   uuid not null references public.safety_reports (id) on delete cascade,
  description text not null check (length(trim(description)) > 0),
  assigned_to uuid references public.profiles (id) on delete set null,
  created_by  uuid references public.profiles (id) on delete set null,
  done_by     uuid references public.profiles (id) on delete set null,
  done_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table public.safety_status_log (
  id          uuid primary key default gen_random_uuid(),
  report_id   uuid not null references public.safety_reports (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete set null,
  from_status public.safety_status,
  to_status   public.safety_status not null,
  note        text,
  created_at  timestamptz not null default now()
);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        public.notification_type not null,
  title       text not null,
  body        text,
  target_kind text,   -- 'safety_report' | 'activity' | 'correction' | 'attendance'
  target_id   uuid,
  dedupe_key  text,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index on public.notifications (user_id, is_read, created_at desc);
create unique index notifications_dedupe on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

-- ---------- 3. helper functions ----------
create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- Role of the signed-in user in a project (NULL when not an active member).
create function public.member_role(p_project uuid) returns public.user_role
language sql stable security definer set search_path = public as $$
  select pm.role
  from public.project_members pm
  join public.profiles pr on pr.id = pm.user_id
  where pm.project_id = p_project and pm.user_id = auth.uid() and pr.status = 'active'
$$;

create function public.is_member(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.member_role(p_project) is not null
$$;

create function public.is_staff(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.member_role(p_project) in ('engineer', 'manager'), false)
$$;

create function public.is_manager(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.member_role(p_project) = 'manager', false)
$$;

-- The first project the signed-in user belongs to (screens assume one project).
create function public.current_project() returns uuid
language sql stable security definer set search_path = public as $$
  select pm.project_id
  from public.project_members pm
  join public.profiles pr on pr.id = pm.user_id
  where pm.user_id = auth.uid() and pr.status = 'active'
  order by pm.created_at
  limit 1
$$;

-- Create a notification, respecting the user's preferences.
-- Urgent safety alerts can never be switched off.
create function public.push_notification(
  p_user uuid, p_type public.notification_type, p_title text, p_body text,
  p_kind text, p_target uuid, p_dedupe text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare pr public.profiles;
begin
  select * into pr from public.profiles where id = p_user and status = 'active';
  if not found then return; end if;
  if p_type <> 'urgent_safety' then
    if p_type in ('review_waiting', 'safety_status') and not pr.notify_safety then return; end if;
    if p_type in ('assignment', 'activity_delayed', 'deadline') and not pr.notify_activities then return; end if;
    if p_type in ('correction_request', 'correction_decision') and not pr.notify_attendance then return; end if;
  end if;
  insert into public.notifications (user_id, type, title, body, target_kind, target_id, dedupe_key)
  values (p_user, p_type, p_title, p_body, p_kind, p_target, p_dedupe)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end $$;

create function public.notify_staff(
  p_project uuid, p_roles public.user_role[], p_type public.notification_type,
  p_title text, p_body text, p_kind text, p_target uuid, p_except uuid default null
) returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  for m in select user_id from public.project_members
           where project_id = p_project and role = any (p_roles) and user_id is distinct from p_except
  loop
    perform public.push_notification(m.user_id, p_type, p_title, p_body, p_kind, p_target);
  end loop;
end $$;

-- Names/roles of the people on my project. Deliberately exposes nothing else
-- (no e-mail, phone or employee ID) so personal data stays with authorised roles.
create view public.member_directory as
  select pm.user_id as id, pr.full_name, pm.role, pm.project_id
  from public.project_members pm
  join public.profiles pr on pr.id = pm.user_id
  where public.is_member(pm.project_id);
comment on view public.member_directory is
  'Intentionally runs with owner rights; filtered by is_member(). Exposes only id, name, role.';

-- ---------- 4. business functions ----------

-- Overall project progress = average of activity progress.
create function public.project_progress(p_project uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case when public.is_staff(p_project)
    then coalesce(round(avg(progress_pct))::int, 0) end
  from public.activities where project_id = p_project
$$;

-- Update progress/status. Staff only. Enforces: 0-100 %, completed = 100 %,
-- delayed needs a reason, pending cannot have progress. Recalculated overall
-- progress is derived from activities, so it is always consistent.
create function public.update_activity_progress(
  p_activity uuid, p_progress integer, p_status public.activity_status,
  p_note text default null, p_delay_reason text default null, p_photo_path text default null
) returns public.activities
language plpgsql security definer set search_path = public as $$
declare a public.activities; reason text := nullif(trim(coalesce(p_delay_reason, '')), '');
begin
  select * into a from public.activities where id = p_activity;
  if not found or not public.is_staff(a.project_id) then
    raise exception 'forbidden|You cannot update this activity.';
  end if;
  if p_progress is null or p_progress < 0 or p_progress > 100 then
    raise exception 'invalid_progress|Progress must be between 0 and 100 %%.';
  end if;
  if p_status = 'completed' and p_progress <> 100 then
    raise exception 'invalid_progress|A completed activity must be at 100 %%.';
  end if;
  if p_progress = 100 and p_status <> 'completed' then
    raise exception 'invalid_progress|At 100 %% the activity must be marked as completed.';
  end if;
  if p_status = 'pending' and p_progress > 0 then
    raise exception 'invalid_progress|A pending activity cannot have progress. Mark it as in progress.';
  end if;
  if p_status = 'delayed' and reason is null then
    raise exception 'reason_required|Explain why the activity is delayed.';
  end if;

  update public.activities set
    progress_pct = p_progress,
    status       = p_status,
    delay_reason = case when p_status = 'delayed' then reason else null end,
    actual_start = case when p_status <> 'pending' then coalesce(actual_start, current_date) else actual_start end,
    actual_end   = case when p_status = 'completed' then current_date else null end
  where id = p_activity returning * into a;

  insert into public.progress_updates (activity_id, user_id, progress_pct, status, note, delay_reason, photo_path)
  values (a.id, auth.uid(), p_progress, p_status, nullif(trim(coalesce(p_note, '')), ''), a.delay_reason, p_photo_path);

  if p_status = 'delayed' then
    perform public.notify_staff(a.project_id, array['manager']::public.user_role[], 'activity_delayed',
      'Activity delayed: ' || a.name, a.delay_reason, 'activity', a.id, auth.uid());
  end if;
  return a;
end $$;

-- QR attendance. Server time is used for the event; the server validates the
-- code, the membership and duplicates, so the answer is always the real status.
create function public.record_attendance(p_code text, p_event public.attendance_event)
returns public.attendance
language plpgsql security definer set search_path = public as $$
declare q public.qr_codes; r public.attendance; tz text; last_ev public.attendance_event;
begin
  if auth.uid() is null then raise exception 'not_authenticated|Please sign in again.'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));

  select * into q from public.qr_codes where code_value = trim(coalesce(p_code, ''));
  if not found or not q.active or public.member_role(q.project_id) is null then
    raise exception 'invalid_code|This QR code is not valid. Check that you scanned the site code, or ask your supervisor for the current one.';
  end if;

  select timezone into tz from public.projects where id = q.project_id;
  select a.event_type into last_ev from public.attendance a
   where a.user_id = auth.uid() and a.project_id = q.project_id
     and (a.event_time at time zone tz)::date = (now() at time zone tz)::date
   order by a.event_time desc, a.created_at desc limit 1;

  if p_event = 'check_in' and last_ev = 'check_in' then
    raise exception 'duplicate|You are already checked in. Scan again to check out when you leave.';
  end if;
  if p_event = 'check_out' and last_ev is distinct from 'check_in' then
    raise exception 'no_check_in|You are not checked in today, so there is nothing to check out of. Check in first, or request a correction.';
  end if;

  -- clock_timestamp(): the real server time of this scan, so events always sort in scan order
  insert into public.attendance (project_id, user_id, qr_id, event_type, event_time, created_at, sync_status, source)
  values (q.project_id, auth.uid(), q.id, p_event, clock_timestamp(), clock_timestamp(), 'synchronized', 'qr')
  returning * into r;
  return r;
end $$;

-- Worker (own) or staff (anyone on the project) asks for a missing event to be added.
create function public.request_correction(
  p_project uuid, p_user uuid, p_event public.attendance_event, p_time timestamptz,
  p_reason text, p_attendance uuid default null
) returns public.correction_requests
language plpgsql security definer set search_path = public as $$
declare c public.correction_requests; me public.user_role := public.member_role(p_project); who text;
begin
  if me is null then raise exception 'forbidden|You are not part of this project.'; end if;
  if me = 'worker' and p_user is distinct from auth.uid() then
    raise exception 'forbidden|You can only request corrections for your own attendance.';
  end if;
  if not exists (select 1 from public.project_members where project_id = p_project and user_id = p_user) then
    raise exception 'invalid|That person is not on this project.';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason_required|Please explain what went wrong (at least a few words).';
  end if;
  if p_time is null or p_time > now() + interval '1 minute' then
    raise exception 'invalid_time|The time cannot be in the future.';
  end if;
  if p_time < now() - interval '30 days' then
    raise exception 'invalid_time|Corrections can only be requested for the last 30 days.';
  end if;

  insert into public.correction_requests
    (project_id, subject_user_id, requested_by, attendance_id, requested_event, requested_time, reason)
  values (p_project, p_user, auth.uid(), p_attendance, p_event, p_time, trim(p_reason))
  returning * into c;

  select full_name into who from public.profiles where id = p_user;
  perform public.notify_staff(p_project, array['manager']::public.user_role[], 'correction_request',
    'Attendance correction waiting for review', who || ' - ' || p_event::text, 'correction', c.id, auth.uid());
  return c;
end $$;

-- Manager approves/rejects. The original attendance record is never changed:
-- an approved request adds a NEW record (source = correction) linked to the request.
create function public.review_correction(p_id uuid, p_approve boolean, p_note text default null)
returns public.correction_requests
language plpgsql security definer set search_path = public as $$
declare c public.correction_requests; att uuid;
begin
  select * into c from public.correction_requests where id = p_id for update;
  if not found or not public.is_manager(c.project_id) then
    raise exception 'forbidden|Only a project manager can review corrections.';
  end if;
  if c.status <> 'pending' then
    raise exception 'already_reviewed|This request has already been reviewed.';
  end if;
  if not p_approve and length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'note_required|Please give a short reason for rejecting.';
  end if;

  if p_approve then
    insert into public.attendance (project_id, user_id, qr_id, event_type, event_time, sync_status, source, correction_id)
    values (c.project_id, c.subject_user_id, null, c.requested_event, c.requested_time, 'synchronized', 'correction', c.id)
    returning id into att;
  end if;

  update public.correction_requests set
    status = case when p_approve then 'approved'::public.correction_status else 'rejected'::public.correction_status end,
    reviewed_by = auth.uid(), reviewed_at = now(),
    review_note = nullif(trim(coalesce(p_note, '')), ''), resulting_attendance_id = att
  where id = p_id returning * into c;

  perform public.push_notification(c.subject_user_id, 'correction_decision',
    'Attendance correction ' || c.status::text, c.review_note, 'correction', c.id);
  if c.requested_by <> c.subject_user_id then
    perform public.push_notification(c.requested_by, 'correction_decision',
      'Attendance correction ' || c.status::text, c.review_note, 'correction', c.id);
  end if;
  return c;
end $$;

-- Daily attendance list for staff (present / late / absent), in project time.
create function public.daily_attendance(p_project uuid, p_date date)
returns table (
  member_id uuid, member_name text, employee_id text, member_role public.user_role,
  status text, first_in timestamptz, last_out timestamptz,
  last_event public.attendance_event, last_sync public.sync_status, events integer
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare tz text; ws time;
begin
  if not public.is_staff(p_project) then
    raise exception 'forbidden|Only engineers and managers can see the attendance list.';
  end if;
  select timezone, work_start into tz, ws from public.projects where id = p_project;
  return query
  select m.user_id, pr.full_name, pr.employee_id, m.role,
         case when fi.t is null then 'absent'
              when (fi.t at time zone tz)::time > ws then 'late'
              else 'present' end,
         fi.t, lo.t, le.event_type, le.sync_status, coalesce(cnt.n, 0)::int
  from public.project_members m
  join public.profiles pr on pr.id = m.user_id and pr.status = 'active'
  left join lateral (select min(a.event_time) t from public.attendance a
      where a.project_id = p_project and a.user_id = m.user_id and a.event_type = 'check_in'
        and (a.event_time at time zone tz)::date = p_date) fi on true
  left join lateral (select max(a.event_time) t from public.attendance a
      where a.project_id = p_project and a.user_id = m.user_id and a.event_type = 'check_out'
        and (a.event_time at time zone tz)::date = p_date) lo on true
  left join lateral (select a.event_type, a.sync_status from public.attendance a
      where a.project_id = p_project and a.user_id = m.user_id
        and (a.event_time at time zone tz)::date = p_date
      order by a.event_time desc, a.created_at desc limit 1) le on true
  left join lateral (select count(*) n from public.attendance a
      where a.project_id = p_project and a.user_id = m.user_id
        and (a.event_time at time zone tz)::date = p_date) cnt on true
  where m.project_id = p_project and m.role in ('worker', 'engineer')
  order by pr.full_name;
end $$;

-- Safety report workflow. submitted -> under_review -> action_required / resolved.
-- A report can only be resolved after review. Every change is logged and the
-- reporter is notified.
create function public.update_safety_report(
  p_id uuid, p_status public.safety_status,
  p_assigned_to uuid default null, p_note text default null
) returns public.safety_reports
language plpgsql security definer set search_path = public as $$
declare r public.safety_reports; me public.user_role; old_status public.safety_status;
        note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into r from public.safety_reports where id = p_id for update;
  if not found then raise exception 'forbidden|Report not found.'; end if;
  old_status := r.status;
  me := public.member_role(r.project_id);
  if me is null or me = 'worker' then
    raise exception 'forbidden|Only engineers and managers can review safety reports.';
  end if;

  if p_assigned_to is not null then
    if not exists (select 1 from public.project_members
                   where project_id = r.project_id and user_id = p_assigned_to and role in ('engineer', 'manager')) then
      raise exception 'invalid|The responsible person must be an engineer or manager on this project.';
    end if;
  end if;

  if p_status <> r.status then
    if not (
      (r.status = 'submitted'       and p_status = 'under_review') or
      (r.status = 'under_review'    and p_status in ('action_required', 'resolved')) or
      (r.status = 'action_required' and p_status in ('under_review', 'resolved')) or
      (r.status = 'resolved'        and p_status = 'under_review' and me = 'manager')
    ) then
      raise exception 'invalid_transition|A report cannot move from % to %. It must be reviewed before it can be resolved.',
        replace(r.status::text, '_', ' '), replace(p_status::text, '_', ' ');
    end if;
    if p_status in ('action_required', 'resolved') and note is null then
      raise exception 'note_required|Add a note describing the action required or what was done.';
    end if;
  end if;

  update public.safety_reports set
    status = p_status,
    assigned_to = coalesce(p_assigned_to, assigned_to),
    resolved_at = case when p_status = 'resolved' then now() else null end
  where id = p_id returning * into r;

  if p_status <> old_status or note is not null then
    insert into public.safety_status_log (report_id, actor_id, from_status, to_status, note)
    values (p_id, auth.uid(), old_status, p_status, note);
  end if;

  if r.reporter_id <> auth.uid() then
    perform public.push_notification(r.reporter_id, 'safety_status',
      'Report ' || r.ref || ' is now ' || replace(r.status::text, '_', ' '), note, 'safety_report', r.id);
  end if;
  if p_assigned_to is not null and p_assigned_to <> auth.uid() then
    perform public.push_notification(p_assigned_to, 'assignment',
      'Safety report ' || r.ref || ' assigned to you', r.description, 'safety_report', r.id);
  end if;
  return r;
end $$;

create function public.add_safety_action(p_report uuid, p_description text, p_assigned_to uuid default null)
returns public.safety_actions
language plpgsql security definer set search_path = public as $$
declare r public.safety_reports; a public.safety_actions;
begin
  select * into r from public.safety_reports where id = p_report;
  if not found or not public.is_staff(r.project_id) then
    raise exception 'forbidden|Only engineers and managers can record follow-up actions.';
  end if;
  if length(trim(coalesce(p_description, ''))) = 0 then
    raise exception 'invalid|Describe the follow-up action.';
  end if;
  insert into public.safety_actions (report_id, description, assigned_to, created_by)
  values (p_report, trim(p_description), p_assigned_to, auth.uid()) returning * into a;
  return a;
end $$;

create function public.complete_safety_action(p_action uuid) returns public.safety_actions
language plpgsql security definer set search_path = public as $$
declare a public.safety_actions; r public.safety_reports;
begin
  select * into a from public.safety_actions where id = p_action;
  if not found then raise exception 'forbidden|Action not found.'; end if;
  select * into r from public.safety_reports where id = a.report_id;
  if not public.is_staff(r.project_id) then
    raise exception 'forbidden|Only engineers and managers can complete follow-up actions.';
  end if;
  update public.safety_actions set done_by = auth.uid(), done_at = now()
   where id = p_action and done_at is null returning * into a;
  if not found then select * into a from public.safety_actions where id = p_action; end if;
  return a;
end $$;

-- Deadline / delay notices for staff, created at most once per activity and state.
create function public.sync_deadline_notifications() returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := public.current_project(); a record;
begin
  if p is null or not public.is_staff(p) then return; end if;
  for a in select * from public.activities
           where project_id = p and status <> 'completed'
             and planned_end is not null and planned_end <= current_date + 3
  loop
    perform public.push_notification(auth.uid(), 'deadline',
      case when a.planned_end < current_date then 'Overdue: ' else 'Due soon: ' end || a.name,
      'Planned end ' || to_char(a.planned_end, 'YYYY-MM-DD'), 'activity', a.id,
      'deadline:' || a.id || ':' || case when a.planned_end < current_date then 'overdue' else 'soon' end);
  end loop;
end $$;

-- Numbers for the dashboard and the basic project, attendance and safety summaries.
create function public.project_summary(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tz text; today date; res jsonb;
begin
  if not public.is_staff(p_project) then
    raise exception 'forbidden|Only engineers and managers can see summaries.';
  end if;
  select timezone into tz from public.projects where id = p_project;
  today := (now() at time zone tz)::date;
  select jsonb_build_object(
    'progress', public.project_progress(p_project),
    'activities', jsonb_build_object(
      'total',       (select count(*) from public.activities where project_id = p_project),
      'pending',     (select count(*) from public.activities where project_id = p_project and status = 'pending'),
      'in_progress', (select count(*) from public.activities where project_id = p_project and status = 'in_progress'),
      'delayed',     (select count(*) from public.activities where project_id = p_project and status = 'delayed'),
      'completed',   (select count(*) from public.activities where project_id = p_project and status = 'completed'),
      'overdue',     (select count(*) from public.activities where project_id = p_project
                       and status <> 'completed' and planned_end < today)),
    'attendance', (select jsonb_build_object(
        'expected', count(*),
        'present',  count(*) filter (where status = 'present'),
        'late',     count(*) filter (where status = 'late'),
        'absent',   count(*) filter (where status = 'absent'),
        'on_site',  count(*) filter (where last_event = 'check_in'))
      from public.daily_attendance(p_project, today)),
    'safety', jsonb_build_object(
      'open',            (select count(*) from public.safety_reports where project_id = p_project and status <> 'resolved'),
      'submitted',       (select count(*) from public.safety_reports where project_id = p_project and status = 'submitted'),
      'under_review',    (select count(*) from public.safety_reports where project_id = p_project and status = 'under_review'),
      'action_required', (select count(*) from public.safety_reports where project_id = p_project and status = 'action_required'),
      'resolved',        (select count(*) from public.safety_reports where project_id = p_project and status = 'resolved'),
      'urgent_open',     (select count(*) from public.safety_reports where project_id = p_project
                           and status <> 'resolved' and severity in ('high', 'critical'))),
    'pending_corrections', (select count(*) from public.correction_requests where project_id = p_project and status = 'pending')
  ) into res;
  return res;
end $$;

-- Manager administration: edit a member (cannot change own role/status).
create function public.admin_update_member(
  p_project uuid, p_user uuid, p_full_name text, p_employee_id text, p_phone text,
  p_role public.user_role, p_status public.account_status
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager(p_project) then
    raise exception 'forbidden|Only a project manager can manage users.';
  end if;
  if not exists (select 1 from public.project_members where project_id = p_project and user_id = p_user) then
    raise exception 'invalid|That person is not on this project.';
  end if;
  if p_user = auth.uid() and (
       p_role <> 'manager' or p_status <> 'active') then
    raise exception 'invalid|You cannot remove your own manager access or deactivate yourself.';
  end if;
  if length(trim(coalesce(p_full_name, ''))) = 0 then
    raise exception 'invalid|Name is required.';
  end if;
  update public.profiles set
    full_name = trim(p_full_name),
    employee_id = nullif(trim(coalesce(p_employee_id, '')), ''),
    phone = nullif(trim(coalesce(p_phone, '')), ''),
    status = p_status
  where id = p_user;
  update public.project_members set role = p_role where project_id = p_project and user_id = p_user;
end $$;

-- Called only by the server (service role) right after the auth user is created.
create function public.admin_register_member(
  p_user uuid, p_project uuid, p_full_name text, p_email text,
  p_employee_id text, p_phone text, p_role public.user_role
) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, employee_id, phone)
  values (p_user, trim(p_full_name), lower(trim(p_email)),
          nullif(trim(coalesce(p_employee_id, '')), ''), nullif(trim(coalesce(p_phone, '')), ''));
  insert into public.project_members (project_id, user_id, role) values (p_project, p_user, p_role);
end $$;

-- ---------- 5. triggers ----------
create trigger projects_touch   before update on public.projects   for each row execute function public.touch_updated_at();
create trigger profiles_touch   before update on public.profiles   for each row execute function public.touch_updated_at();
create trigger activities_touch before update on public.activities for each row execute function public.touch_updated_at();
create trigger safety_touch     before update on public.safety_reports for each row execute function public.touch_updated_at();

create function public.check_project_timezone() returns trigger
language plpgsql as $$
begin
  perform now() at time zone new.timezone;  -- raises for an unknown time zone
  return new;
exception when others then
  raise exception 'invalid_timezone|Unknown time zone "%". Use a name such as Europe/Lisbon or Africa/Luanda.', new.timezone;
end $$;
create trigger projects_tz before insert or update of timezone on public.projects
  for each row execute function public.check_project_timezone();

-- New safety report: reference number, forced starting status, alerts.
create function public.safety_report_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.ref := 'SR-' || lpad(nextval('public.safety_ref_seq')::text, 6, '0');
  new.status := 'submitted';
  new.resolved_at := null;
  new.assigned_to := null;
  if new.occurred_at > now() + interval '5 minutes' then
    raise exception 'invalid_time|The time of the event cannot be in the future.';
  end if;
  return new;
end $$;
create trigger safety_before_insert before insert on public.safety_reports
  for each row execute function public.safety_report_before_insert();

create function public.safety_report_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.safety_status_log (report_id, actor_id, from_status, to_status, note)
  values (new.id, new.reporter_id, null, 'submitted', 'Report submitted');
  if new.severity in ('high', 'critical') then
    perform public.notify_staff(new.project_id, array['engineer', 'manager']::public.user_role[], 'urgent_safety',
      'URGENT ' || new.ref || ' - ' || upper(new.severity::text) || ' ' || replace(new.type::text, '_', ' '),
      new.location || ': ' || left(new.description, 140), 'safety_report', new.id, new.reporter_id);
  else
    perform public.notify_staff(new.project_id, array['engineer', 'manager']::public.user_role[], 'review_waiting',
      'Safety report waiting for review: ' || new.ref, new.location || ': ' || left(new.description, 140),
      'safety_report', new.id, new.reporter_id);
  end if;
  return new;
end $$;
create trigger safety_after_insert after insert on public.safety_reports
  for each row execute function public.safety_report_after_insert();

-- Notify the responsible engineer when an activity is assigned.
create function public.activity_assignment_notice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.engineer_id is not null and new.engineer_id is distinct from coalesce(old.engineer_id, null)
     and new.engineer_id is distinct from auth.uid() then
    perform public.push_notification(new.engineer_id, 'assignment',
      'Activity assigned to you: ' || new.name, new.site_area, 'activity', new.id);
  end if;
  return new;
end $$;
create trigger activities_assign_ins after insert on public.activities
  for each row execute function public.activity_assignment_notice();
create trigger activities_assign_upd after update of engineer_id on public.activities
  for each row execute function public.activity_assignment_notice();

-- ---------- 6. views (run with the caller's rights, so row level security applies) ----------
create view public.activities_view with (security_invoker = true) as
  select a.*, d.full_name as engineer_name
  from public.activities a left join public.member_directory d
    on d.id = a.engineer_id and d.project_id = a.project_id;

create view public.progress_updates_view with (security_invoker = true) as
  select u.*, d.full_name as author_name
  from public.progress_updates u
  left join public.activities a on a.id = u.activity_id
  left join public.member_directory d on d.id = u.user_id and d.project_id = a.project_id;

create view public.attendance_view with (security_invoker = true) as
  select at.*, d.full_name as member_name
  from public.attendance at left join public.member_directory d
    on d.id = at.user_id and d.project_id = at.project_id;

create view public.corrections_view with (security_invoker = true) as
  select c.*, s.full_name as subject_name, rb.full_name as requested_by_name, rv.full_name as reviewed_by_name
  from public.correction_requests c
  left join public.member_directory s  on s.id  = c.subject_user_id and s.project_id  = c.project_id
  left join public.member_directory rb on rb.id = c.requested_by    and rb.project_id = c.project_id
  left join public.member_directory rv on rv.id = c.reviewed_by     and rv.project_id = c.project_id;

create view public.safety_reports_view with (security_invoker = true) as
  select r.*, rp.full_name as reporter_name, asg.full_name as assignee_name
  from public.safety_reports r
  left join public.member_directory rp  on rp.id  = r.reporter_id and rp.project_id  = r.project_id
  left join public.member_directory asg on asg.id = r.assigned_to and asg.project_id = r.project_id;

create view public.safety_actions_view with (security_invoker = true) as
  select s.*, d.full_name as assignee_name, dn.full_name as done_by_name
  from public.safety_actions s
  left join public.safety_reports r on r.id = s.report_id
  left join public.member_directory d  on d.id  = s.assigned_to and d.project_id  = r.project_id
  left join public.member_directory dn on dn.id = s.done_by     and dn.project_id = r.project_id;

create view public.safety_log_view with (security_invoker = true) as
  select l.*, d.full_name as actor_name
  from public.safety_status_log l
  left join public.safety_reports r on r.id = l.report_id
  left join public.member_directory d on d.id = l.actor_id and d.project_id = r.project_id;

-- ---------- 7. row level security ----------
alter table public.projects            enable row level security;
alter table public.profiles            enable row level security;
alter table public.project_members     enable row level security;
alter table public.activities          enable row level security;
alter table public.progress_updates    enable row level security;
alter table public.qr_codes            enable row level security;
alter table public.attendance          enable row level security;
alter table public.correction_requests enable row level security;
alter table public.safety_reports      enable row level security;
alter table public.safety_actions      enable row level security;
alter table public.safety_status_log   enable row level security;
alter table public.notifications       enable row level security;

create policy projects_select on public.projects for select to authenticated using (public.is_member(id));
create policy projects_update on public.projects for update to authenticated
  using (public.is_manager(id)) with check (public.is_manager(id));

create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_select_staff on public.profiles for select to authenticated
  using (exists (select 1 from public.project_members pm
                 where pm.user_id = profiles.id and public.is_staff(pm.project_id)));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy members_select_own on public.project_members for select to authenticated using (user_id = auth.uid());
create policy members_select_staff on public.project_members for select to authenticated using (public.is_staff(project_id));

create policy activities_select on public.activities for select to authenticated using (public.is_staff(project_id));
create policy activities_insert on public.activities for insert to authenticated
  with check (public.is_staff(project_id) and status = 'pending' and progress_pct = 0
              and created_by = auth.uid());
create policy activities_update on public.activities for update to authenticated
  using (public.is_manager(project_id)) with check (public.is_manager(project_id));

create policy updates_select on public.progress_updates for select to authenticated
  using (exists (select 1 from public.activities a where a.id = activity_id and public.is_staff(a.project_id)));

create policy qr_select on public.qr_codes for select to authenticated using (public.is_manager(project_id));
create policy qr_insert on public.qr_codes for insert to authenticated with check (public.is_manager(project_id));
create policy qr_update on public.qr_codes for update to authenticated
  using (public.is_manager(project_id)) with check (public.is_manager(project_id));

create policy attendance_select on public.attendance for select to authenticated
  using (user_id = auth.uid() or public.is_staff(project_id));

create policy corrections_select on public.correction_requests for select to authenticated
  using (subject_user_id = auth.uid() or requested_by = auth.uid() or public.is_staff(project_id));

create policy safety_select on public.safety_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_staff(project_id));
create policy safety_insert on public.safety_reports for insert to authenticated
  with check (reporter_id = auth.uid() and public.is_member(project_id));

create policy safety_actions_select on public.safety_actions for select to authenticated
  using (exists (select 1 from public.safety_reports r where r.id = report_id));
create policy safety_log_select on public.safety_status_log for select to authenticated
  using (exists (select 1 from public.safety_reports r where r.id = report_id));

create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- 8. grants ----------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant select on all tables in schema public to authenticated;
grant insert on public.activities, public.qr_codes, public.safety_reports to authenticated;
grant update (name, description, planned_start, planned_end, engineer_id, site_area, is_milestone)
  on public.activities to authenticated;
grant update (label, active, deactivated_at) on public.qr_codes to authenticated;
grant update (name, location, description, start_date, end_date, status, timezone, work_start)
  on public.projects to authenticated;
grant update (phone, notify_safety, notify_activities, notify_attendance) on public.profiles to authenticated;
grant update (is_read) on public.notifications to authenticated;

grant execute on function
  public.member_role(uuid), public.is_member(uuid), public.is_staff(uuid), public.is_manager(uuid),
  public.current_project(), public.project_progress(uuid),
  public.update_activity_progress(uuid, integer, public.activity_status, text, text, text),
  public.record_attendance(text, public.attendance_event),
  public.request_correction(uuid, uuid, public.attendance_event, timestamptz, text, uuid),
  public.review_correction(uuid, boolean, text),
  public.daily_attendance(uuid, date),
  public.update_safety_report(uuid, public.safety_status, uuid, text),
  public.add_safety_action(uuid, text, uuid), public.complete_safety_action(uuid),
  public.sync_deadline_notifications(), public.project_summary(uuid),
  public.admin_update_member(uuid, uuid, text, text, text, public.user_role, public.account_status)
  to authenticated;

grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- ---------- 9. photo storage (private bucket, path = <project_id>/<kind>/<file>) ----------
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
on conflict (id) do nothing;

create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy photos_select on storage.objects for select to authenticated
  using (bucket_id = 'photos'
         and (owner = auth.uid() or public.is_staff(((storage.foldername(name))[1])::uuid)));
