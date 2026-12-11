begin;
-- One Patna sheet of 3 students; one later transferred to Bangalore. One Bangalore sheet.
-- import_call_labels takes the sheet name from these settings, as a real upload does.
select set_config('portal.import_file','Sheet.xlsx',true), set_config('portal.call_campaign','Round 9',true);
insert into public.students(id,branch_id,full_name,student_phone,lead_source,import_file,call_campaign,assigned_to) values
 ('c0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Sheet Student A','0000933001','School','Sheet.xlsx','Round 9','20000000-0000-4000-8000-000000000004'),
 ('c0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Sheet Student B','0000933002','School','Sheet.xlsx','Round 9','20000000-0000-4000-8000-000000000004'),
 ('c0000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Sheet Student C','0000933003','School','Sheet.xlsx','Round 9','20000000-0000-4000-8000-000000000004');
select set_config('portal.import_file','Other.xlsx',true);
insert into public.students(id,branch_id,full_name,student_phone,lead_source,import_file,call_campaign,assigned_to) values
 ('c0000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','Sheet Other Branch','0000933004','School','Other.xlsx','Round 9','20000000-0000-4000-8000-000000000005');
insert into private.manual_calls(id,student_id,caller_id,branch_id,day,status,file_name,campaign,created_at,previous_state,saved_state,undone) values
 ('c1000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','2047-04-13','busy','Sheet.xlsx','Round 9','2047-04-13 10:00+05:30','{}','{}',false),
 ('c1000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','2047-04-14','not_interested','Sheet.xlsx','Round 9','2047-04-14 10:00+05:30','{}','{}',false),
 ('c1000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','2047-04-14','interested','Sheet.xlsx','Round 9','2047-04-14 11:00+05:30','{}','{}',true),
 ('c1000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','2047-04-14','callback','Sheet.xlsx','Round 9','2047-04-14 12:00+05:30','{}','{}',false),
 ('c1000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000002','2047-04-14','not_interested','Other.xlsx','Round 9','2047-04-14 12:00+05:30','{}','{}',false);
insert into public.call_logs(id,student_id,branch_id,logged_by,outcome,remarks,next_callback_at,created_at) values
 ('c1000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','Busy','In class','2047-04-14 10:00+05:30','2047-04-13 10:00+05:30'),
 ('c1000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','Not Interested','Fees too high',null,'2047-04-14 10:00+05:30'),
 ('c1000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','Callback','After exams','2047-04-15 18:00+05:30','2047-04-14 12:00+05:30'),
 ('c1000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000005','Not Interested','Other branch private',null,'2047-04-14 12:00+05:30');

set local role authenticated;
do $$
declare
  patna uuid:='10000000-0000-4000-8000-000000000001'; blr uuid:='10000000-0000-4000-8000-000000000002';
  head uuid:='20000000-0000-4000-8000-000000000002'; owner_id uuid:='20000000-0000-4000-8000-000000000001';
  caller uuid:='20000000-0000-4000-8000-000000000004';
  sheets jsonb; r jsonb; a jsonb;
begin
  perform set_config('request.jwt.claim.sub',head::text,true);
  sheets:=public.call_sheets();
  assert sheets::text not like '%Other.xlsx%';
  select e into a from jsonb_array_elements(sheets) e where e->>'file'='Sheet.xlsx';
  assert (a->>'students')::int=3 and (a->>'called')::int=2 and (a->>'calls')::int=3;
  begin perform public.call_sheets(blr); raise exception 'Head listed another branch'; exception when insufficient_privilege then null; end;

  r:=public.call_sheet_export(patna,'Sheet.xlsx','Round 9');
  assert jsonb_array_length(r->'students')=3 and jsonb_array_length(r->'calls')=3 and jsonb_array_length(r->'hidden')=0;
  select e into a from jsonb_array_elements(r->'students') e where e->>'name'='Sheet Student A';
  -- Final outcome is the latest call; attempts count both; each call keeps its own remark.
  assert a#>>'{last,status}'='not_interested' and a#>>'{last,remarks}'='Fees too high' and (a->>'attempts')::int=2;
  assert a#>>'{last,caller}'='Neha Kumari' and a->>'assigned'='Neha Kumari';
  assert a->'last'->'callback'='null'::jsonb;
  select e into a from jsonb_array_elements(r->'students') e where e->>'name'='Sheet Student B';
  assert a->'last'='null'::jsonb and (a->>'attempts')::int=0;   -- undone call ignored
  select e into a from jsonb_array_elements(r->'students') e where e->>'name'='Sheet Student C';
  assert (a#>>'{last,callback}')::timestamptz='2047-04-15 18:00+05:30';
  assert (select count(*) from jsonb_array_elements(r->'calls') e where e#>>'{student,remarks}'='In class')=1;
  assert r::text not like '%Other branch private%';

  begin perform public.call_sheet_export(blr,'Other.xlsx','Round 9'); raise exception 'Head exported another branch';
  exception when insufficient_privilege then null; end;
  begin perform public.call_sheet_export(null,'Sheet.xlsx','Round 9'); raise exception 'Null branch exported';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub',caller::text,true);
  begin perform public.call_sheets(); raise exception 'Caller listed sheets'; exception when insufficient_privilege then null; end;
  begin perform public.call_sheet_export(patna,'Sheet.xlsx','Round 9'); raise exception 'Caller exported'; exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  assert public.call_sheets()::text like '%Other.xlsx%' and public.call_sheets(patna)::text not like '%Other.xlsx%';
  assert jsonb_array_length(public.call_sheet_export(blr,'Other.xlsx','Round 9')->'students')=1;
  perform public.transfer_student('c0000000-0000-4000-8000-000000000001',blr,'Sheet test');
  -- Owner still sees the transferred student's details on the Patna sheet.
  r:=public.call_sheet_export(patna,'Sheet.xlsx','Round 9');
  assert jsonb_array_length(r->'students')=3 and r::text like '%Fees too high%';

  perform set_config('request.jwt.claim.sub',head::text,true);
  r:=public.call_sheet_export(patna,'Sheet.xlsx','Round 9');
  assert jsonb_array_length(r->'students')=2 and jsonb_array_length(r->'hidden')=1;
  -- The sheet list keeps the transferred student in the totals, matching the export.
  select e into a from jsonb_array_elements(public.call_sheets()) e where e->>'file'='Sheet.xlsx';
  assert (a->>'students')::int=3 and (a->>'called')::int=2;
  assert r#>>'{hidden,0,status}'='not_interested' and (r#>>'{hidden,0,attempts}')::int=2;
  assert jsonb_array_length(r->'calls')=3;
  assert r::text not like '%Fees too high%' and r::text not like '%In class%' and r::text not like '%0000933001%';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.audit_logs where action='export_call_sheet' and created_at=now() and actor_id='20000000-0000-4000-8000-000000000002')=2;
end $$;
update public.staff_profiles set is_active=false where id='20000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$ begin
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  begin perform public.call_sheets(); raise exception 'Deactivated head listed sheets'; exception when insufficient_privilege then null; end;
end $$;
reset role; set local role anon;
do $$ begin
  begin perform public.call_sheets(); raise exception 'Anonymous list'; exception when insufficient_privilege then null; end;
end $$;
rollback;
