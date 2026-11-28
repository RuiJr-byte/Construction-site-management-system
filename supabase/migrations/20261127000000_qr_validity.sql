-- QR codes with a validity period (timespan).
-- Run this AFTER 20261122000000_release1.sql. Safe to run once.
--
-- valid_from  : the code cannot be used to CHECK IN before this moment (null = from creation)
-- valid_until : the code cannot be used to CHECK IN after this moment  (null = no end)
-- A person who checked in while the code was valid can still check out after it expired, so nobody
-- is stuck on site. A code that was deactivated by hand stops working for both.

alter table public.qr_codes
  add column valid_from  timestamptz,
  add column valid_until timestamptz;

alter table public.qr_codes
  add constraint qr_codes_valid_range check (valid_from is null or valid_until is null or valid_until > valid_from);

-- managers may change the period of an existing code
grant update (valid_from, valid_until) on public.qr_codes to authenticated;

create or replace function public.record_attendance(p_code text, p_event public.attendance_event)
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

  -- the validity period applies to check-in only (see the note at the top of this file)
  if p_event = 'check_in' then
    if q.valid_from is not null and now() < q.valid_from then
      raise exception 'qr_not_yet_valid|This QR code is not valid yet. It starts on %. Ask your supervisor if you need to check in now.',
        to_char(q.valid_from at time zone tz, 'DD Mon YYYY "at" HH24:MI');
    end if;
    if q.valid_until is not null and now() > q.valid_until then
      raise exception 'qr_expired|This QR code expired on %. Ask your supervisor for the current code.',
        to_char(q.valid_until at time zone tz, 'DD Mon YYYY "at" HH24:MI');
    end if;
  end if;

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
