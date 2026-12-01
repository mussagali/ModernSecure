create table private.case_update_deadlines (
  case_id uuid primary key references public.cases(id) on delete restrict,
  based_on timestamptz not null,
  next_update_due_at timestamptz not null
);
revoke all on table private.case_update_deadlines from public, anon, authenticated;

create view private.case_update_schedule as
select c.id as case_id, checkpoint.last_public_update_at,
  coalesce(override.next_update_due_at, checkpoint.last_public_update_at + make_interval(days => settings.stale_case_days)) as next_update_due_at,
  override.next_update_due_at is not null as has_override
from public.cases c
cross join private.staff_work_settings settings
left join private.case_lawyer_message_activity activity on activity.case_id=c.id
left join lateral (
  select event.occurred_at
  from public.case_stage_events event
  where event.case_id=c.id and nullif(btrim(event.client_note), '') is not null
  order by event.occurred_at desc limit 1
) stage on true
cross join lateral (select greatest(c.created_at, activity.last_message_at, stage.occurred_at) as last_public_update_at) checkpoint
left join private.case_update_deadlines override on override.case_id=c.id and override.based_on=checkpoint.last_public_update_at
where settings.id;
revoke all on table private.case_update_schedule from public, anon, authenticated;

create function public.staff_case_update_deadline(p_case_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare current_schedule jsonb;
begin
  if auth.uid() is null or not private.staff_mfa_passed() or not private.is_staff_for_case(p_case_id) then
    raise exception 'Not authorized';
  end if;
  select to_jsonb(schedule) into current_schedule from private.case_update_schedule schedule where schedule.case_id=p_case_id;
  return current_schedule;
end;
$$;

create function public.staff_set_case_update_deadline(p_case_id uuid, p_expected_due_at timestamptz, p_due_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare current_schedule private.case_update_schedule%rowtype;
begin
  if not private.staff_mfa_passed() or not private.lock_legal_case_editor(p_case_id) then raise exception 'Not authorized'; end if;
  perform 1 from public.cases where id=p_case_id and status='open' for update;
  if not found then raise exception 'Case is not active'; end if;
  select * into strict current_schedule from private.case_update_schedule where case_id=p_case_id;
  if p_expected_due_at is distinct from current_schedule.next_update_due_at then raise exception 'Update deadline changed'; end if;
  if p_due_at is not null and p_due_at <= clock_timestamp() then raise exception 'Update deadline must be in the future'; end if;
  if p_due_at is null then
    if not current_schedule.has_override then return; end if;
    delete from private.case_update_deadlines where case_id=p_case_id;
  else
    insert into private.case_update_deadlines(case_id,based_on,next_update_due_at)
    values(p_case_id,current_schedule.last_public_update_at,p_due_at)
    on conflict (case_id) do update set based_on=excluded.based_on,next_update_due_at=excluded.next_update_due_at;
  end if;
  insert into public.audit_events(actor_user_id, case_id, entity_type, entity_id, action, before_data, after_data)
  values (auth.uid(),p_case_id,'case',p_case_id,'public_update_deadline_changed',
    jsonb_build_object('next_update_due_at',current_schedule.next_update_due_at),
    jsonb_build_object('next_update_due_at',(select next_update_due_at from private.case_update_schedule where case_id=p_case_id)));
end;
$$;

drop function public.staff_stale_case_page(integer);
create function public.staff_stale_case_page(p_page integer default 1)
returns table(case_id uuid, case_number text, title text, client_name text,
  last_update_at timestamptz, days_without_update integer, is_suspended boolean, total_count bigint, next_update_due_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare viewer_id uuid := auth.uid(); viewer_role public.staff_role := private.staff_role_for_current_user();
begin
  if viewer_id is null or viewer_role is null or not private.staff_mfa_passed() then raise exception 'Not authorized'; end if;
  if p_page is null or p_page not between 1 and 10000 then raise exception 'Invalid page'; end if;
  if not exists (select 1 from private.staff_work_settings where id) then raise exception 'Staff work settings are missing'; end if;
  return query
    select c.id,c.case_number,c.title,cl.full_name,schedule.last_public_update_at,
      floor(extract(epoch from now()-schedule.last_public_update_at)/86400)::integer,
      c.is_suspended,count(*) over (),schedule.next_update_due_at
    from private.case_update_schedule schedule
    join public.cases c on c.id=schedule.case_id join public.clients cl on cl.id=c.client_id
    where c.status='open' and schedule.next_update_due_at<=now()
      and (viewer_role='admin' or exists (
        select 1 from public.case_assignments ca where ca.case_id=c.id and ca.staff_user_id=viewer_id and ca.revoked_at is null))
    order by schedule.next_update_due_at,c.id
    limit 25 offset (p_page-1)*25;
end;
$$;

revoke all on function public.staff_case_update_deadline(uuid), public.staff_set_case_update_deadline(uuid,timestamptz,timestamptz),
  public.staff_stale_case_page(integer) from public, anon;
grant execute on function public.staff_case_update_deadline(uuid), public.staff_set_case_update_deadline(uuid,timestamptz,timestamptz),
  public.staff_stale_case_page(integer) to authenticated;
notify pgrst, 'reload schema';
