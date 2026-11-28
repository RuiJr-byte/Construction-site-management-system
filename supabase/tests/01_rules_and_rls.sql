-- LOCAL TEST: business rules + row level security, run after 00_mock_supabase.sql
-- and the migration. Stops at the first failure.  psql -v ON_ERROR_STOP=1 -f this_file
create schema if not exists t;
create table t.results (n serial, name text);
grant usage on schema t to authenticated, anon, service_role;
grant all on t.results to authenticated, anon, service_role;
grant all on sequence t.results_n_seq to authenticated, anon, service_role;

create function t.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function t.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
end $$;
create function t.reset() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); end $$;
create function t.ok(c boolean, msg text) returns void language plpgsql as $$
begin
  if c is not true then raise exception 'FAIL: %', msg; end if;
  insert into t.results (name) values (msg);
end $$;
-- run sql expecting an error whose message starts with prefix
create function t.raises(q text, prefix text, msg text) returns void language plpgsql as $$
declare m text; st text;
begin
  begin execute q; m := null;
  exception when others then m := sqlerrm; st := sqlstate; end;
  if m is null then raise exception 'FAIL (no error): %', msg; end if;
  if prefix is not null and position(prefix in m) <> 1 and st <> prefix then
    raise exception 'FAIL (wrong error "%" / %): %', m, st, msg; end if;
  insert into t.results (name) values (msg);
end $$;

do $$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  p2 uuid := '10000000-0000-0000-0000-000000000002';
  mgr uuid := 'a0000000-0000-0000-0000-000000000001';
  eng uuid := 'a0000000-0000-0000-0000-000000000002';
  w1  uuid := 'a0000000-0000-0000-0000-000000000003';
  w2  uuid := 'a0000000-0000-0000-0000-000000000004';
  w3  uuid := 'a0000000-0000-0000-0000-000000000005';  -- will be deactivated
  out_ uuid := 'a0000000-0000-0000-0000-000000000006'; -- member of another project
  nomem uuid := 'a0000000-0000-0000-0000-000000000007'; -- signed up by themselves, no membership
  qr text; qr_old text; qr_other text; act uuid; act2 uuid; rep1 uuid; rep2 uuid; rep3 uuid;
  n int; r record; corr uuid; att uuid; j jsonb;
