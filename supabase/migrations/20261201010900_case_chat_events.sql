alter table public.messages
  add column event_kind text,
  add column event_source_id uuid,
  add column event_target_id uuid,
  add constraint case_message_event_shape check (
    (event_kind is null and event_source_id is null and event_target_id is null)
    or (event_kind is not null and event_kind in (
      'stage_published', 'document_requested', 'document_accepted', 'document_returned', 'payment_confirmed'
    ) and event_source_id is not null and event_target_id is not null)
  );

create unique index case_message_event_unique
  on public.messages(case_id, event_kind, event_source_id) where event_kind is not null;
create index case_message_cursor_idx on public.messages(case_id, created_at, id);

-- Sequence time under a case-scoped transaction lock so a later commit
-- cannot fall behind a cursor obtained between concurrent writes.
create function private.next_case_message_time(p_case_id uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare latest timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_case_id::text,1));
  select created_at into latest from public.messages where case_id=p_case_id
  order by created_at desc,id desc limit 1;
  return greatest(clock_timestamp(),latest+interval '1 microsecond');
end;
$$;
revoke all on function private.next_case_message_time(uuid) from public,anon,authenticated;

-- Retries of business commands reuse the same source ID. System events are
-- written by database triggers in the same transaction as the change.
create function private.append_case_chat_event(
  p_case_id uuid, p_actor_id uuid, p_kind text, p_source_id uuid,
  p_target_id uuid, p_body text, p_occurred_at timestamptz
) returns void
language sql security definer set search_path = '' as $$
  insert into public.messages (
    case_id, sender_user_id, idempotency_key, body, created_at,
    event_kind, event_source_id, event_target_id
  ) values (
    p_case_id, p_actor_id, 'event:' || gen_random_uuid(),
    p_body, greatest(p_occurred_at,private.next_case_message_time(p_case_id)), p_kind, p_source_id, p_target_id
  )
  on conflict (case_id, event_kind, event_source_id) where event_kind is not null do nothing;
$$;
revoke all on function private.append_case_chat_event(uuid, uuid, text, uuid, uuid, text, timestamptz)
  from public, anon, authenticated;

create or replace function private.guard_message_rate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := auth.uid();
begin
  if new.event_kind is not null or actor_id is null then return new; end if;
  if new.sender_user_id is distinct from actor_id then raise exception 'Message sender mismatch'; end if;
  if left(new.idempotency_key, 6) = 'event:' then raise exception 'Reserved message key'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor_id::text, 0));
  if exists (select 1 from public.messages m where m.case_id = new.case_id
    and m.sender_user_id = actor_id and m.idempotency_key = new.idempotency_key) then
    return new;
  end if;
  if (select count(*) from public.messages m where m.sender_user_id = actor_id and m.event_kind is null
    and m.created_at >= now() - interval '1 minute') >= 20
    or (select count(*) from public.messages m where m.sender_user_id = actor_id and m.event_kind is null
      and m.created_at >= now() - interval '1 day') >= 300 then
    raise exception 'Message rate limit exceeded';
  end if;
  return new;
end;
$$;

