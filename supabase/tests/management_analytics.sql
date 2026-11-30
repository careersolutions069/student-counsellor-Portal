-- Worked example for docs/analytics-metrics.md. Two synthetic branches, period 1–7 March 2045 (IST),
-- previous period 22–28 February 2045. Everything rolls back.
begin;
create function pg_temp.check_ok(value boolean,message text) returns void language plpgsql as $$begin if value is distinct from true then raise exception 'FAILED: %',message;end if;end$$;
create function pg_temp.expect_denied(statement text) returns void language plpgsql as $$
begin begin execute statement; exception when insufficient_privilege then return; end; raise exception 'FAILED: % was allowed',statement; end$$;
grant execute on function pg_temp.check_ok(boolean,text),pg_temp.expect_denied(text) to authenticated;
create temp table r(k text primary key,v jsonb);
grant select,insert on r to authenticated;

-- Branch A uses the Manual desk; branch B uses direct calling.
insert into public.branches(id,name,code,city,address,secure_calling,manual_calling) values
 ('a0000000-0000-4000-8000-0000000000a1','QA Alpha','QAA','Patna','Alpha road',true,true),
 ('a0000000-0000-4000-8000-0000000000b1','QA Beta','QAB','Gaya','Beta road',false,false);
insert into auth.users(id,email) values
 ('a1000000-0000-4000-8000-000000000001','qa.alpha.head@career.test'),('a1000000-0000-4000-8000-000000000002','qa.beta.head@career.test'),
 ('a1000000-0000-4000-8000-000000000003','qa.alpha.caller@career.test'),('a1000000-0000-4000-8000-000000000004','qa.alpha.idle@career.test'),
 ('a1000000-0000-4000-8000-000000000005','qa.beta.caller@career.test');
insert into public.staff_profiles(id,full_name,email,role,branch_id) values
 ('a1000000-0000-4000-8000-000000000001','Alpha Head','qa.alpha.head@career.test','centre_head','a0000000-0000-4000-8000-0000000000a1'),
 ('a1000000-0000-4000-8000-000000000002','Beta Head','qa.beta.head@career.test','centre_head','a0000000-0000-4000-8000-0000000000b1'),
 ('a1000000-0000-4000-8000-000000000003','Alpha Caller','qa.alpha.caller@career.test','tele_counsellor','a0000000-0000-4000-8000-0000000000a1'),
 ('a1000000-0000-4000-8000-000000000004','Alpha Idle Caller','qa.alpha.idle@career.test','tele_counsellor','a0000000-0000-4000-8000-0000000000a1'),
 ('a1000000-0000-4000-8000-000000000005','Beta Caller','qa.beta.caller@career.test','tele_counsellor','a0000000-0000-4000-8000-0000000000b1');
-- Students. S1–S3 and S5 enquire in Alpha during the period, S4 in Beta, S6 in Alpha in the previous period.
insert into public.students(id,branch_id,assigned_to,full_name,student_phone,pipeline_stage,created_at) values
 ('a2000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-0000000000a1','a1000000-0000-4000-8000-000000000003','QA S1','9870000001','New Enquiry','2045-03-01 10:00+05:30'),
 ('a2000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-0000000000a1','a1000000-0000-4000-8000-000000000003','QA S2','9870000002','New Enquiry','2045-03-01 11:00+05:30'),
 ('a2000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-0000000000a1','a1000000-0000-4000-8000-000000000003','QA S3','9870000003','New Enquiry','2045-03-07 23:59+05:30'),
 ('a2000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-0000000000b1','a1000000-0000-4000-8000-000000000005','QA S4','9870000004','New Enquiry','2045-03-02 09:00+05:30'),
 ('a2000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-0000000000a1',null,'QA S5','9870000005','New Enquiry','2045-03-03 09:00+05:30'),
 ('a2000000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-0000000000a1','a1000000-0000-4000-8000-000000000003','QA S6','9870000006','New Enquiry','2045-02-26 09:00+05:30'),
 ('a2000000-0000-4000-8000-000000000007','a0000000-0000-4000-8000-0000000000a1',null,'QA S7 after midnight','9870000007','New Enquiry','2045-03-08 00:00+05:30');

