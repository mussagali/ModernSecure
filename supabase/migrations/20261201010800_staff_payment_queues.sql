-- The dashboard and its drill-down use the same balances and business dates.
create function private.staff_open_payment_balances()
returns table (
  installment_id uuid, case_id uuid, case_number text, client_id uuid, client_name text,
  due_on date, balance numeric, overdue boolean, due_this_week boolean
)
language sql stable security invoker set search_path = '' as $$
  with calendar as (
    select (now() at time zone 'Asia/Almaty')::date as today,
      (date_trunc('week', now() at time zone 'Asia/Almaty'))::date as monday
  )
  select s.id, c.id, c.case_number, c.client_id, cl.full_name, s.due_on,
    s.amount_kzt - coalesce(received.paid, 0), s.due_on < calendar.today,
    s.due_on between calendar.monday and calendar.monday + 6
  from public.payment_schedule s
  join public.cases c on c.id = s.case_id
  join public.clients cl on cl.id = c.client_id
  cross join calendar
  left join lateral (
    select sum(a.amount_kzt) as paid
    from public.payment_allocations a
    join public.payments p on p.id = a.payment_id and p.case_id = a.case_id
    where a.schedule_id = s.id and a.case_id = s.case_id and p.status = 'confirmed'
  ) received on true
  where (select private.staff_role_for_current_user()) = 'admin'
    and (select private.staff_mfa_passed())
    and c.status = 'open' and not c.is_suspended and s.cancelled_at is null
    and s.due_on <= calendar.monday + 6
    and s.amount_kzt > coalesce(received.paid, 0);
$$;
revoke all on function private.staff_open_payment_balances() from public, anon;
grant execute on function private.staff_open_payment_balances() to authenticated;

create or replace function public.staff_payment_overview()
returns table (overdue_amount text, overdue_clients bigint, week_amount text, week_installments bigint)
language sql stable security invoker set search_path = '' as $$
  select
    coalesce(sum(b.balance) filter (where b.overdue), 0)::text,
    count(distinct b.client_id) filter (where b.overdue),
    coalesce(sum(b.balance) filter (where b.due_this_week), 0)::text,
    count(*) filter (where b.due_this_week)
  from private.staff_open_payment_balances() b;
$$;

create function public.staff_payment_queue(p_period text, p_client_id uuid, p_page integer)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  result jsonb;
  group_by_client boolean := p_period = 'overdue' and p_client_id is null;
begin
  if private.staff_role_for_current_user() is distinct from 'admin' or not private.staff_mfa_passed() then
    raise exception 'Not authorized';
  end if;
  if p_period is null or p_period not in ('overdue', 'week')
    or (p_client_id is not null and p_period <> 'overdue')
    or p_page is null or p_page not between 1 and 10000 then
    raise exception 'Invalid payment queue';
  end if;

  with matching as (
    select b.client_id, b.client_name,
      case when not group_by_client then b.installment_id end as installment_id,
      case when not group_by_client then b.case_id end as case_id,
      case when not group_by_client then b.case_number end as case_number,
      min(b.due_on) as due_on, sum(b.balance)::text as balance, count(*) as installment_count
    from private.staff_open_payment_balances() b
    where ((p_period = 'overdue' and b.overdue) or (p_period = 'week' and b.due_this_week))
      and (p_client_id is null or b.client_id = p_client_id)
    group by 1, 2, 3, 4, 5
  ), page as (
    select * from matching
    order by due_on, client_id, installment_id
    limit 25 offset (p_page - 1) * 25
  )
  select jsonb_build_object(
    'total_count', (select count(*) from matching),
    'items', coalesce(jsonb_agg(page order by due_on, client_id, installment_id), '[]'::jsonb)
  ) into result from page;
  return result;
end;
$$;
revoke all on function public.staff_payment_queue(text, uuid, integer) from public, anon;
grant execute on function public.staff_payment_queue(text, uuid, integer) to authenticated;

notify pgrst, 'reload schema';