begin
  -- fixtures (as superuser)
  insert into auth.users (id, email) values
   (mgr,'mgr@x.test'),(eng,'eng@x.test'),(w1,'w1@x.test'),(w2,'w2@x.test'),(w3,'w3@x.test'),(out_,'out@x.test'),(nomem,'nomem@x.test');
  insert into public.projects (id, name, timezone, work_start) values (p,'Tower A','UTC','08:00'),(p2,'Other site','UTC','08:00');
  perform public.admin_register_member(mgr,p,'Maria Manager','mgr@x.test','E001',null,'manager');
  perform public.admin_register_member(eng,p,'Eli Engineer','eng@x.test','E002',null,'engineer');
  perform public.admin_register_member(w1,p,'Will Worker','w1@x.test','E003','+244 900',  'worker');
  perform public.admin_register_member(w2,p,'Wanda Worker','w2@x.test','E004',null,'worker');
  perform public.admin_register_member(w3,p,'Walt Worker','w3@x.test','E005',null,'worker');
  perform public.admin_register_member(out_,p2,'Olga Other','out@x.test','E006',null,'manager');
  insert into public.qr_codes (project_id,label) values (p,'Main gate'),(p,'Old gate'),(p2,'Other gate');
  select code_value into qr from public.qr_codes where label='Main gate';
  select code_value into qr_old from public.qr_codes where label='Old gate';
  select code_value into qr_other from public.qr_codes where label='Other gate';
  update public.qr_codes set active=false where label='Old gate';
  insert into public.activities (project_id,name,status,progress_pct,planned_start,planned_end,engineer_id,created_by) values
    (p,'Foundations','pending',0,current_date-10,current_date+20,eng,mgr) returning id into act;
  insert into public.activities (project_id,name,status,progress_pct,planned_end,created_by) values
    (p,'Roofing','pending',0,current_date-2,mgr) returning id into act2;

  -- ===== roles & privacy =====
  perform t.as_user(w1);
  select count(*) into n from public.activities;                       perform t.ok(n=0,'worker sees no activities');
  select count(*) into n from public.qr_codes;                         perform t.ok(n=0,'worker cannot read QR codes');
  select count(*) into n from public.profiles;                         perform t.ok(n=1,'worker sees only own profile');
  select count(*) into n from public.member_directory;                 perform t.ok(n=5,'worker sees names on own project only');
  perform t.raises('select email from public.member_directory','42703','directory hides e-mail');
  perform t.raises('insert into public.attendance(project_id,user_id,event_type) values (''10000000-0000-0000-0000-000000000001'', ''a0000000-0000-0000-0000-000000000003'', ''check_in'')','42501','direct attendance insert denied');
  perform t.raises('update public.profiles set full_name=''Hacker'' where id=''a0000000-0000-0000-0000-000000000003''','42501','worker cannot rename self (manager does that)');
  update public.profiles set phone='+244 911' where id=w1;
  select count(*) into n from public.profiles where phone='+244 911'; perform t.ok(n=1,'worker can edit own phone');
  perform t.raises('select public.admin_register_member(gen_random_uuid(),''10000000-0000-0000-0000-000000000001'',''x'',''x@x'',null,null,''manager'')','42501','authenticated cannot register members');
  perform t.reset();

  perform t.as_user(eng);
  select count(*) into n from public.activities;                       perform t.ok(n=2,'engineer sees activities');
  select count(*) into n from public.qr_codes;                         perform t.ok(n=0,'engineer cannot read QR code values');
  select count(*) into n from public.profiles;                         perform t.ok(n=5,'engineer sees project profiles, not other project');
  perform t.reset();

  perform t.as_user(out_);
  select count(*) into n from public.activities;                       perform t.ok(n=0,'other project manager sees nothing here');
  select count(*) into n from public.profiles where id<>out_;          perform t.ok(n=0,'other project cannot read our profiles');
  perform t.raises(format('select public.record_attendance(%L,''check_in'')', qr),'invalid_code','other project cannot use our QR');
  perform t.reset();

  perform t.as_user(nomem);
  select count(*) into n from public.projects;                         perform t.ok(n=0,'self-signed user has no access (no profile/membership)');
  perform t.raises(format('select public.record_attendance(%L,''check_in'')', qr),'invalid_code','non-member cannot scan');
  perform t.reset();

  perform t.as_anon();
  perform t.raises('select * from public.projects','42501','anon cannot read tables');
  perform t.raises('select public.project_summary(''10000000-0000-0000-0000-000000000001'')','42501','anon cannot call RPC');
  perform t.reset();

  -- ===== activities =====
  perform t.as_user(w1);
  perform t.raises(format('select public.update_activity_progress(%L,10,''in_progress'')',act),'forbidden','worker cannot update progress');
  perform t.reset();
  perform t.as_user(eng);
  perform t.raises(format('select public.update_activity_progress(%L,150,''in_progress'')',act),'invalid_progress','progress > 100 rejected');
  perform t.raises(format('select public.update_activity_progress(%L,-5,''in_progress'')',act),'invalid_progress','progress < 0 rejected');
  perform t.raises(format('select public.update_activity_progress(%L,50,''completed'')',act),'invalid_progress','completed needs 100');
  perform t.raises(format('select public.update_activity_progress(%L,100,''in_progress'')',act),'invalid_progress','100 must be completed');
  perform t.raises(format('select public.update_activity_progress(%L,20,''delayed'')',act),'reason_required','delayed needs a reason');
  perform t.raises(format('select public.update_activity_progress(%L,20,''delayed'','''',''   '')',act),'reason_required','blank reason rejected');
  perform t.raises(format('select public.update_activity_progress(%L,10,''pending'')',act),'invalid_progress','pending with progress rejected');
  perform t.raises(format('update public.activities set progress_pct=99 where id=%L',act),'42501','progress cannot be edited directly');
  perform public.update_activity_progress(act,40,'in_progress','Poured slab A');
  perform public.update_activity_progress(act2,10,'delayed','Rain','Heavy rain, crane unavailable');
  select count(*) into n from public.progress_updates where activity_id=act; perform t.ok(n=1,'progress update recorded');
  select count(*) into n from public.activities where id=act and actual_start=current_date and progress_pct=40 and status='in_progress';
  perform t.ok(n=1,'actual start + progress stored');
  perform t.ok(public.project_progress(p)=25,'overall progress recalculated (40 and 10 -> 25)');
  perform t.reset();
  perform t.as_user(mgr);
  select count(*) into n from public.notifications where type='activity_delayed'; perform t.ok(n=1,'manager notified of delay');
  perform t.reset();
  perform t.as_user(eng);
  perform public.update_activity_progress(act,100,'completed');
  select count(*) into n from public.activities where id=act and actual_end=current_date and status='completed'; perform t.ok(n=1,'completion sets 100 % and end date');
  perform public.update_activity_progress(act2,10,'in_progress');
  select count(*) into n from public.activities where id=act2 and delay_reason is null; perform t.ok(n=1,'delay reason cleared when no longer delayed');
  perform t.reset();

  -- ===== QR attendance =====
  perform t.as_user(w1);
  perform t.raises('select public.record_attendance(''nonsense'',''check_in'')','invalid_code','invalid QR rejected');
  perform t.raises(format('select public.record_attendance(%L,''check_in'')',qr_old),'invalid_code','deactivated QR rejected');
  perform t.raises(format('select public.record_attendance(%L,''check_in'')',qr_other),'invalid_code','QR of another project rejected');
  perform t.raises(format('select public.record_attendance(%L,''check_out'')',qr),'no_check_in','check-out without check-in rejected');
  select * into r from public.record_attendance(qr,'check_in');
  perform t.ok(r.sync_status='synchronized' and r.event_type='check_in' and r.source='qr','check-in stored as synchronized with server time');
  perform t.raises(format('select public.record_attendance(%L,''check_in'')',qr),'duplicate','duplicate check-in rejected');
  select * into r from public.record_attendance(qr,'check_out');
  perform t.ok(r.event_type='check_out','check-out stored');
  perform t.raises(format('select public.record_attendance(%L,''check_out'')',qr),'no_check_in','double check-out rejected');
  select * into r from public.record_attendance(qr,'check_in');
  perform t.ok(r.event_type='check_in','second visit in a day allowed');
  select count(*) into n from public.attendance_view; perform t.ok(n=3,'worker sees own 3 events');
  perform t.reset();
  perform t.as_user(w2);
  select count(*) into n from public.attendance_view; perform t.ok(n=0,'worker cannot see colleagues attendance');
  perform t.raises(format('select * from public.daily_attendance(%L,current_date)',p),'forbidden','worker cannot open daily list');
  perform t.reset();

  -- ===== daily list =====
  perform t.as_user(eng);
  select count(*) into n from public.daily_attendance(p,current_date) where status='present' or status='late';
  perform t.ok(n=1,'daily list: one worker has checked in');
  select count(*) into n from public.daily_attendance(p,current_date) where status='absent';
  perform t.ok(n=2 or n=3,'daily list: others absent (w2, w3, engineer)');
  select count(*) into n from public.daily_attendance(p,current_date) where member_role='manager'; perform t.ok(n=0,'managers not in the attendance roster');
  select last_event into r from public.daily_attendance(p,current_date) where member_id=w1; perform t.ok(r.last_event='check_in','daily list shows last event');
  perform t.reset();

  -- ===== corrections =====
  perform t.as_user(w2);
  perform t.raises(format('select public.request_correction(%L,%L,''check_in'',now()-interval ''2 hours'',''Scanner failed at gate'')',p,w1),'forbidden','worker cannot request for someone else');
  perform t.raises(format('select public.request_correction(%L,%L,''check_in'',now()+interval ''2 hours'',''Scanner failed at gate'')',p,w2),'invalid_time','future time rejected');
  perform t.raises(format('select public.request_correction(%L,%L,''check_in'',now()-interval ''40 days'',''Scanner failed at gate'')',p,w2),'invalid_time','too old rejected');
  perform t.raises(format('select public.request_correction(%L,%L,''check_in'',now()-interval ''2 hours'',''x'')',p,w2),'reason_required','reason required');
  select id into corr from public.request_correction(p,w2,'check_in',now()-interval '2 hours','Scanner failed at gate');
  perform t.reset();
  perform t.as_user(mgr);
  select count(*) into n from public.notifications where type='correction_request'; perform t.ok(n=1,'manager notified of correction request');
  perform t.reset();
  perform t.as_user(eng);
  perform t.raises(format('select public.review_correction(%L,true,null)',corr),'forbidden','engineer cannot approve corrections');
  select count(*) into n from public.corrections_view; perform t.ok(n=1,'engineer can see correction requests');
  perform t.reset();
  perform t.as_user(w1);
  select count(*) into n from public.corrections_view; perform t.ok(n=0,'other worker cannot see correction');
  perform t.reset();
  perform t.as_user(mgr);
  perform t.raises(format('select public.review_correction(%L,false,null)',corr),'note_required','rejecting needs a reason');
  perform public.review_correction(corr,true,'OK, scanner was down');
  select count(*) into n from public.attendance where user_id=w2 and source='correction' and correction_id=corr and event_type='check_in';
  perform t.ok(n=1,'approval adds a new traceable attendance record');
  select reviewed_by into r from public.correction_requests where id=corr; perform t.ok(r.reviewed_by=mgr,'reviewer and time recorded');
  perform t.raises(format('select public.review_correction(%L,true,null)',corr),'already_reviewed','cannot review twice');
  perform t.reset();
  perform t.as_user(w2);
  select count(*) into n from public.notifications where type='correction_decision'; perform t.ok(n=1,'worker notified of decision');
  select count(*) into n from public.attendance_view where source='correction'; perform t.ok(n=1,'worker sees corrected record');
  perform t.reset();

  -- ===== safety =====
  perform t.as_user(w1);
  insert into public.safety_reports (project_id,reporter_id,type,description,location,occurred_at,severity,status,ref)
    values (p,w1,'unsafe_condition','Exposed rebar at stair core','Level 2 stair',now()-interval '10 minutes','critical','resolved','HACK')
    returning id into rep1;
  select status, ref into r from public.safety_reports where id=rep1;
  perform t.ok(r.status='submitted' and r.ref like 'SR-%' and r.ref<>'HACK','status forced to submitted + reference generated');
  insert into public.safety_reports (project_id,reporter_id,type,description,location,occurred_at,severity)
    values (p,w1,'near_miss','Tool dropped from scaffold','Block B',now()-interval '1 hour','low') returning id into rep2;
  perform t.raises(format('insert into public.safety_reports (project_id,reporter_id,type,description,location,occurred_at,severity) values (%L,%L,''other'',''Some text here'',''x'',now(),''low'')',p,w2),'42501','cannot report as someone else');
  perform t.raises(format('insert into public.safety_reports (project_id,reporter_id,type,description,location,occurred_at,severity) values (%L,%L,''other'',''Some text here'',''x'',now()+interval ''1 day'',''low'')',p,w1),'invalid_time','future event time rejected');
  perform t.raises(format('select public.update_safety_report(%L,''under_review'')',rep1),'forbidden','worker cannot change status');
  perform t.raises(format('update public.safety_reports set status=''resolved'' where id=%L',rep1),'42501','direct status update denied');
  perform t.reset();
  perform t.as_user(w2);
  select count(*) into n from public.safety_reports_view; perform t.ok(n=0,'other worker cannot see these reports');
  perform t.reset();
  perform t.as_user(eng);
  select count(*) into n from public.notifications where type='urgent_safety' and target_id=rep1; perform t.ok(n=1,'critical report alerts engineer');
  select count(*) into n from public.notifications where type='review_waiting' and target_id=rep2; perform t.ok(n=1,'low report goes to review queue');
  select count(*) into n from public.safety_reports_view; perform t.ok(n=2,'engineer sees all reports');
  perform t.raises(format('select public.update_safety_report(%L,''resolved'',null,''done'')',rep1),'invalid_transition','cannot resolve before review');
  perform public.update_safety_report(rep1,'under_review',eng,'Taking a look');
  perform t.raises(format('select public.update_safety_report(%L,''resolved'')',rep1),'note_required','resolve needs a note');
  perform t.raises(format('select public.update_safety_report(%L,''action_required'')',rep1),'note_required','action required needs a note');
  perform t.raises(format('select public.update_safety_report(%L,''submitted'',null,''x'')',rep1),'invalid_transition','cannot go back to submitted');
  perform t.raises(format('select public.update_safety_report(%L,''under_review'',%L)',rep1,w2),'invalid','responsible person must be staff');
  perform public.add_safety_action(rep1,'Cover rebar caps and cordon stair core',eng);
  perform public.update_safety_report(rep1,'action_required',null,'Caps and barrier needed');
  perform public.update_safety_report(rep1,'resolved',null,'Caps fitted, barrier in place, checked by engineer');
  perform t.reset();
  perform t.as_user(mgr);
  perform public.update_safety_report(rep1,'under_review',null,'Re-opened for a second check');
  select count(*) into n from public.safety_log_view where report_id=rep1; perform t.ok(n>=5,'every status change is logged');
  perform t.reset();
  perform t.as_user(w1);
  select status into r from public.safety_reports where id=rep1; perform t.ok(r.status='under_review','reporter sees real status');
  select count(*) into n from public.notifications where type='safety_status'; perform t.ok(n>=3,'reporter notified on each change');
  select count(*) into n from public.safety_actions_view where report_id=rep1; perform t.ok(n=1,'reporter can see follow-up actions on own report');
  perform t.reset();
  perform t.as_user(eng);
  select id into att from public.safety_actions where report_id=rep1;
  perform public.complete_safety_action(att);
  select count(*) into n from public.safety_actions where id=att and done_by=eng and done_at is not null; perform t.ok(n=1,'follow-up action can be completed');
  perform t.reset();

  -- ===== notifications =====
  perform t.as_user(w1);
  select count(*) into n from public.notifications where user_id<>w1; perform t.ok(n=0,'users only see own notifications');
  update public.notifications set is_read=true;
  select count(*) into n from public.notifications where not is_read; perform t.ok(n=0,'notifications can be marked read');
  perform t.raises('update public.notifications set title=''x''','42501','cannot edit notification text');
  update public.profiles set notify_safety=false where id=w1;
  perform t.reset();
  perform t.as_user(eng);
  update public.profiles set notify_safety=false where id=eng;
  perform t.reset();
  perform t.as_user(w1);
  insert into public.safety_reports (project_id,reporter_id,type,description,location,occurred_at,severity)
    values (p,w1,'accident','Worker slipped on ramp','Ramp',now(),'high') returning id into rep3;
  insert into public.safety_reports (project_id,reporter_id,type,description,location,occurred_at,severity)
    values (p,w1,'other','Missing signage at gate','Gate',now(),'medium');
  perform t.reset();
  perform t.as_user(eng);
  select count(*) into n from public.notifications where type='urgent_safety' and target_id=rep3; perform t.ok(n=1,'urgent alerts cannot be switched off');
  select count(*) into n from public.notifications where type='review_waiting' and title like '%' and created_at > now()-interval '5 seconds' and target_id<>rep2 and target_id<>rep1;
  perform t.ok(n=0,'optional notices respect preferences');
  perform public.sync_deadline_notifications(); perform public.sync_deadline_notifications();
  select count(*) into n from public.notifications where type='deadline'; perform t.ok(n=1,'deadline notice created once (Roofing overdue)');
  perform t.reset();

  -- ===== summaries =====
  perform t.as_user(mgr);
  j := public.project_summary(p);
  perform t.ok((j->'safety'->>'open')::int=4 and (j->'activities'->>'total')::int=2 and (j->>'pending_corrections')::int=0,'project summary numbers');
  perform t.ok((j->'activities'->>'overdue')::int=1,'overdue count');
  perform t.reset();
  perform t.as_user(w1);
  perform t.raises(format('select public.project_summary(%L)',p),'forbidden','worker cannot open summaries');
  perform t.reset();

  -- ===== admin =====
  perform t.as_user(mgr);
  perform t.raises(format('select public.admin_update_member(%L,%L,''Maria'',null,null,''engineer'',''active'')',p,mgr),'invalid','manager cannot demote self');
  perform t.raises(format('select public.admin_update_member(%L,%L,''Maria'',null,null,''manager'',''inactive'')',p,mgr),'invalid','manager cannot deactivate self');
  perform public.admin_update_member(p,w3,'Walt Worker','E005',null,'worker','inactive');
  update public.qr_codes set active=false where label='Main gate';
  select count(*) into n from public.qr_codes where active; perform t.ok(n=0,'manager can deactivate QR');
  insert into public.qr_codes (project_id,label) values (p,'New gate');
  update public.projects set timezone='Europe/Lisbon' where id=p;
  perform t.raises(format('update public.projects set timezone=''Mars/Base'' where id=%L',p),'invalid_timezone','bad time zone rejected');
  perform t.reset();
  perform t.as_user(eng);
  perform t.raises(format('select public.admin_update_member(%L,%L,''x'',null,null,''manager'',''active'')',p,w1),'forbidden','engineer cannot manage users');
  select count(*) into n from public.projects where name='Tower A'; perform t.ok(n=1,'engineer can read project');
  update public.projects set name='Hacked' where id=p;
  select count(*) into n from public.projects where name='Hacked'; perform t.ok(n=0,'engineer cannot edit project');
  perform t.reset();
  perform t.as_user(w3);
  select count(*) into n from public.projects; perform t.ok(n=0,'deactivated user loses all access');
  perform t.raises(format('select public.record_attendance(%L,''check_in'')',(select code_value from public.qr_codes where label='New gate')),'invalid_code','deactivated user cannot scan');
  perform t.reset();
end $$;
select count(*) || ' checks passed' as result from t.results;
