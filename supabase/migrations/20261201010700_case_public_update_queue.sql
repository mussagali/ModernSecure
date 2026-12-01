-- Keep the latest lawyer message even after the author changes role or leaves.
-- Staff direct messages, notes and automatic notifications use other tables.
create table private.case_lawyer_message_activity (
  case_id uuid primary key references public.cases(id) on delete restrict,
  last_message_at timestamptz not null
);
revoke all on table private.case_lawyer_message_activity from public, anon, authenticated;

create function private.record_case_lawyer_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.staff_members staff
    where staff.user_id = new.sender_user_id and staff.role = 'lawyer' and staff.active
  ) then
    insert into private.case_lawyer_message_activity as activity (case_id, last_message_at)
      values (new.case_id, new.created_at)
      on conflict (case_id) do update set last_message_at = excluded.last_message_at
      where activity.last_message_at < excluded.last_message_at;
  end if;
  return new;
end;
$$;
revoke all on function private.record_case_lawyer_message() from public, anon, authenticated;
create trigger modernsecure_case_lawyer_message_activity after insert on public.messages
for each row execute function private.record_case_lawyer_message();

insert into private.case_lawyer_message_activity as activity (case_id, last_message_at)
select message.case_id, max(message.created_at)
from public.messages message
join public.staff_members staff on staff.user_id = message.sender_user_id and staff.role = 'lawyer'
group by message.case_id
on conflict (case_id) do update set last_message_at = excluded.last_message_at
where activity.last_message_at < excluded.last_message_at;

create or replace function public.staff_stale_case_page(p_page integer default 1)
returns table(
  case_id uuid, case_number text, title text, client_name text,
  last_update_at timestamptz, days_without_update integer,
  is_suspended boolean, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare viewer_id uuid := auth.uid(); viewer_role public.staff_role := private.staff_role_for_current_user();
  threshold_days integer;
begin
  if viewer_id is null or viewer_role is null or not private.staff_mfa_passed() then
    raise exception 'Not authorized';
  end if;
  if p_page is null or p_page not between 1 and 10000 then raise exception 'Invalid page'; end if;
  select s.stale_case_days into threshold_days from private.staff_work_settings s where s.id = true;
  if threshold_days is null then raise exception 'Staff work settings are missing'; end if;

  return query
    with visible as (
      select c.id, c.case_number, c.title, cl.full_name, c.is_suspended,
        greatest(c.created_at, activity.last_message_at, stage.published_at) as last_public_update_at
      from public.cases c
      join public.clients cl on cl.id = c.client_id
      left join private.case_lawyer_message_activity activity on activity.case_id = c.id
      left join lateral (
        select event.occurred_at as published_at
        from public.case_stage_events event
        where event.case_id = c.id and nullif(btrim(event.client_note), '') is not null
        order by event.occurred_at desc
        limit 1
      ) stage on true
      where c.status = 'open'
        and (viewer_role = 'admin' or exists (
          select 1 from public.case_assignments ca
          where ca.case_id = c.id and ca.staff_user_id = viewer_id and ca.revoked_at is null
        ))
    )
    select v.id, v.case_number, v.title, v.full_name, v.last_public_update_at,
      floor(extract(epoch from now() - v.last_public_update_at) / 86400)::integer,
      v.is_suspended, count(*) over ()
    from visible v
    where v.last_public_update_at + make_interval(days => threshold_days) <= now()
    order by v.last_public_update_at asc, v.id
    limit 25 offset (p_page - 1) * 25;
end;
$$;
