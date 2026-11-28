-- LOCAL TEST: QR validity period. Runs after 01_rules_and_rls.sql (re-uses its helpers and users).
do $$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  mgr uuid := 'a0000000-0000-0000-0000-000000000001';
  eng uuid := 'a0000000-0000-0000-0000-000000000002';
  w1  uuid := 'a0000000-0000-0000-0000-000000000003';
  w2  uuid := 'a0000000-0000-0000-0000-000000000004';
  q_future text; q_past text; q_open text; q_window text; q_id uuid; n int;
begin
  perform t.reset();
  delete from public.attendance where user_id in (w1, w2);
  insert into public.qr_codes (project_id,label,valid_from) values (p,'Future gate', now() + interval '2 hours');
  insert into public.qr_codes (project_id,label,valid_until) values (p,'Past gate', now() - interval '1 hour');
  insert into public.qr_codes (project_id,label) values (p,'Open gate');
  insert into public.qr_codes (project_id,label,valid_from,valid_until) values (p,'Window gate', now() - interval '1 hour', now() + interval '1 hour');
  select code_value into q_future from public.qr_codes where label='Future gate';
  select code_value into q_past   from public.qr_codes where label='Past gate';
  select code_value into q_open   from public.qr_codes where label='Open gate';
  select code_value into q_window from public.qr_codes where label='Window gate';

  perform t.as_user(w1);
  perform t.raises(format('select public.record_attendance(%L,''check_in'')',q_future),'qr_not_yet_valid','code not valid yet is refused');
  perform t.raises(format('select public.record_attendance(%L,''check_in'')',q_past),'qr_expired','expired code is refused');
  perform public.record_attendance(q_open,'check_in');
  perform t.ok(true,'code with no end date works');
  perform public.record_attendance(q_open,'check_out');
  perform public.record_attendance(q_window,'check_in');
  perform t.ok(true,'code inside its window works');
  perform t.reset();

  -- the window ends while the person is on site: check-out must still work
  update public.qr_codes set valid_until = now() - interval '1 minute' where label='Window gate';
  perform t.as_user(w1);
  perform public.record_attendance(q_window,'check_out');
  perform t.ok(true,'check-out still works after the code expired');
  perform t.raises(format('select public.record_attendance(%L,''check_in'')',q_window),'qr_expired','new check-in with the expired code is refused');
  perform t.reset();

  -- a hand-deactivated code stops check-out too
  update public.qr_codes set valid_until = null, active = true where label='Window gate';
  perform t.as_user(w2);
  perform public.record_attendance(q_window,'check_in');
  perform t.reset();
  update public.qr_codes set active = false where label='Window gate';
  perform t.as_user(w2);
  perform t.raises(format('select public.record_attendance(%L,''check_out'')',q_window),'invalid_code','deactivated code refuses check-out');
  perform t.reset();

  -- the period must make sense
  perform t.as_user(mgr);
  perform t.raises(format('insert into public.qr_codes (project_id,label,valid_from,valid_until) values (%L,''Bad'', now(), now() - interval ''1 day'')',p),'23514','end before start is rejected');
  update public.qr_codes set valid_until = now() + interval '7 days' where label='Open gate';
  select count(*) into n from public.qr_codes where label='Open gate' and valid_until is not null;
  perform t.ok(n=1,'manager can change the validity of a code');
  perform t.reset();

  perform t.as_user(eng);
  update public.qr_codes set valid_until = now() + interval '9 days' where label='Open gate';
  perform t.reset();
  select count(*) into n from public.qr_codes where label='Open gate' and valid_until > now() + interval '8 days';
  perform t.ok(n=0,'engineer cannot change a code''s validity');
end $$;
select count(*) || ' checks passed (total)' as result from t.results;
