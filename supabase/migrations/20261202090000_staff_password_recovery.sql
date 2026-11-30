-- Staff password recovery: rate limits and eligibility, decided on the server only.
-- The public page always shows the same confirmation; this function decides whether an email is actually sent.
create table private.recovery_requests (
 key text not null,
 created_at timestamptz not null default clock_timestamp()
);
create index recovery_requests_key_time on private.recovery_requests(key,created_at desc);
alter table private.recovery_requests enable row level security;

-- Returns true only when the address belongs to an active staff member who can sign in today,
-- and neither the address nor the network has asked too often. Keys are hashes; no email is stored.
create or replace function public.allow_recovery_request(email text, email_key text, ip_key text) returns boolean
language plpgsql security definer set search_path='' as $$
declare email_recent int; ip_recent int; eligible boolean;
begin
 if email_key is null or ip_key is null or length(email_key)<>64 or length(ip_key)<>64 then return false; end if;
 -- Parallel requests for the same address or network are counted one at a time.
 perform pg_advisory_xact_lock(hashtextextended(least(email_key,ip_key),0));
 perform pg_advisory_xact_lock(hashtextextended(greatest(email_key,ip_key),0));
 delete from private.recovery_requests where created_at<now()-interval '1 day';
 select count(*) into email_recent from private.recovery_requests where key=email_key and created_at>now()-interval '15 minutes';
 select count(*) into ip_recent from private.recovery_requests where key=ip_key and created_at>now()-interval '15 minutes';
 insert into private.recovery_requests(key) values(email_key),(ip_key);
 if email_recent>=3 or ip_recent>=10 then return false; end if;
 select exists(
  select 1 from public.staff_profiles p left join public.branches b on b.id=p.branch_id
  where lower(p.email)=lower(trim(allow_recovery_request.email)) and p.is_active
    and p.role in ('owner','centre_head','tele_counsellor')
    and (p.role='owner' or b.is_active)
 ) into eligible;
 return eligible;
end $$;
revoke all on function public.allow_recovery_request(text,text,text) from public,anon,authenticated;
grant execute on function public.allow_recovery_request(text,text,text) to service_role;
