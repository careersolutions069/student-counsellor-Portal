-- Match the aggregate report's original branch and IST day, even after a transfer.
create function public.daily_call_details(
  target uuid, report_day date, outcome text, selected_branch uuid default null,
  before_time timestamptz default null, before_id uuid default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  actor public.staff_profiles := private.current_staff();
  scope uuid := selected_branch;
begin
  if actor.id is null or actor.role not in ('owner','centre_head') then
    raise exception 'Access denied' using errcode='42501';
  end if;
  -- Single-caller links use the caller's current branch, like daily_call_report.
  if scope is null then
    select branch_id into scope from public.staff_profiles where id=target and role='tele_counsellor';
  end if;
  if scope is null or not public.can_manage_branch(scope) then
    raise exception 'Access denied' using errcode='42501';
  end if;

  return (
    with page as (
      select m.id, m.created_at, m.student_id, m.file_name, m.campaign
      from private.manual_calls m
      where m.caller_id=target and m.branch_id=scope and m.day=report_day
        and m.status=outcome::private.manual_status and not m.undone
        and (before_time is null or (m.created_at,m.id)<(before_time,before_id))
      order by m.created_at desc,m.id desc limit 26
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',p.id, 'time',p.created_at,
      'student',case when s.id is not null then jsonb_build_object(
        'id',s.id, 'branchId',s.branch_id, 'name',s.full_name, 'phone',s.student_phone,
        'source',s.lead_source, 'file',p.file_name, 'campaign',p.campaign,
        -- Busy/no-answer rows store an automatic retry time; only Call back is a requested callback.
        'remarks',l.remarks, 'callback',case when daily_call_details.outcome='callback' then l.next_callback_at end,
        'visit',(select a.scheduled_at from public.appointments a
          where a.student_id=s.id and a.branch_id=s.branch_id and a.status='scheduled' and a.scheduled_at>=now()
          order by a.scheduled_at limit 1)
      ) end
    ) order by p.created_at desc,p.id desc),'[]'::jsonb)
    from page p
    -- Keep a placeholder for the historical attempt if this manager lost access.
    left join public.students s on s.id=p.student_id and (actor.role='owner' or s.branch_id=actor.branch_id)
    left join public.call_logs l on l.id=p.id and l.student_id=s.id and l.branch_id=s.branch_id and l.logged_by=target
  );
end $$;
revoke all on function public.daily_call_details(uuid,date,text,uuid,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.daily_call_details(uuid,date,text,uuid,timestamptz,uuid) to authenticated;
