begin;
insert into public.students(id,branch_id,full_name,student_phone,lead_source)
values ('b006c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000001','Export Demo Student','0000922043','School'),
       ('b106c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000002','Export Other Branch','0000922044','School');
insert into private.manual_calls(id,student_id,caller_id,branch_id,day,status,file_name,campaign,created_at,previous_state,saved_state,undone) values
 ('b006c733-0000-4000-8000-000000000001','b006c733-d33e-4b4d-8820-31ef411e16ab','20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','2047-04-13','busy','Example.xlsx','Round 2','2047-04-13 12:00+05:30','{}','{}',false),
 ('b006c733-0000-4000-8000-000000000002','b006c733-d33e-4b4d-8820-31ef411e16ab','20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','2047-04-13','not_interested','Example.xlsx','Round 2','2047-04-13 12:05+05:30','{}','{}',false),
 ('b006c733-0000-4000-8000-000000000003','b006c733-d33e-4b4d-8820-31ef411e16ab','20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','2047-04-13','interested','Example.xlsx','Round 2','2047-04-13 12:06+05:30','{}','{}',true),
 ('b106c733-0000-4000-8000-000000000001','b106c733-d33e-4b4d-8820-31ef411e16ab','20000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000002','2047-04-13','not_interested','Other.xlsx','Round 1','2047-04-13 12:10+05:30','{}','{}',false);
insert into public.call_logs(id,student_id,branch_id,logged_by,outcome,remarks,next_callback_at,created_at) values
 ('b006c733-0000-4000-8000-000000000001','b006c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','Busy','In class','2047-04-14 12:00+05:30','2047-04-13 12:00+05:30'),
 ('b006c733-0000-4000-8000-000000000002','b006c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','Not Interested','Fees too high',null,'2047-04-13 12:05+05:30'),
 ('b106c733-0000-4000-8000-000000000001','b106c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000005','Not Interested','Other branch private',null,'2047-04-13 12:10+05:30');

set local role authenticated;
do $$
declare
  caller uuid:='20000000-0000-4000-8000-000000000004'; blr_caller uuid:='20000000-0000-4000-8000-000000000005';
  patna uuid:='10000000-0000-4000-8000-000000000001'; blr uuid:='10000000-0000-4000-8000-000000000002';
  head uuid:='20000000-0000-4000-8000-000000000002'; owner_id uuid:='20000000-0000-4000-8000-000000000001';
  day date:='2047-04-13'; rows jsonb;
begin
  perform set_config('request.jwt.claim.sub',head::text,true);
  rows:=public.daily_call_export(day);
  -- Own branch only, undone call excluded, each call keeps its own remark.
  assert jsonb_array_length(rows)=2;
  assert rows::text not like '%Other branch private%' and rows::text not like '%0000922044%';
  assert rows#>>'{0,student,remarks}'='In class' and rows#>>'{1,student,remarks}'='Fees too high';
  assert rows->0->'student'->'callback'='null'::jsonb;
  assert rows#>>'{0,caller}'='Neha Kumari' and rows#>>'{0,branch}' is not null;
  assert jsonb_array_length(public.daily_call_export(day,null,caller))=2;
  -- A head cannot widen scope by branch or caller.
  begin perform public.daily_call_export(day,blr); raise exception 'Head exported another branch';
  exception when insufficient_privilege then null; end;
  begin perform public.daily_call_export(day,null,blr_caller); raise exception 'Head exported another branch caller';
  exception when insufficient_privilege then null; end;
  assert jsonb_array_length(public.daily_call_export(day,patna,blr_caller))=0;
  -- Callers cannot export.
  perform set_config('request.jwt.claim.sub',caller::text,true);
  begin perform public.daily_call_export(day,null,caller); raise exception 'Caller exported';
  exception when insufficient_privilege then null; end;
  -- Owner sees all branches; a transferred student stays a row without details for the old head.
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  assert jsonb_array_length(public.daily_call_export(day))=3;
  assert jsonb_array_length(public.daily_call_export(day,blr))=1;
  perform public.transfer_student('b006c733-d33e-4b4d-8820-31ef411e16ab',blr,'Export test');
  perform set_config('request.jwt.claim.sub',head::text,true);
  rows:=public.daily_call_export(day);
  assert jsonb_array_length(rows)=2 and rows->0->'student'='null'::jsonb;
  assert rows::text not like '%In class%' and rows::text not like '%0000922043%';
end $$;
reset role;
-- Every export is audited.
do $$ begin
  assert (select count(*) from public.audit_logs where action='export_daily_calls' and created_at=now() and actor_id='20000000-0000-4000-8000-000000000002')>=3;
  assert (select count(*) from public.audit_logs where action='export_daily_calls' and created_at=now() and actor_id='20000000-0000-4000-8000-000000000001')=2;
end $$;
-- Deactivated managers lose export immediately.
update public.staff_profiles set is_active=false where id='20000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$ begin
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  begin perform public.daily_call_export('2047-04-13'); raise exception 'Deactivated head exported';
  exception when insufficient_privilege then null; end;
end $$;
reset role; set local role anon;
do $$ begin
  begin perform public.daily_call_export('2047-04-13'); raise exception 'Anonymous export';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