-- Manual desk calls in Alpha. Each live entry also has its call log with the same id, as the desk writes them.
insert into private.manual_calls(id,student_id,caller_id,branch_id,day,status,file_name,campaign,previous_state,saved_state,undone,created_at) values
 ('a3000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-0000000000a1','2045-03-02','busy','R1.xlsx','Round 1','{}','{}',false,'2045-03-02 10:00+05:30'),
 ('a3000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-0000000000a1','2045-03-02','interested','R1.xlsx','Round 1','{}','{}',false,'2045-03-02 15:00+05:30'),
 ('a3000000-0000-4000-8000-000000000003','a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-0000000000a1','2045-03-02','no_answer','R1.xlsx','Round 1','{}','{}',false,'2045-03-02 16:00+05:30'),
 ('a3000000-0000-4000-8000-000000000004','a2000000-0000-4000-8000-000000000003','a1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-0000000000a1','2045-03-02','callback','R1.xlsx','Round 1','{}','{}',false,'2045-03-02 17:00+05:30'),
 ('a3000000-0000-4000-8000-000000000005','a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-0000000000a1','2045-03-02','interested','R1.xlsx','Round 1','{}','{}',true,'2045-03-02 18:00+05:30'),
 ('a3000000-0000-4000-8000-000000000006','a2000000-0000-4000-8000-000000000003','a1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-0000000000a1','2045-03-07','busy','R1.xlsx','Round 1','{}','{}',false,'2045-03-07 23:59+05:30'),
 ('a3000000-0000-4000-8000-000000000007','a2000000-0000-4000-8000-000000000003','a1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-0000000000a1','2045-03-08','busy','R1.xlsx','Round 1','{}','{}',false,'2045-03-08 00:00+05:30'),
 ('a3000000-0000-4000-8000-000000000008','a2000000-0000-4000-8000-000000000006','a1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-0000000000a1','2045-02-26','interested','R0.xlsx','Round 0','{}','{}',false,'2045-02-26 12:00+05:30');
insert into public.call_logs(id,student_id,branch_id,logged_by,outcome,created_at)
select m.id,m.student_id,m.branch_id,m.caller_id,initcap(replace(m.status::text,'_',' ')),m.created_at from private.manual_calls m
where m.branch_id='a0000000-0000-4000-8000-0000000000a1' and not m.undone;
-- Direct calls in Beta: S4 called three times in the period, once in the previous period, once just after midnight.
insert into public.call_logs(id,student_id,branch_id,logged_by,outcome,created_at) values
 (gen_random_uuid(),'a2000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-0000000000b1','a1000000-0000-4000-8000-000000000005','Call Back Later','2045-03-03 10:00+05:30'),
 (gen_random_uuid(),'a2000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-0000000000b1','a1000000-0000-4000-8000-000000000005','No Answer','2045-03-04 10:00+05:30'),
 (gen_random_uuid(),'a2000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-0000000000b1','a1000000-0000-4000-8000-000000000005','No Answer','2045-03-07 23:59:59+05:30'),
 (gen_random_uuid(),'a2000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-0000000000b1','a1000000-0000-4000-8000-000000000005','No Answer','2045-03-08 00:00+05:30'),
 (gen_random_uuid(),'a2000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-0000000000b1','a1000000-0000-4000-8000-000000000005','No Answer','2045-02-25 10:00+05:30');

-- Visits. S1: booked 2 Mar, attended 5 Mar. S2: booked 4 Mar, missed 6 Mar. S5: booked 3 Mar in Alpha, then transferred to Beta.
insert into public.appointments(id,student_id,branch_id,scheduled_at,status,created_by,created_at) values
 ('a4000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-0000000000a1','2045-03-05 11:00+05:30','attended','a1000000-0000-4000-8000-000000000003','2045-03-02 15:01+05:30'),
 ('a4000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-0000000000a1','2045-03-06 11:00+05:30','missed','a1000000-0000-4000-8000-000000000003','2045-03-04 10:00+05:30'),
 ('a4000000-0000-4000-8000-000000000003','a2000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-0000000000a1','2045-03-09 11:00+05:30','scheduled','a1000000-0000-4000-8000-000000000001','2045-03-03 12:00+05:30');
update public.students set registration_number='CS-QAA-2045-0001',pipeline_stage='Admitted' where id='a2000000-0000-4000-8000-000000000001';
-- Current work queues (as of now): S3 has an overdue callback, S6 is interested and waiting, S2 missed a visit.
update public.students set next_call_at=now()-interval '1 hour',pipeline_stage='Contacted' where id='a2000000-0000-4000-8000-000000000003';
insert into private.interested_followups(entry_id,student_id,branch_id,caller_id) values('a3000000-0000-4000-8000-000000000008','a2000000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-0000000000a1','a1000000-0000-4000-8000-000000000003');

set local role authenticated;
-- Transfer S5 from Alpha to Beta (Owner).
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true) is not null;
select public.transfer_student('a2000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-0000000000b1','QA move');
-- A repeat import of S1 by Alpha's head must not add an enquiry.
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true) is not null;
select public.import_calling_leads('a0000000-0000-4000-8000-0000000000a1','R1.xlsx','[{"row_number":2,"full_name":"QA S1","student_phone":"9870000001"}]','unassigned','{}','NEET',null,'direct_enquiry','Round 1',true);

