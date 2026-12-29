-- =====================================================================
-- Release 2 schema:
--   1. Equipment management + fault/usage/maintenance logs
--   2. Daily site reports with multi-photo support
--   3. Worker task assignments linked to activities
--   4. User language preference (en / pt)
--   5. Extended project_summary + Realtime publication for live alerts
-- =====================================================================

-- ---------- 1. enums & profile language ----------
create type public.equipment_status   as enum ('available', 'in_use', 'under_maintenance', 'out_of_service');
create type public.equipment_log_kind as enum ('usage', 'fault', 'maintenance', 'status_change');
create type public.weather_condition  as enum ('clear', 'cloudy', 'rain', 'wind', 'extreme_heat', 'other');

alter type public.notification_type add value if not exists 'equipment_fault';
alter type public.notification_type add value if not exists 'daily_report';

alter table public.profiles
  add column if not exists preferred_language text not null default 'en'
  check (preferred_language in ('en', 'pt'));

grant update (preferred_language) on public.profiles to authenticated;

-- Update push_notification so new notification types respect user preferences.
create or replace function public.push_notification(
  p_user uuid, p_type public.notification_type, p_title text, p_body text,
  p_kind text, p_target uuid, p_dedupe text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare pr public.profiles;
begin
  select * into pr from public.profiles where id = p_user and status = 'active';
  if not found then return; end if;
  if p_type <> 'urgent_safety' then
    if p_type in ('review_waiting', 'safety_status', 'equipment_fault') and not pr.notify_safety then return; end if;
    if p_type in ('assignment', 'activity_delayed', 'deadline', 'daily_report') and not pr.notify_activities then return; end if;
    if p_type in ('correction_request', 'correction_decision') and not pr.notify_attendance then return; end if;
  end if;
  insert into public.notifications (user_id, type, title, body, target_kind, target_id, dedupe_key)
  values (p_user, p_type, p_title, p_body, p_kind, p_target, p_dedupe)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end $$;

-- ---------- 2. equipment management ----------
create table public.equipment (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  category    text not null check (length(trim(category)) > 0),
  asset_code  text not null check (length(trim(asset_code)) > 0),
  status      public.equipment_status not null default 'available',
  location    text,
  operator_id uuid references public.profiles (id) on delete set null,
  notes       text,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (project_id, asset_code)
);
create index on public.equipment (project_id, status);
create index on public.equipment (operator_id);
create index on public.equipment (created_by);

create table public.equipment_logs (
  id           uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  project_id   uuid not null references public.projects (id) on delete cascade,
  author_id    uuid references public.profiles (id) on delete set null,
  kind         public.equipment_log_kind not null,
  status_after public.equipment_status not null,
  location     text,
  operator_id  uuid references public.profiles (id) on delete set null,
  note         text not null check (length(trim(note)) >= 3),
  photo_path   text,
  created_at   timestamptz not null default now()
);
create index on public.equipment_logs (equipment_id, created_at desc);
create index on public.equipment_logs (project_id, created_at desc);
create index on public.equipment_logs (author_id);
create index on public.equipment_logs (operator_id);

create trigger equipment_touch before update on public.equipment
  for each row execute function public.touch_updated_at();

create view public.equipment_view with (security_invoker = true) as
  select e.*, op.full_name as operator_name
  from public.equipment e
  left join public.member_directory op on op.id = e.operator_id and op.project_id = e.project_id;

create view public.equipment_logs_view with (security_invoker = true) as
  select l.*, au.full_name as author_name, op.full_name as operator_name
  from public.equipment_logs l
  left join public.member_directory au on au.id = l.author_id and au.project_id = l.project_id
  left join public.member_directory op on op.id = l.operator_id and op.project_id = l.project_id;

-- Any active member on the project can report a fault on site equipment.
create function public.report_equipment_fault(
  p_equipment uuid, p_out_of_service boolean, p_location text, p_note text, p_photo_path text default null
) returns public.equipment
language plpgsql security definer set search_path = public as $$
declare e public.equipment; new_st public.equipment_status; clean_note text := trim(coalesce(p_note, ''));
        loc text := nullif(trim(coalesce(p_location, '')), '');
begin
  if auth.uid() is null then raise exception 'not_authenticated|Please sign in again.'; end if;
  select * into e from public.equipment where id = p_equipment for update;
  if not found or not public.is_member(e.project_id) then
    raise exception 'forbidden|Equipment item not found on your project.';
  end if;
  if length(clean_note) < 5 then
    raise exception 'note_required|Describe the fault or issue (at least a few words).';
  end if;
  new_st := case when coalesce(p_out_of_service, false) then 'out_of_service'::public.equipment_status
                 else 'under_maintenance'::public.equipment_status end;

  update public.equipment set
    status = new_st,
    location = coalesce(loc, location),
    operator_id = null
  where id = p_equipment returning * into e;

  insert into public.equipment_logs (equipment_id, project_id, author_id, kind, status_after, location, operator_id, note, photo_path)
  values (e.id, e.project_id, auth.uid(), 'fault', e.status, e.location, null, clean_note, p_photo_path);

  perform public.notify_staff(
    e.project_id, array['engineer', 'manager']::public.user_role[], 'equipment_fault',
    'Equipment fault: ' || e.name || ' (' || e.asset_code || ')',
    coalesce(e.location || ': ', '') || left(clean_note, 140),
    'equipment', e.id, auth.uid()
  );
  return e;
end $$;

-- Engineers & managers update equipment status, assignment, usage and maintenance logs.
create function public.record_equipment_update(
  p_equipment uuid, p_kind public.equipment_log_kind, p_status public.equipment_status,
  p_location text, p_operator uuid, p_note text, p_photo_path text default null
) returns public.equipment
language plpgsql security definer set search_path = public as $$
declare e public.equipment; clean_note text := trim(coalesce(p_note, ''));
        loc text := nullif(trim(coalesce(p_location, '')), '');
begin
  select * into e from public.equipment where id = p_equipment for update;
  if not found or not public.is_staff(e.project_id) then
    raise exception 'forbidden|Only engineers and managers can update equipment status.';
  end if;
  if length(clean_note) < 3 then
    raise exception 'note_required|Add a short usage or maintenance note.';
  end if;
  if p_operator is not null and not exists (
    select 1 from public.project_members where project_id = e.project_id and user_id = p_operator
  ) then
    raise exception 'invalid|The operator must be a member of this project.';
  end if;

  update public.equipment set
    status = p_status,
    location = loc,
    operator_id = case when p_status in ('under_maintenance', 'out_of_service') then null else p_operator end,
    notes = clean_note
  where id = p_equipment returning * into e;

  insert into public.equipment_logs (equipment_id, project_id, author_id, kind, status_after, location, operator_id, note, photo_path)
  values (e.id, e.project_id, auth.uid(), p_kind, e.status, e.location, e.operator_id, clean_note, p_photo_path);

  return e;
end $$;

-- ---------- 3. daily site reports ----------
create table public.daily_reports (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null references public.projects (id) on delete cascade,
  report_date         date not null,
  author_id           uuid references public.profiles (id) on delete set null,
  weather             public.weather_condition not null default 'clear',
  temperature_c       integer check (temperature_c is null or temperature_c between -40 and 65),
  site_conditions     text,
  work_completed      text not null check (length(trim(work_completed)) >= 5),
  activity_ids        uuid[] not null default '{}',
  equipment_ids       uuid[] not null default '{}',
  workers_on_site     integer not null default 0 check (workers_on_site >= 0),
  equipment_summary   text,
  issues_delays       text,
  safety_observations text,
  notes               text,
  photo_paths         text[] not null default '{}',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index on public.daily_reports (project_id, report_date desc, created_at desc);
create index on public.daily_reports (author_id);

create trigger daily_reports_touch before update on public.daily_reports
  for each row execute function public.touch_updated_at();

create function public.daily_report_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_staff(
    new.project_id, array['manager']::public.user_role[], 'daily_report',
    'Daily site report: ' || to_char(new.report_date, 'YYYY-MM-DD'),
    left(new.work_completed, 140),
    'daily_report', new.id, new.author_id
  );
  return new;
end $$;
create trigger daily_reports_after_ins after insert on public.daily_reports
  for each row execute function public.daily_report_after_insert();

create view public.daily_reports_view with (security_invoker = true) as
  select r.*, au.full_name as author_name
  from public.daily_reports r
  left join public.member_directory au on au.id = r.author_id and au.project_id = r.project_id;

-- ---------- 4. worker task assignments ----------
create table public.task_assignments (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id) on delete cascade,
  activity_id  uuid references public.activities (id) on delete cascade,
  worker_id    uuid not null references public.profiles (id) on delete cascade,
  assigned_by  uuid references public.profiles (id) on delete set null,
  title        text not null check (length(trim(title)) > 0),
  instructions text,
  site_area    text,
  due_date     date,
  status       text not null default 'assigned' check (status in ('assigned', 'in_progress', 'done')),
  worker_note  text,
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on public.task_assignments (worker_id, status, due_date);
create index on public.task_assignments (project_id, status);
create index on public.task_assignments (activity_id);
create index on public.task_assignments (assigned_by);

create trigger task_assignments_touch before update on public.task_assignments
  for each row execute function public.touch_updated_at();

-- Exposes only the activity's name to project members so workers can see which activity their task belongs to.
create function public.activity_title(p_activity uuid) returns text
language sql stable security definer set search_path = public as $$
  select a.name from public.activities a where a.id = p_activity and public.is_member(a.project_id)
$$;

create function public.task_assignment_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.worker_id is distinct from auth.uid() then
    perform public.push_notification(
      new.worker_id, 'assignment',
      'Task assigned: ' || new.title,
      coalesce(new.site_area, left(coalesce(new.instructions, ''), 120)),
      'task', new.id
    );
  end if;
  return new;
end $$;
create trigger task_assignments_after_ins after insert on public.task_assignments
  for each row execute function public.task_assignment_after_insert();

create function public.update_task_status(
  p_task uuid, p_status text, p_note text default null
) returns public.task_assignments
language plpgsql security definer set search_path = public as $$
declare t public.task_assignments;
begin
  if auth.uid() is null then raise exception 'not_authenticated|Please sign in again.'; end if;
  if p_status not in ('assigned', 'in_progress', 'done') then
    raise exception 'invalid|Invalid task status.';
  end if;
  select * into t from public.task_assignments where id = p_task for update;
  if not found or (t.worker_id is distinct from auth.uid() and not public.is_staff(t.project_id)) then
    raise exception 'forbidden|You cannot update this task.';
  end if;

  update public.task_assignments set
    status = p_status,
    worker_note = coalesce(nullif(trim(coalesce(p_note, '')), ''), worker_note),
    completed_at = case when p_status = 'done' then now() else null end
  where id = p_task returning * into t;
  return t;
end $$;

create view public.task_assignments_view with (security_invoker = true) as
  select t.*,
         w.full_name as worker_name,
         ab.full_name as assigned_by_name,
         public.activity_title(t.activity_id) as activity_name
  from public.task_assignments t
  left join public.member_directory w  on w.id  = t.worker_id   and w.project_id  = t.project_id
  left join public.member_directory ab on ab.id = t.assigned_by and ab.project_id = t.project_id;

-- ---------- 5. extended project_summary ----------
create or replace function public.project_summary(p_project uuid) returns jsonb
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
    'equipment', jsonb_build_object(
      'total',             (select count(*) from public.equipment where project_id = p_project),
      'available',         (select count(*) from public.equipment where project_id = p_project and status = 'available'),
      'in_use',            (select count(*) from public.equipment where project_id = p_project and status = 'in_use'),
      'under_maintenance', (select count(*) from public.equipment where project_id = p_project and status = 'under_maintenance'),
      'out_of_service',    (select count(*) from public.equipment where project_id = p_project and status = 'out_of_service')),
    'daily_reports', jsonb_build_object(
      'total', (select count(*) from public.daily_reports where project_id = p_project),
      'today', (select count(*) from public.daily_reports where project_id = p_project and report_date = today)),
    'tasks', jsonb_build_object(
      'total', (select count(*) from public.task_assignments where project_id = p_project),
      'open',  (select count(*) from public.task_assignments where project_id = p_project and status <> 'done'),
      'done',  (select count(*) from public.task_assignments where project_id = p_project and status = 'done')),
    'pending_corrections', (select count(*) from public.correction_requests where project_id = p_project and status = 'pending')
  ) into res;
  return res;
end $$;

-- ---------- 6. row level security ----------
alter table public.equipment        enable row level security;
alter table public.equipment_logs   enable row level security;
alter table public.daily_reports    enable row level security;
alter table public.task_assignments enable row level security;

create policy equipment_select on public.equipment for select to authenticated
  using (public.is_member(project_id));
create policy equipment_insert on public.equipment for insert to authenticated
  with check (public.is_staff(project_id) and created_by = (select auth.uid()));
create policy equipment_update on public.equipment for update to authenticated
  using (public.is_staff(project_id)) with check (public.is_staff(project_id));

create policy equipment_logs_select on public.equipment_logs for select to authenticated
  using (public.is_member(project_id));

create policy daily_reports_select on public.daily_reports for select to authenticated
  using (public.is_staff(project_id));
create policy daily_reports_insert on public.daily_reports for insert to authenticated
  with check (public.is_staff(project_id) and author_id = (select auth.uid()));
create policy daily_reports_update on public.daily_reports for update to authenticated
  using (public.is_manager(project_id) or (public.is_staff(project_id) and author_id = (select auth.uid())))
  with check (public.is_manager(project_id) or (public.is_staff(project_id) and author_id = (select auth.uid())));

create policy tasks_select on public.task_assignments for select to authenticated
  using (worker_id = (select auth.uid()) or public.is_staff(project_id));
create policy tasks_insert on public.task_assignments for insert to authenticated
  with check (public.is_staff(project_id) and assigned_by = (select auth.uid()));
create policy tasks_update on public.task_assignments for update to authenticated
  using (public.is_staff(project_id)) with check (public.is_staff(project_id));
create policy tasks_delete on public.task_assignments for delete to authenticated
  using (public.is_staff(project_id));

-- ---------- 7. grants ----------
revoke all on public.equipment, public.equipment_logs, public.daily_reports, public.task_assignments from anon, authenticated;
revoke all on public.equipment_view, public.equipment_logs_view, public.daily_reports_view, public.task_assignments_view from anon, authenticated;
revoke all on function
  public.report_equipment_fault(uuid, boolean, text, text, text),
  public.record_equipment_update(uuid, public.equipment_log_kind, public.equipment_status, text, uuid, text, text),
  public.daily_report_after_insert(),
  public.task_assignment_after_insert(),
  public.activity_title(uuid),
  public.update_task_status(uuid, text, text)
  from public, anon, authenticated;

grant select on public.equipment, public.equipment_logs, public.daily_reports, public.task_assignments to authenticated;
grant select on public.equipment_view, public.equipment_logs_view, public.daily_reports_view, public.task_assignments_view to authenticated;
grant insert on public.equipment, public.daily_reports, public.task_assignments to authenticated;
grant update (name, category, asset_code, location, notes) on public.equipment to authenticated;
grant update (weather, temperature_c, site_conditions, work_completed, activity_ids, equipment_ids, workers_on_site, equipment_summary, issues_delays, safety_observations, notes, photo_paths)
  on public.daily_reports to authenticated;
grant update (title, instructions, site_area, due_date, status, worker_note) on public.task_assignments to authenticated;
grant delete on public.task_assignments to authenticated;

grant execute on function
  public.report_equipment_fault(uuid, boolean, text, text, text),
  public.record_equipment_update(uuid, public.equipment_log_kind, public.equipment_status, text, uuid, text, text),
  public.activity_title(uuid),
  public.update_task_status(uuid, text, text)
  to authenticated;

grant all on public.equipment, public.equipment_logs, public.daily_reports, public.task_assignments to service_role;
grant all on public.equipment_view, public.equipment_logs_view, public.daily_reports_view, public.task_assignments_view to service_role;
grant execute on function
  public.report_equipment_fault(uuid, boolean, text, text, text),
  public.record_equipment_update(uuid, public.equipment_log_kind, public.equipment_status, text, uuid, text, text),
  public.activity_title(uuid),
  public.update_task_status(uuid, text, text)
  to service_role;

-- ---------- 8. realtime publication (live urgent alerts) ----------
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when others then null;
end $$;

do $$ begin
  alter publication supabase_realtime add table public.safety_reports;
exception when others then null;
end $$;
