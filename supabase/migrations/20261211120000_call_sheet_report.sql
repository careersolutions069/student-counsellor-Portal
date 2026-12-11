-- Sheet report: every student of one uploaded sheet (file + campaign) in one branch, with who called them,
-- the final outcome and every call. Same role, branch and transfer rules as the Daily Reports export.
create index manual_calls_round on private.manual_calls(branch_id,file_name,campaign) where not undone;
create index student_rounds_sheet on private.student_rounds(file_name,campaign);

-- Scope helper: a Centre Head is held to their branch; the Owner may pick one branch or all.
create function private.sheet_scope(selected_branch uuid) returns uuid language plpgsql stable security definer set search_path='' as $$
declare actor public.staff_profiles := private.current_staff();
begin
  if actor.id is null or actor.role not in ('owner','centre_head') then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if actor.role='centre_head' then
    if selected_branch is not null and selected_branch<>actor.branch_id then
      raise exception 'Access denied' using errcode='42501';
    end if;
    return actor.branch_id;
  end if;
  return selected_branch;
end $$;
revoke all on function private.sheet_scope(uuid) from public,anon,authenticated;

-- Uploaded sheets with progress, newest first.
create function public.call_sheets(selected_branch uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare scope uuid := private.sheet_scope(selected_branch);
begin
  return (
    -- Same membership as call_sheet_export: students now in the branch, plus those it called before a transfer.
    with roster as (
      select s.branch_id, r.file_name, r.campaign, r.student_id, r.queued_at
      from private.student_rounds r join public.students s on s.id=r.student_id
      where scope is null or s.branch_id=scope
      union
      select m.branch_id, m.file_name, m.campaign, m.student_id, r.queued_at
      from private.manual_calls m join private.student_rounds r
        on r.student_id=m.student_id and r.file_name=m.file_name and r.campaign=m.campaign
      where not m.undone and (scope is null or m.branch_id=scope)
    ), sheets as (
      select branch_id, file_name, campaign, count(distinct student_id) as students, min(queued_at) as uploaded
      from roster group by branch_id, file_name, campaign
    ), called as (
      select m.branch_id, m.file_name, m.campaign, count(distinct m.student_id) as called, count(*) as calls
      from private.manual_calls m
      where not m.undone and (scope is null or m.branch_id=scope)
      group by m.branch_id, m.file_name, m.campaign
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'branchId',sh.branch_id, 'branch',b.name, 'file',sh.file_name, 'campaign',sh.campaign,
      'uploaded',sh.uploaded, 'students',sh.students, 'called',coalesce(c.called,0), 'calls',coalesce(c.calls,0)
    ) order by sh.uploaded desc, b.name, sh.file_name, sh.campaign),'[]'::jsonb)
    from (select * from sheets order by uploaded desc limit 100) sh
    join public.branches b on b.id=sh.branch_id
    left join called c on c.branch_id=sh.branch_id and c.file_name=sh.file_name and c.campaign=sh.campaign
  );
end $$;
revoke all on function public.call_sheets(uuid) from public,anon,authenticated;
grant execute on function public.call_sheets(uuid) to authenticated;

-- One sheet's students and calls. Audited, because the result carries names, phones and remarks.
create function public.call_sheet_export(target_branch uuid, sheet_file text, sheet_campaign text default '')
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  actor public.staff_profiles := private.current_staff();
  scope uuid;
  result jsonb;
