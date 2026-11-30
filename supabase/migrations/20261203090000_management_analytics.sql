-- Management analytics for the Owner and Centre Heads. Definitions: docs/analytics-metrics.md.
-- Every function resolves scope from the signed-in staff member: the Owner may pick any branch or all;
-- a Centre Head is always limited to their own branch, and asking for another branch is refused.

create index if not exists call_logs_created_idx on public.call_logs(created_at);
create index if not exists appointments_created_idx on public.appointments(created_at);
create index if not exists appointments_scheduled_idx on public.appointments(scheduled_at);
create index if not exists students_created_idx on public.students(created_at);
create index if not exists manual_calls_day_idx on private.manual_calls(day) where not undone;

create function private.analytics_scope(selected_branch uuid) returns uuid language plpgsql stable security definer set search_path='' as $$
declare actor public.staff_profiles:=private.current_staff();
begin
 if actor.id is null or actor.role not in ('owner','centre_head') then raise exception 'Access denied' using errcode='42501'; end if;
 if actor.role='centre_head' then
  if selected_branch is not null and selected_branch is distinct from actor.branch_id then raise exception 'Access denied' using errcode='42501'; end if;
  return actor.branch_id;
 end if;
 if selected_branch is not null and not exists(select 1 from public.branches where id=selected_branch) then raise exception 'Invalid branch'; end if;
 return selected_branch;
end $$;

-- One rule per action queue, shared by the count and the list so they always agree. As of now.
create function private.analytics_queue_ids(kind text, scope uuid) returns setof uuid language sql stable security definer set search_path='' as $$
 select s.id from public.students s
 where kind='overdue_callbacks' and (scope is null or s.branch_id=scope)
  and s.calling_status='eligible' and s.pipeline_stage not in ('Dropped','Closed','Admitted')
  and s.next_call_at<=now()
  and exists(select 1 from public.call_logs l where l.student_id=s.id)
  and not exists(select 1 from public.appointments a where a.student_id=s.id and a.status='scheduled' and a.scheduled_at>=now())
 union all
 select f.student_id from private.interested_followups f join public.students s on s.id=f.student_id
 where kind='interested_waiting' and f.resolved_at is null and (scope is null or s.branch_id=scope)
 union all
 select s.id from public.students s
 join lateral(select a.status from public.appointments a where a.student_id=s.id order by a.created_at desc,a.id desc limit 1) latest on true
 where kind='missed_visits' and (scope is null or s.branch_id=scope)
  and latest.status='missed' and s.calling_status<>'do_not_contact' and s.pipeline_stage not in ('Dropped','Closed','Admitted')
$$;

