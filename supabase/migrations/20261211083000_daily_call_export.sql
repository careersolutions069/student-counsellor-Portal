-- Excel export of one India date's calls, with the same scope and privacy rules as daily_call_details.
-- Each export is audited because the file carries student names, phones and remarks.
create function public.daily_call_export(
  report_day date, selected_branch uuid default null, target uuid default null
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  actor public.staff_profiles := private.current_staff();
  scope uuid := selected_branch;
  result jsonb;
begin
  if actor.id is null or actor.role not in ('owner','centre_head') then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if actor.role='centre_head' and scope is not null and scope<>actor.branch_id then
    raise exception 'Access denied' using errcode='42501';
  end if;
  -- One caller: use their current branch, like daily_call_report. All callers: a head is held to their branch.
  if target is not null and scope is null then
    select branch_id into scope from public.staff_profiles where id=target and role='tele_counsellor';
    if scope is null then raise exception 'Access denied' using errcode='42501'; end if;
  elsif actor.role='centre_head' then
    scope := actor.branch_id;
  end if;
  if scope is not null and not public.can_manage_branch(scope) then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if scope is null and actor.role<>'owner' then
    raise exception 'Access denied' using errcode='42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'time',m.created_at, 'status',m.status, 'caller',c.full_name, 'branch',b.name,
    'student',case when s.id is not null then jsonb_build_object(
      'id',s.id, 'name',s.full_name, 'phone',s.student_phone, 'source',s.lead_source,
      'file',m.file_name, 'campaign',m.campaign, 'remarks',l.remarks,
      'callback',case when m.status='callback' then l.next_callback_at end,
      'visit',(select a.scheduled_at from public.appointments a
        where a.student_id=s.id and a.branch_id=s.branch_id and a.status='scheduled' and a.scheduled_at>=now()
        order by a.scheduled_at limit 1)
    ) end
  ) order by b.name,c.full_name,m.caller_id,m.created_at,m.id),'[]'::jsonb)
  into result
  from (
    select * from private.manual_calls
    where day=report_day and not undone and (scope is null or branch_id=scope) and (target is null or caller_id=target)
    order by created_at,id limit 20001
  ) m
  join public.staff_profiles c on c.id=m.caller_id
  join public.branches b on b.id=m.branch_id
  -- Keep a row for each historical call, without details, when this manager lost access to the student.
  left join public.students s on s.id=m.student_id and (actor.role='owner' or s.branch_id=actor.branch_id)
  left join public.call_logs l on l.id=m.id and l.student_id=s.id and l.branch_id=s.branch_id and l.logged_by=m.caller_id;

  insert into public.audit_logs(actor_id,actor_role,branch_id,action,entity_type,entity_id,details)
  values(actor.id,actor.role,scope,'export_daily_calls','daily_call_report',coalesce(target,actor.id),
    jsonb_build_object('day',report_day,'caller',target,'rows',jsonb_array_length(result)));
  return result;
end $$;
revoke all on function public.daily_call_export(date,uuid,uuid) from public,anon,authenticated;
grant execute on function public.daily_call_export(date,uuid,uuid) to authenticated;