-- Owner, both branches.
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true) is not null;
insert into r select 'owner',public.management_analytics('2045-03-01','2045-03-07');
insert into r select 'alpha',(select b from jsonb_array_elements((select v from r where k='owner')->'branches') b where b->>'id'='a0000000-0000-4000-8000-0000000000a1');
insert into r select 'beta',(select b from jsonb_array_elements((select v from r where k='owner')->'branches') b where b->>'id'='a0000000-0000-4000-8000-0000000000b1');
-- Alpha: 5 calls (S1 twice, S2, S3 twice incl. 23:59 on the last day); undone entry and 8 March excluded.
select pg_temp.check_ok((select v->'current' @> '{"attempts":5,"students_called":3,"students_reached":2,"interested":1}' from r where k='alpha'),'Alpha calls');
-- Beta: 3 calls to one student (repeat calls), midnight boundary respected.
select pg_temp.check_ok((select v->'current' @> '{"attempts":3,"students_called":1,"students_reached":1,"interested":0}' from r where k='beta'),'Beta calls');
select pg_temp.check_ok((select v->'previous' @> '{"attempts":1}' from r where k='beta') and (select v->'previous' @> '{"attempts":1,"interested":1,"enquiries":1}' from r where k='alpha'),'Previous period');
-- Enquiries: Alpha S1,S2,S3 (S5 moved away, S7 is after midnight); Beta S4 and transferred S5.
select pg_temp.check_ok((select v->'current' @> '{"enquiries":3,"invited":2,"attended":1,"registered":1,"confirmed":1}' from r where k='alpha'),'Alpha enquiry group');
select pg_temp.check_ok((select v->'current' @> '{"enquiries":2,"invited":1,"attended":0}' from r where k='beta'),'Beta enquiry group incl. transferred student');
select pg_temp.check_ok((select v->'current' @> '{"invited_activity":2,"attended_activity":1}' from r where k='alpha') and (select v->'current' @> '{"invited_activity":1}' from r where k='beta'),'Visit activity follows the appointment branch');
select pg_temp.check_ok((select (v->'total'->'current'->>'attempts')::int>=8 and v->>'mode' is null from r where k='owner'),'Owner total includes both branches');
select pg_temp.check_ok((select v->>'mode'='manual' from r where k='alpha') and (select v->>'mode'='direct' from r where k='beta'),'Calling mode shown per branch');
-- Matches the Conversion & Revenue report for the same branch and dates.
insert into r select 'conversion',public.owner_conversion_report('a0000000-0000-4000-8000-0000000000a1','2045-03-01 00:00+05:30','2045-03-08 00:00+05:30');
select pg_temp.check_ok((select (c.v->'total'->>'enquiries')::int=3 and (c.v->'total'->>'invited')::int=2 and (c.v->'total'->>'attended')::int=1 and (c.v->'total'->>'registered')::int=1 from r c where c.k='conversion'),'Reconciles with Conversion report');

-- Alpha's Centre Head: own branch only, caller table, action queues.
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true) is not null;
insert into r select 'head',public.management_analytics('2045-03-01','2045-03-07');
select pg_temp.check_ok((select jsonb_array_length(v->'branches')=1 and v->'branches'->0->>'id'='a0000000-0000-4000-8000-0000000000a1' and v->'total'->'current'->>'attempts'='5' from r where k='head'),'Head sees only own branch');
select pg_temp.expect_denied($$select public.management_analytics('2045-03-01','2045-03-07','a0000000-0000-4000-8000-0000000000b1')$$);
select pg_temp.expect_denied($$select public.analytics_queue('missed_visits','a0000000-0000-4000-8000-0000000000b1')$$);
select pg_temp.check_ok((select v->'callers' @> '[{"full_name":"Alpha Caller","attempts":5,"students_called":3,"students_reached":2,"interested":1,"visits_booked":2,"callbacks_due":1},{"full_name":"Alpha Idle Caller","attempts":0,"students_called":0}]' from r where k='head'),'Caller rows incl. zero activity');
select pg_temp.check_ok((select v->'actions' @> '{"overdue_callbacks":1,"interested_waiting":1,"missed_visits":1}' from r where k='head'),'Action counts as of now');
select pg_temp.check_ok((select jsonb_array_length(public.analytics_queue('overdue_callbacks'))=1 and public.analytics_queue('overdue_callbacks')->0->>'full_name'='QA S3'),'Overdue list holds the counted student');
select pg_temp.check_ok((select public.analytics_queue('interested_waiting')->0->>'full_name'='QA S6' and public.analytics_queue('missed_visits')->0->>'full_name'='QA S2'),'Other lists hold the counted students');
-- One caller, one Manual-desk branch, one day: same total as the Daily Report.
select pg_temp.check_ok((select (public.management_analytics('2045-03-02','2045-03-02')->'callers'->0->>'attempts')::int
 =(select coalesce(sum((g->>'count')::int),0) from jsonb_array_elements(public.daily_call_report('a1000000-0000-4000-8000-000000000003','2045-03-02')->'groups') g)),'Reconciles with Daily Report');

-- Tele-counsellors cannot open management analytics.
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true) is not null;
select pg_temp.expect_denied($$select public.management_analytics('2045-03-01','2045-03-07')$$);
select pg_temp.expect_denied($$select public.analytics_queue('overdue_callbacks')$$);

-- An inactive branch keeps its history in the Owner's comparison.
reset role;
update public.branches set is_active=false where id='a0000000-0000-4000-8000-0000000000b1';
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true) is not null;
select pg_temp.check_ok((select b->>'is_active'='false' and b->'current'->>'attempts'='3' from jsonb_array_elements(public.management_analytics('2045-03-01','2045-03-07')->'branches') b where b->>'id'='a0000000-0000-4000-8000-0000000000b1'),'Inactive branch history kept and flagged');
rollback;