create function public.management_analytics(from_day date, to_day date, selected_branch uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare scope uuid:=private.analytics_scope(selected_branch); span int; prev_from date; result jsonb;
begin
 if from_day is null or to_day is null or from_day>to_day or to_day-from_day>365 then raise exception 'Choose a date range of up to one year'; end if;
 span:=to_day-from_day+1; prev_from:=from_day-span;
 with periods as (
  select 'current'::text as period,from_day as d0,to_day as d1 union all select 'previous',prev_from,from_day-1
 ), bounds as (
  select period,d0,d1,(d0::timestamp at time zone 'Asia/Kolkata') as t0,((d1+1)::timestamp at time zone 'Asia/Kolkata') as t1 from periods
 ), branch_set as (
  select b.id,b.name,b.is_active,case when b.manual_calling then 'manual' when b.secure_calling then 'company' else 'direct' end as mode
  from public.branches b where scope is null or b.id=scope
 ), calls as (
  -- One row per call: a Manual desk entry, or a call log without one. Never both.
  select m.caller_id,m.branch_id,m.day,m.student_id,
   m.status::text in ('appearing','interested','callback','not_interested','admission_taken','next_year') as reached,
   m.status='interested' as interested
  from private.manual_calls m where not m.undone and (scope is null or m.branch_id=scope) and m.day between prev_from and to_day
  union all
  select l.logged_by,l.branch_id,(timezone('Asia/Kolkata',l.created_at))::date,l.student_id,
   l.outcome in ('Agreed to Meet','Call Back Later','Not Interested / Dropped','Do Not Contact','Connected'),
   l.outcome='Agreed to Meet'
  from public.call_logs l
  where (scope is null or l.branch_id=scope)
   and l.created_at>=(prev_from::timestamp at time zone 'Asia/Kolkata') and l.created_at<((to_day+1)::timestamp at time zone 'Asia/Kolkata')
   and not exists(select 1 from private.manual_calls m where m.id=l.id)
 ), call_by_branch as (
  select b.period,c.branch_id,count(*) as attempts,count(distinct c.student_id) as students_called,
   count(distinct c.student_id) filter(where c.reached) as students_reached,count(*) filter(where c.interested) as interested
  from bounds b join calls c on c.day between b.d0 and b.d1 group by b.period,c.branch_id
 ), call_total as (
  select b.period,count(*) as attempts,count(distinct c.student_id) as students_called,
   count(distinct c.student_id) filter(where c.reached) as students_reached,count(*) filter(where c.interested) as interested
  from bounds b join calls c on c.day between b.d0 and b.d1 group by b.period
 ), visits as (
  select b.period,a.branch_id,a.student_id,
   (a.created_at>=b.t0 and a.created_at<b.t1) as booked,
   (a.status in ('attended','completed') and a.scheduled_at>=b.t0 and a.scheduled_at<b.t1) as attended
  from bounds b join public.appointments a on (scope is null or a.branch_id=scope)
   and ((a.created_at>=b.t0 and a.created_at<b.t1) or (a.scheduled_at>=b.t0 and a.scheduled_at<b.t1))
 ), visit_by_branch as (
  select period,branch_id,count(distinct student_id) filter(where booked) as invited_activity,count(distinct student_id) filter(where attended) as attended_activity
  from visits group by period,branch_id
 ), visit_total as (
  select period,count(distinct student_id) filter(where booked) as invited_activity,count(distinct student_id) filter(where attended) as attended_activity
  from visits group by period
 ), cohort as (
  select b.period,s.branch_id,s.id,
   exists(select 1 from public.appointments a where a.student_id=s.id) as invited,
   exists(select 1 from public.appointments a where a.student_id=s.id and a.status in ('attended','completed')) as attended,
   s.registration_number is not null as registered,
   (s.pipeline_stage='Admitted' or exists(select 1 from public.shortlists_and_admissions c where c.student_id=s.id and c.admission_status='Admission Confirmed')) as confirmed
  from bounds b join public.students s on s.created_at>=b.t0 and s.created_at<b.t1 and (scope is null or s.branch_id=scope)
 ), cohort_by_branch as (
  select period,branch_id,count(*) as enquiries,count(*) filter(where invited) as invited,count(*) filter(where attended) as attended,
   count(*) filter(where registered) as registered,count(*) filter(where confirmed) as confirmed
  from cohort group by period,branch_id
 ), cohort_total as (
  select period,count(*) as enquiries,count(*) filter(where invited) as invited,count(*) filter(where attended) as attended,
   count(*) filter(where registered) as registered,count(*) filter(where confirmed) as confirmed
  from cohort group by period
 ), metric_rows as (
  -- Branch rows, plus a total row (branch null) computed over distinct students, not by adding branches.
  select p.period,bs.id as branch_id,
   jsonb_build_object('attempts',coalesce(cb.attempts,0),'students_called',coalesce(cb.students_called,0),'students_reached',coalesce(cb.students_reached,0),
    'interested',coalesce(cb.interested,0),'invited_activity',coalesce(vb.invited_activity,0),'attended_activity',coalesce(vb.attended_activity,0),
    'enquiries',coalesce(kb.enquiries,0),'invited',coalesce(kb.invited,0),'attended',coalesce(kb.attended,0),'registered',coalesce(kb.registered,0),'confirmed',coalesce(kb.confirmed,0)) as m
  from periods p cross join branch_set bs
  left join call_by_branch cb on cb.period=p.period and cb.branch_id=bs.id
  left join visit_by_branch vb on vb.period=p.period and vb.branch_id=bs.id
  left join cohort_by_branch kb on kb.period=p.period and kb.branch_id=bs.id
  union all
  select p.period,null,
   jsonb_build_object('attempts',coalesce(ct.attempts,0),'students_called',coalesce(ct.students_called,0),'students_reached',coalesce(ct.students_reached,0),
    'interested',coalesce(ct.interested,0),'invited_activity',coalesce(vt.invited_activity,0),'attended_activity',coalesce(vt.attended_activity,0),
    'enquiries',coalesce(kt.enquiries,0),'invited',coalesce(kt.invited,0),'attended',coalesce(kt.attended,0),'registered',coalesce(kt.registered,0),'confirmed',coalesce(kt.confirmed,0))
  from periods p left join call_total ct on ct.period=p.period left join visit_total vt on vt.period=p.period left join cohort_total kt on kt.period=p.period
 ), trend as (
  select d::date as day,
   (select count(*) from calls c where c.day=d::date) as attempts,
   (select count(*) from public.students s where (scope is null or s.branch_id=scope)
     and s.created_at>=(d::date::timestamp at time zone 'Asia/Kolkata') and s.created_at<((d::date+1)::timestamp at time zone 'Asia/Kolkata')) as enquiries
  from generate_series(from_day,to_day,interval '1 day') d
 ), callers as (
  select p.id,p.full_name,p.is_active from public.staff_profiles p
  where scope is not null and p.role='tele_counsellor' and p.branch_id=scope
  union
  select p.id,p.full_name,p.is_active from public.staff_profiles p
  where scope is not null and p.id in (select c.caller_id from calls c where c.branch_id=scope and c.day between from_day and to_day)
 ), caller_rows as (
  select cl.id,cl.full_name,cl.is_active,
   (select count(*) from calls c where c.caller_id=cl.id and c.branch_id=scope and c.day between from_day and to_day) as attempts,
   (select count(distinct c.student_id) from calls c where c.caller_id=cl.id and c.branch_id=scope and c.day between from_day and to_day) as students_called,
   (select count(distinct c.student_id) filter(where c.reached) from calls c where c.caller_id=cl.id and c.branch_id=scope and c.day between from_day and to_day) as students_reached,
   (select count(*) filter(where c.interested) from calls c where c.caller_id=cl.id and c.branch_id=scope and c.day between from_day and to_day) as interested,
   (select count(distinct a.student_id) from public.appointments a join bounds b on b.period='current'
     where a.created_by=cl.id and a.branch_id=scope and a.created_at>=b.t0 and a.created_at<b.t1) as visits_booked,
   (select count(*) from private.analytics_queue_ids('overdue_callbacks',scope) q join public.students s on s.id=q where s.assigned_to=cl.id) as callbacks_due
  from callers cl
 )
 select jsonb_build_object(
  'scope',scope,'from',from_day,'to',to_day,'previous_from',prev_from,'previous_to',from_day-1,
  'branches',coalesce((select jsonb_agg(jsonb_build_object('id',bs.id,'name',bs.name,'is_active',bs.is_active,'mode',bs.mode,
     'current',(select m from metric_rows r where r.branch_id=bs.id and r.period='current'),
     'previous',(select m from metric_rows r where r.branch_id=bs.id and r.period='previous')) order by bs.is_active desc,bs.name) from branch_set bs),'[]'::jsonb),
  'total',jsonb_build_object('current',(select m from metric_rows r where r.branch_id is null and r.period='current'),
     'previous',(select m from metric_rows r where r.branch_id is null and r.period='previous')),
  'trend',coalesce((select jsonb_agg(jsonb_build_object('day',t.day,'attempts',t.attempts,'enquiries',t.enquiries) order by t.day) from trend t),'[]'::jsonb),
  'callers',coalesce((select jsonb_agg(to_jsonb(r) order by r.is_active desc,r.attempts desc,r.full_name) from caller_rows r),'[]'::jsonb),
  'actions',jsonb_build_object(
     'overdue_callbacks',(select count(*) from private.analytics_queue_ids('overdue_callbacks',scope)),
     'interested_waiting',(select count(*) from private.analytics_queue_ids('interested_waiting',scope)),
     'missed_visits',(select count(*) from private.analytics_queue_ids('missed_visits',scope)),
     'as_of',now())
 ) into result;
 return result;
end $$;

-- The records behind an action count. Same rule, same scope.
create function public.analytics_queue(kind text, selected_branch uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare scope uuid:=private.analytics_scope(selected_branch);
begin
 if kind not in ('overdue_callbacks','interested_waiting','missed_visits') or kind is null then raise exception 'Unknown list'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object(
   'id',s.id,'full_name',s.full_name,'registration_number',s.registration_number,'student_phone',s.student_phone,
   'branch_id',s.branch_id,'branch',b.name,'caller',p.full_name,'next_call_at',s.next_call_at,'pipeline_stage',s.pipeline_stage,
   'latest_visit',(select jsonb_build_object('scheduled_at',a.scheduled_at,'status',a.status) from public.appointments a where a.student_id=s.id order by a.created_at desc,a.id desc limit 1),
   'interested_at',(select f.created_at from private.interested_followups f where f.student_id=s.id and f.resolved_at is null)
  ) order by coalesce(s.next_call_at,s.created_at),s.full_name)
  from private.analytics_queue_ids(kind,scope) q join public.students s on s.id=q join public.branches b on b.id=s.branch_id
  left join public.staff_profiles p on p.id=s.assigned_to),'[]'::jsonb);
end $$;

revoke all on function private.analytics_scope(uuid),private.analytics_queue_ids(text,uuid) from public,anon,authenticated;
revoke all on function public.management_analytics(date,date,uuid),public.analytics_queue(text,uuid) from public,anon;
grant execute on function public.management_analytics(date,date,uuid),public.analytics_queue(text,uuid) to authenticated;
