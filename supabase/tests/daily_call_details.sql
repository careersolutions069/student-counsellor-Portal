begin;
insert into public.students(id,branch_id,full_name,student_phone,lead_source)
values ('a006c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000001',
        'Demo Report Student','0000922042','School');

insert into private.manual_calls(id,student_id,caller_id,branch_id,day,status,file_name,campaign,created_at,previous_state,saved_state,undone)
select gen_random_uuid(),'a006c733-d33e-4b4d-8820-31ef411e16ab','20000000-0000-4000-8000-000000000004',
       '10000000-0000-4000-8000-000000000001','2047-04-13',
       case when n <= 3 then 'not_interested' else 'busy' end::private.manual_status,
       'Example.xlsx','Round 2','2047-04-13 12:00:00+05:30'::timestamptz + n * interval '1 minute','{}','{}', n=3
from generate_series(1,30) n;

insert into public.call_logs(id,student_id,branch_id,logged_by,outcome,remarks,created_at)
select id,student_id,branch_id,caller_id,'Not Interested',
       case when created_at='2047-04-13 12:01:00+05:30' then 'Asked about fees' else 'Chose another college' end,created_at
from private.manual_calls where student_id='a006c733-d33e-4b4d-8820-31ef411e16ab' and status='not_interested' and not undone;

-- Busy rows carry an automatic retry time; only a Call back row is a requested callback.
insert into public.call_logs(id,student_id,branch_id,logged_by,outcome,remarks,next_callback_at,created_at)
select id,student_id,branch_id,caller_id,'Busy',null,created_at+interval '1 day',created_at
from private.manual_calls where student_id='a006c733-d33e-4b4d-8820-31ef411e16ab' and status='busy' and not undone;
insert into private.manual_calls(id,student_id,caller_id,branch_id,day,status,file_name,campaign,created_at,previous_state,saved_state)
values ('c006c733-d33e-4b4d-8820-31ef411e16ab','a006c733-d33e-4b4d-8820-31ef411e16ab','20000000-0000-4000-8000-000000000004',
        '10000000-0000-4000-8000-000000000001','2047-04-13','callback','Example.xlsx','Round 2','2047-04-13 13:00:00+05:30','{}','{}');
insert into public.call_logs(id,student_id,branch_id,logged_by,outcome,remarks,next_callback_at,created_at)
values ('c006c733-d33e-4b4d-8820-31ef411e16ab','a006c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000001',
        '20000000-0000-4000-8000-000000000004','Callback','After exams','2047-04-14 17:30:00+05:30','2047-04-13 13:00:00+05:30');
-- A stale past visit must not show; the upcoming one must.
insert into public.appointments(student_id,branch_id,scheduled_at,status,created_by,created_at) values
 ('a006c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000001','2020-01-01 11:00:00+05:30','scheduled','20000000-0000-4000-8000-000000000004','2020-01-01'),
 ('a006c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000001','2047-04-20 11:00:00+05:30','scheduled','20000000-0000-4000-8000-000000000004','2047-04-13 13:05:00+05:30');

set local role authenticated;
do $$
declare
  caller uuid:='20000000-0000-4000-8000-000000000004';
  patna uuid:='10000000-0000-4000-8000-000000000001';
  head uuid:='20000000-0000-4000-8000-000000000002';
  owner_id uuid:='20000000-0000-4000-8000-000000000001';
  day date:='2047-04-13';
  rows jsonb;
  cursor_row jsonb;
begin
  perform set_config('request.jwt.claim.sub',head::text,true);
  rows:=public.daily_call_details(caller,day,'not_interested');
  assert jsonb_array_length(rows)=2;
  assert rows#>>'{0,student,remarks}'='Chose another college';
  assert rows#>>'{1,student,remarks}'='Asked about fees';
  assert rows#>>'{0,student,campaign}'='Round 2';
  assert public.daily_call_details(caller,day+1,'not_interested')='[]'::jsonb;
  assert public.daily_call_report(caller,day)::text not like '%Asked about fees%';
  assert public.manager_daily_reports(day,patna)::text not like '%0000922042%';
  rows:=public.daily_call_details(caller,day,'busy',patna);
  assert jsonb_array_length(rows)=26;
  cursor_row:=rows->24;
  rows:=public.daily_call_details(caller,day,'busy',patna,(cursor_row->>'time')::timestamptz,(cursor_row->>'id')::uuid);
  assert jsonb_array_length(rows)=2;
  assert rows->0->'student'->'callback'='null'::jsonb;
  assert (rows#>>'{0,student,visit}')::timestamptz='2047-04-20 11:00:00+05:30';
  rows:=public.daily_call_details(caller,day,'callback');
  assert jsonb_array_length(rows)=1 and (rows#>>'{0,student,callback}')::timestamptz='2047-04-14 17:30:00+05:30';
  assert rows#>>'{0,student,remarks}'='After exams';
  perform set_config('request.jwt.claim.sub',caller::text,true);
  begin
    perform public.daily_call_details(caller,day,'not_interested',patna);
    raise exception 'Caller accessed individual daily report records';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
  begin
    perform public.daily_call_details(caller,day,'not_interested',patna);
    raise exception 'Another branch accessed the calls';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform public.transfer_student('a006c733-d33e-4b4d-8820-31ef411e16ab','10000000-0000-4000-8000-000000000002','Local report test');
  rows:=public.daily_call_details(caller,day,'not_interested',patna);
  assert rows#>>'{0,student,branchId}'='10000000-0000-4000-8000-000000000002';
  assert rows#>>'{1,student,remarks}'='Asked about fees';
  perform set_config('request.jwt.claim.sub',head::text,true);
  rows:=public.daily_call_details(caller,day,'not_interested',patna);
  assert jsonb_array_length(rows)=2 and rows->0->'student'='null'::jsonb;
  assert rows::text not like '%Asked about fees%' and rows::text not like '%0000922042%';
end $$;
-- Deactivated managers lose access immediately.
reset role;
update public.staff_profiles set is_active=false where id='20000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  begin
    perform public.daily_call_details('20000000-0000-4000-8000-000000000004','2047-04-13','not_interested');
    raise exception 'Deactivated head accessed the calls';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