begin
  if target_branch is null then raise exception 'Access denied' using errcode='42501'; end if;
  scope := private.sheet_scope(target_branch);

  with calls as (
    select m.* from private.manual_calls m
    where m.branch_id=scope and m.file_name=sheet_file and m.campaign=coalesce(sheet_campaign,'') and not m.undone
    order by m.created_at, m.id limit 50001
  ), members as (
    -- Students now in this branch, plus anyone this branch called on the sheet before a transfer.
    select r.student_id from private.student_rounds r join public.students s on s.id=r.student_id
    where r.file_name=sheet_file and r.campaign=coalesce(sheet_campaign,'') and s.branch_id=scope
    union select student_id from calls where student_id is not null
  ), visible as (
    select s.* from members x join public.students s on s.id=x.student_id
    where actor.role='owner' or s.branch_id=actor.branch_id
  ), per_student as (
    select c.student_id, count(*) as attempts,
      (array_agg(c.id order by c.created_at desc, c.id desc))[1] as last_id
    from calls c where c.student_id is not null group by c.student_id
  )
  select jsonb_build_object(
    'students',coalesce((select jsonb_agg(jsonb_build_object(
      'id',v.id, 'name',v.full_name, 'phone',v.student_phone, 'parentPhone',v.parent_phone,
      'course',v.target_course, 'stream',v.academic_stream, 'city',v.city, 'state',v.state,
      'source',v.lead_source, 'received',v.lead_received_on, 'stage',v.pipeline_stage,
      'assigned',(select p.full_name from public.staff_profiles p where p.id=v.assigned_to),
      'attempts',coalesce(ps.attempts,0),
      'last',case when lc.id is not null then jsonb_build_object(
        'status',lc.status, 'day',lc.day, 'time',lc.created_at,
        'caller',(select p.full_name from public.staff_profiles p where p.id=lc.caller_id),
        'remarks',l.remarks, 'callback',case when lc.status='callback' then l.next_callback_at end) end,
      'visit',(select a.scheduled_at from public.appointments a
        where a.student_id=v.id and a.branch_id=v.branch_id and a.status='scheduled' and a.scheduled_at>=now()
        order by a.scheduled_at limit 1)
    ) order by v.full_name, v.id) from visible v
      left join per_student ps on ps.student_id=v.id
      left join calls lc on lc.id=ps.last_id
      left join public.call_logs l on l.id=lc.id and l.student_id=v.id and l.branch_id=v.branch_id and l.logged_by=lc.caller_id
    ),'[]'::jsonb),
    -- Students this manager can no longer see still count, without personal details.
    'hidden',coalesce((select jsonb_agg(jsonb_build_object(
      'attempts',ps.attempts, 'status',lc.status, 'day',lc.day, 'time',lc.created_at,
      'caller',(select p.full_name from public.staff_profiles p where p.id=lc.caller_id)
    ) order by lc.created_at) from per_student ps join calls lc on lc.id=ps.last_id
      where not exists(select 1 from visible v where v.id=ps.student_id)),'[]'::jsonb),
    'calls',coalesce((select jsonb_agg(jsonb_build_object(
      -- ref: an opaque per-student key, so per-caller student counts stay right for hidden students.
      'time',c.created_at, 'day',c.day, 'status',c.status, 'ref',md5(coalesce(c.student_id,c.id)::text),
      'caller',(select p.full_name from public.staff_profiles p where p.id=c.caller_id),
      'student',case when v.id is not null then jsonb_build_object('id',v.id,'name',v.full_name,'phone',v.student_phone,
        'remarks',l.remarks,'callback',case when c.status='callback' then l.next_callback_at end) end
    ) order by c.created_at, c.id) from calls c
      left join visible v on v.id=c.student_id
      left join public.call_logs l on l.id=c.id and l.student_id=v.id and l.branch_id=v.branch_id and l.logged_by=c.caller_id
    ),'[]'::jsonb),
    'branch',(select name from public.branches where id=scope)
  ) into result;

  insert into public.audit_logs(actor_id,actor_role,branch_id,action,entity_type,entity_id,details)
  values(actor.id,actor.role,scope,'export_call_sheet','call_sheet',actor.id,
    jsonb_build_object('file',sheet_file,'campaign',coalesce(sheet_campaign,''),
      'students',jsonb_array_length(result->'students'),'calls',jsonb_array_length(result->'calls')));
  return result;
end $$;
revoke all on function public.call_sheet_export(uuid,text,text) from public,anon,authenticated;
grant execute on function public.call_sheet_export(uuid,text,text) to authenticated;
