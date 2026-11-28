create function public.staff_payment_overview()
returns table (overdue_amount text, overdue_clients bigint, week_amount text, week_installments bigint)
language sql stable security invoker set search_path = '' as $$
  with calendar as (
    select (now() at time zone 'Asia/Almaty')::date as today
  ), terms as (
    select s.id, c.client_id, s.due_on, s.amount_kzt - coalesce(p.paid, 0) as balance, calendar.today
    from public.payment_schedule s
    join public.cases c on c.id = s.case_id
    cross join calendar
    left join lateral (
      select sum(a.amount_kzt) as paid
      from public.payment_allocations a
      join public.payments p on p.id = a.payment_id and p.case_id = a.case_id
      where a.schedule_id = s.id and a.case_id = s.case_id and p.status = 'confirmed'
    ) p on true
    where (select private.staff_role_for_current_user()) = 'admin'
      and (select private.staff_mfa_passed())
      and c.status = 'open' and not c.is_suspended and s.cancelled_at is null
      and s.due_on <= date_trunc('week', calendar.today::timestamp)::date + 6
  )
  select
    coalesce(sum(balance) filter (where due_on < today), 0)::text,
    count(distinct client_id) filter (where due_on < today),
    coalesce(sum(balance) filter (where due_on >= today), 0)::text,
    count(*) filter (where due_on >= today)
  from terms
  where balance > 0;
$$;

revoke all on function public.staff_payment_overview() from public, anon;
grant execute on function public.staff_payment_overview() to authenticated;