create or replace function private.record_case_lawyer_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.event_kind is null and exists (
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

create function private.on_case_stage_chat_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare stage_title text;
begin
  if nullif(btrim(new.client_note), '') is not null then
    select title into strict stage_title from public.stage_templates where id = new.to_stage_id;
    perform private.append_case_chat_event(new.case_id, new.actor_user_id, 'stage_published',
      new.id, new.to_stage_id, stage_title || chr(10) || new.client_note, new.occurred_at);
  end if;
  return new;
end;
$$;
revoke all on function private.on_case_stage_chat_event() from public, anon, authenticated;
create trigger modernsecure_stage_chat_event after insert on public.case_stage_events
for each row execute function private.on_case_stage_chat_event();

-- The old client rendered these stage transitions as milestones. Preserve
-- their history without making every historical stage unread again.
with migrated as (
  insert into public.messages (
    case_id, sender_user_id, idempotency_key, body, created_at,
    event_kind, event_source_id, event_target_id
  )
  select event.case_id, event.actor_user_id, 'event:' || gen_random_uuid(),
    stage.title || chr(10) || event.client_note, event.occurred_at,
    'stage_published', event.id, event.to_stage_id
  from public.case_stage_events event
  join public.stage_templates stage on stage.id = event.to_stage_id
  where nullif(btrim(event.client_note), '') is not null
  on conflict (case_id, event_kind, event_source_id) where event_kind is not null do nothing
  returning id, case_id
)
insert into public.message_reads(message_id, reader_user_id)
select migrated.id, client.user_id from migrated
join public.cases track on track.id = migrated.case_id
join public.clients client on client.id = track.client_id
where client.user_id is not null
on conflict do nothing;

create function private.on_document_request_chat_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.template_id is null and new.created_by is not null and new.status = 'active' then
    perform private.append_case_chat_event(new.case_id, new.created_by, 'document_requested',
      new.id, new.id, concat_ws(chr(10), new.title, nullif(btrim(new.instructions), '')), new.created_at);
  end if;
  return new;
end;
$$;
revoke all on function private.on_document_request_chat_event() from public, anon, authenticated;
create trigger modernsecure_document_request_chat_event after insert on public.document_requests
for each row execute function private.on_document_request_chat_event();

create function private.on_document_review_chat_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare item public.document_requests%rowtype; kind text;
begin
  if old.status is distinct from new.status and new.status in ('accepted', 'returned') then
    select * into strict item from public.document_requests where id = new.request_id;
    kind := case when new.status = 'accepted' then 'document_accepted' else 'document_returned' end;
    perform private.append_case_chat_event(item.case_id, new.reviewed_by, kind, new.id, new.request_id,
      concat_ws(chr(10), item.title, nullif(btrim(new.return_reason), '')), new.reviewed_at);
  end if;
  return new;
end;
$$;
revoke all on function private.on_document_review_chat_event() from public, anon, authenticated;
create trigger modernsecure_document_review_chat_event after update of status on public.document_files
for each row execute function private.on_document_review_chat_event();

create function private.on_confirmed_payment_chat_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'confirmed' then
    perform private.append_case_chat_event(new.case_id, new.confirmed_by, 'payment_confirmed',
      new.id, new.id, new.amount_kzt::text || ' ₸', new.created_at);
  end if;
  return new;
end;
$$;
revoke all on function private.on_confirmed_payment_chat_event() from public, anon, authenticated;
create trigger modernsecure_confirmed_payment_chat_event after insert on public.payments
for each row execute function private.on_confirmed_payment_chat_event();

create or replace function public.post_case_message(
  p_case_id uuid, p_body text, p_idempotency_key text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  new_id uuid;
  prior public.messages%rowtype;
  case_status public.case_status;
  suspended boolean;
  client_user_id uuid;
  is_client boolean;
begin
  if actor_id is null or not private.staff_mfa_passed() or not private.can_read_case(p_case_id) then raise exception 'Not authorized'; end if;
  if nullif(trim(p_body), '') is null or length(trim(p_body)) > 4000
    or nullif(trim(p_idempotency_key), '') is null or length(trim(p_idempotency_key)) > 100 then
    raise exception 'Invalid message';
  end if;

  -- Match the attachment wrapper and rate-limit trigger's actor lock so a
  -- concurrent request cannot turn a retry into a different message.
  perform pg_advisory_xact_lock(hashtextextended(actor_id::text, 0));
  select c.status, c.is_suspended into case_status, suspended
    from public.cases c where c.id = p_case_id for update;
  if not found then raise exception 'Not authorized'; end if;

  select * into prior from public.messages
    where case_id = p_case_id and sender_user_id = actor_id
      and idempotency_key = trim(p_idempotency_key);
  if found then
    if prior.body <> trim(p_body) then raise exception 'Message key cannot be reused'; end if;
    return prior.id;
  end if;
  if case_status <> 'open' or suspended then raise exception 'Case is not active'; end if;

  select cl.user_id into client_user_id from public.cases c
    join public.clients cl on cl.id = c.client_id where c.id = p_case_id;
  is_client := actor_id = client_user_id;
  if not is_client and not private.is_staff_for_case(p_case_id) then raise exception 'Not authorized'; end if;
  insert into public.messages (case_id, sender_user_id, body, idempotency_key, created_at)
  values (p_case_id, actor_id, trim(p_body), trim(p_idempotency_key), private.next_case_message_time(p_case_id))
  returning id into new_id;
  insert into public.audit_events (actor_user_id, case_id, entity_type, entity_id, action)
  values (actor_id, p_case_id, 'message', new_id, 'sent');
  if is_client then
    perform private.notify_case_staff_or_admins(p_case_id, 'message',
      'Новое сообщение от клиента', 'messages', 'message:' || new_id::text);
  elsif client_user_id is not null then
    insert into public.notifications (recipient_user_id, case_id, kind, title, target_path, dedupe_key)
    values (client_user_id, p_case_id, 'message', 'Новое сообщение по делу',
      '/account/cases/' || p_case_id || '/messages', 'message:' || new_id);
  end if;
  return new_id;
end;
$$;

-- Include event metadata on every history page. Existing message columns and cursor stay compatible.
drop function public.case_message_page(uuid, timestamptz, uuid, integer);
create function public.case_message_page(
  p_case_id uuid,
  p_before_created_at timestamptz,
  p_before_id uuid,
  p_limit integer
)
returns table(id uuid, sender_user_id uuid, body text, created_at timestamptz, event_kind text, event_target_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_case_id is null
    or not private.staff_mfa_passed() or not private.can_read_case(p_case_id)
    or ((p_before_created_at is null) <> (p_before_id is null))
    or p_limit is null or p_limit not between 1 and 101 then
    raise exception 'Not authorized or invalid page';
  end if;
  return query
    select m.id, m.sender_user_id, m.body, m.created_at, m.event_kind, m.event_target_id
    from public.messages m
    where m.case_id = p_case_id
      and (p_before_created_at is null
        or (m.created_at, m.id) < (p_before_created_at, p_before_id))
    order by m.created_at desc, m.id desc
    limit p_limit;
end;
$$;
revoke all on function public.case_message_page(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.case_message_page(uuid, timestamptz, uuid, integer) to authenticated;

create function public.case_messages_after(
  p_case_id uuid, p_after_created_at timestamptz, p_after_id uuid, p_limit integer
)
returns table(id uuid, sender_user_id uuid, body text, created_at timestamptz, event_kind text, event_target_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_case_id is null or not private.staff_mfa_passed()
    or not private.can_read_case(p_case_id)
    or ((p_after_created_at is null) <> (p_after_id is null))
    or p_limit is null or p_limit not between 1 and 100 then
    raise exception 'Not authorized or invalid cursor';
  end if;
  return query
    select m.id, m.sender_user_id, m.body, m.created_at, m.event_kind, m.event_target_id
    from public.messages m
    where m.case_id = p_case_id and (p_after_created_at is null
      or (m.created_at, m.id) > (p_after_created_at, p_after_id))
    order by m.created_at, m.id
    limit p_limit;
end;
$$;
revoke all on function public.case_messages_after(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.case_messages_after(uuid, timestamptz, uuid, integer) to authenticated;

create or replace function public.case_unread_message_count(p_case_id uuid)
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare
  viewer_id uuid := auth.uid();
  unread_count bigint;
begin
  if viewer_id is null or p_case_id is null or not private.staff_mfa_passed() or not private.can_read_case(p_case_id) then
    raise exception 'Not authorized';
  end if;

  select count(*) into unread_count
  from public.messages m
  where m.case_id = p_case_id and m.sender_user_id <> viewer_id
    and (m.event_kind is null or (select private.staff_role_for_current_user()) is null)
    and not exists (
      select 1 from public.message_reads mr
      where mr.message_id = m.id and mr.reader_user_id = viewer_id
    );
  return unread_count;
end;
$$;

create or replace function public.staff_unread_case_count()
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare
  viewer_id uuid := auth.uid();
  viewer_role public.staff_role := private.staff_role_for_current_user();
  result_count bigint;
begin
  if viewer_id is null or viewer_role is null or not private.staff_mfa_passed() then
    raise exception 'Not authorized';
  end if;

  select count(*) into result_count
  from public.cases c
  where (viewer_role = 'admin' or exists (
    select 1 from public.case_assignments ca
    where ca.case_id = c.id and ca.staff_user_id = viewer_id and ca.revoked_at is null
  ))
    and exists (
      select 1 from public.messages m
      where m.case_id = c.id and m.sender_user_id <> viewer_id and m.event_kind is null
        and not exists (
          select 1 from public.message_reads mr
          where mr.message_id = m.id and mr.reader_user_id = viewer_id
        )
    );
  return result_count;
end;
$$;

create or replace function public.staff_case_worklist(
  p_query text default '',
  p_status text default 'all',
  p_attention text default 'all',
  p_staff uuid default null,
  p_service uuid default null,
  p_stage uuid default null,
  p_client uuid default null,
  p_page integer default 1,
  p_sort text default 'activity'
)
returns table (
  case_id uuid, case_number text, title text, client_name text,
  status public.case_status, is_suspended boolean, stage_name text,
  service_name text, updated_at timestamptz, last_message_at timestamptz,
  last_message_body text, unread_count bigint, overdue_count bigint,
  review_count bigint, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  viewer_id uuid := auth.uid();
  viewer_role public.staff_role := private.staff_role_for_current_user();
  clean_query text := lower(trim(coalesce(p_query, '')));
begin
  if viewer_role is null or viewer_id is null or not private.staff_mfa_passed() then
    raise exception 'Not authorized';
  end if;
  if length(clean_query) > 120 or p_page is null or p_page not between 1 and 10000
    or p_status is null or p_status not in ('all', 'open', 'closed', 'suspended', 'cancelled')
    or p_attention is null or p_attention not in ('all', 'unread', 'overdue', 'documents', 'messages')
    or p_sort is null or p_sort not in ('activity', 'message') then
    raise exception 'Invalid worklist filter';
  end if;

  return query
    with visible as (
      select c.id, c.case_number, c.title, cl.full_name,
        c.status, c.is_suspended, st.title as stage_title,
        sv.name as service_title, c.updated_at
      from public.cases c
      join public.clients cl on cl.id = c.client_id
      join public.service_template_versions v on v.id = c.service_version_id
      join public.service_templates sv on sv.id = v.service_id
      left join public.stage_templates st on st.id = c.current_stage_id
      where (viewer_role = 'admin' or exists (
        select 1 from public.case_assignments ca
        where ca.case_id = c.id and ca.staff_user_id = viewer_id and ca.revoked_at is null
      ))
        and (p_staff is null or exists (
          select 1 from public.case_assignments ca
          join public.staff_members sm on sm.user_id = ca.staff_user_id
          where ca.case_id = c.id and ca.staff_user_id = p_staff
            and ca.revoked_at is null and sm.active
        ))
        and (p_service is null or sv.id = p_service)
        and (p_stage is null or c.current_stage_id = p_stage)
        and (p_client is null or c.client_id = p_client)
        and (p_status = 'all'
          or (p_status = 'open' and c.status = 'open' and not c.is_suspended)
          or (p_status = 'closed' and c.status = 'closed')
          or (p_status = 'cancelled' and c.status = 'cancelled')
          or (p_status = 'suspended' and c.status = 'open' and c.is_suspended))
        and (clean_query = ''
          or position(clean_query in lower(c.case_number)) > 0
          or position(clean_query in lower(c.title)) > 0
          or position(clean_query in lower(cl.full_name)) > 0
          or exists (
            select 1 from public.contracts ct
            where ct.case_id = c.id and position(clean_query in lower(ct.contract_number)) > 0
          ))
    ), enriched as (
      select v.*, latest.created_at as latest_at,
        latest.preview as latest_body,
        coalesce(unread.items, 0)::bigint as unread_items,
        coalesce(overdue.items, 0)::bigint as overdue_items,
        coalesce(reviews.items, 0)::bigint as review_items
      from visible v
      left join lateral (
        select m.created_at,
          coalesce(nullif(left(trim(m.body), 160), ''), 'Вложение') as preview
        from public.messages m where m.case_id = v.id and m.event_kind is null
        order by m.created_at desc, m.id desc limit 1
      ) latest on true
      left join lateral (
        select count(*) as items from public.messages m
        where m.case_id = v.id and m.sender_user_id <> viewer_id and m.event_kind is null
          and not exists (
            select 1 from public.message_reads mr
            where mr.message_id = m.id and mr.reader_user_id = viewer_id
          )
      ) unread on true
      left join lateral (
        select count(*) as items from public.tasks t
        where t.case_id = v.id and t.status = 'new' and t.due_at < now()
          and v.status = 'open' and not v.is_suspended
      ) overdue on true
      left join lateral (
        select count(*) as items from public.document_requests dr
        join public.document_files df on df.request_id = dr.id
        where dr.case_id = v.id and df.status = 'under_review'
          and dr.status = 'active' and v.status = 'open' and not v.is_suspended
      ) reviews on true
    )
    select e.id, e.case_number, e.title, e.full_name, e.status, e.is_suspended,
      e.stage_title, e.service_title, e.updated_at, e.latest_at, e.latest_body,
      e.unread_items, e.overdue_items, e.review_items, count(*) over ()
    from enriched e
    where p_attention = 'all'
      or (p_attention = 'unread' and e.unread_items > 0)
      or (p_attention = 'overdue' and e.overdue_items > 0)
      or (p_attention = 'documents' and e.review_items > 0)
      or (p_attention = 'messages' and e.latest_at is not null)
    order by
      case when p_sort = 'message' then e.latest_at else e.updated_at end desc nulls last,
      e.id desc
    limit 25 offset (p_page - 1) * 25;
end;
$$;

notify pgrst, 'reload schema';
