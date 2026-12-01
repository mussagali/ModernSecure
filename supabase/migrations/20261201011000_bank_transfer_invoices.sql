alter table public.contact_settings add column bank_invoices_enabled boolean not null default false;

create function private.require_new_invoice_details_approval()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.payment_details is distinct from new.payment_details then new.bank_invoices_enabled := false; end if;
  return new;
end;
$$;
revoke all on function private.require_new_invoice_details_approval() from public, anon, authenticated;
create trigger modernsecure_invoice_details_approval before update of payment_details on public.contact_settings
for each row execute function private.require_new_invoice_details_approval();

create table private.bank_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number bigint generated always as identity unique,
  case_id uuid not null references public.cases(id) on delete restrict,
  installment_id uuid not null references public.payment_schedule(id) on delete restrict,
  contract_number text not null,
  payer_name text not null,
  amount_kzt numeric(14,2) not null check (amount_kzt > 0),
  due_on date not null,
  schedule_updated_at timestamptz not null,
  payment_details text not null,
  request_key uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (case_id, request_key)
);
revoke all on table private.bank_invoices from public, anon, authenticated;

create table private.bank_invoice_payments (
  payment_id uuid primary key references public.payments(id) on delete restrict,
  invoice_id uuid not null references private.bank_invoices(id) on delete restrict
);
create index bank_invoice_payments_invoice_idx on private.bank_invoice_payments(invoice_id);
revoke all on table private.bank_invoice_payments from public, anon, authenticated;

create function public.admin_set_bank_invoices(p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare settings public.contact_settings%rowtype;
begin
  if private.staff_role_for_current_user() is distinct from 'admin' or not private.staff_mfa_passed() then
    raise exception 'Not authorized';
  end if;
  select * into settings from public.contact_settings where id for update;
  if not found or p_enabled is null or (p_enabled and nullif(btrim(settings.payment_details), '') is null) then
    raise exception 'Payment details are required';
  end if;
  if settings.bank_invoices_enabled = p_enabled then return; end if;
  update public.contact_settings set bank_invoices_enabled = p_enabled, updated_at = clock_timestamp() where id;
  insert into public.audit_events(actor_user_id, entity_type, action, before_data, after_data)
  values(auth.uid(), 'contact_settings', 'bank_invoices_changed',
    jsonb_build_object('enabled', settings.bank_invoices_enabled), jsonb_build_object('enabled', p_enabled));
end;
$$;

create function public.client_create_bank_invoice(
  p_case_id uuid, p_installment_id uuid, p_schedule_updated_at timestamptz,
  p_amount_minor bigint, p_key uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare item public.cases%rowtype; schedule public.payment_schedule%rowtype;
  settings public.contact_settings%rowtype; prior private.bank_invoices%rowtype;
  bank_invoice_id uuid; balance numeric; payer text; contract_no text;
begin
  if auth.uid() is null or public.account_access_status() is distinct from 'approved'
    or not public.client_consent_status() or p_case_id is null
    or p_installment_id is null or p_schedule_updated_at is null or p_key is null
    or p_amount_minor is null or p_amount_minor <= 0
    or not exists (
      select 1 from public.cases c join public.clients cl on cl.id=c.client_id
      where c.id=p_case_id and cl.user_id=auth.uid()
    ) then raise exception 'Not authorized'; end if;
  select * into item from public.cases where id=p_case_id for update;
  select full_name into payer from public.clients where id=item.client_id and user_id=auth.uid();
  if not found then raise exception 'Not authorized'; end if;

  select * into prior from private.bank_invoices where case_id=p_case_id and request_key=p_key;
  if found then
    if prior.installment_id=p_installment_id and prior.schedule_updated_at=p_schedule_updated_at
      and prior.amount_kzt*100=p_amount_minor then return prior.id; end if;
    raise exception 'Invoice key cannot be reused';
  end if;
  select * into settings from public.contact_settings where id;
  if not coalesce(settings.bank_invoices_enabled, false) or nullif(btrim(settings.payment_details), '') is null
    or item.status <> 'open' or item.is_suspended then raise exception 'Invoice unavailable'; end if;
  select * into schedule from public.payment_schedule where id=p_installment_id and case_id=p_case_id;
  if not found or schedule.cancelled_at is not null or schedule.updated_at is distinct from p_schedule_updated_at then
    raise exception 'Invoice amount changed';
  end if;
  select contract_number into contract_no from public.contracts where id=schedule.contract_id and case_id=p_case_id;
  if not found then raise exception 'Invoice unavailable'; end if;
  balance := schedule.amount_kzt-private.installment_paid(schedule.id);
  if balance <= 0 or balance*100 <> p_amount_minor then raise exception 'Invoice amount changed'; end if;
  if (select count(*) from private.bank_invoices
    where case_id=p_case_id and created_at >= now()-interval '1 hour') >= 10 then
    raise exception 'Invoice rate limit exceeded';
  end if;
  insert into private.bank_invoices(case_id, installment_id, contract_number, payer_name,
    amount_kzt, due_on, schedule_updated_at, payment_details, request_key)
  values(p_case_id, schedule.id, contract_no, payer, balance, schedule.due_on,
    schedule.updated_at, settings.payment_details, p_key) returning id into bank_invoice_id;
  insert into public.audit_events(actor_user_id, case_id, entity_type, entity_id, action)
  values(auth.uid(), p_case_id, 'bank_invoice', bank_invoice_id, 'issued');
  return bank_invoice_id;
end;
$$;

create function public.bank_invoice_for_download(p_invoice_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', i.invoice_number::text, 'contract_number', i.contract_number,
    'payer_name', i.payer_name, 'case_number', c.case_number, 'amount_kzt', i.amount_kzt::text,
    'due_on', i.due_on, 'issued_on', (i.created_at at time zone 'Asia/Almaty')::date,
    'payment_details', i.payment_details)
  from private.bank_invoices i join public.cases c on c.id=i.case_id
    join public.clients cl on cl.id=c.client_id
  where i.id=p_invoice_id and auth.uid() is not null and private.staff_mfa_passed()
    and ((cl.user_id=auth.uid() and public.client_consent_status()) or private.can_manage_payments(c.id));
$$;

create function public.case_bank_invoice_list(p_case_id uuid)
returns table(id uuid, invoice_number text, installment_id uuid, amount_kzt text, paid_kzt text,
  issued_on date, valid_for_payment boolean)
language sql stable security definer set search_path = '' as $$
  select i.id, i.invoice_number::text, i.installment_id, i.amount_kzt::text,
    coalesce(paid.amount,0)::text, (i.created_at at time zone 'Asia/Almaty')::date,
    c.status='open' and not c.is_suspended and s.cancelled_at is null
      and i.payment_details is not distinct from (select payment_details from public.contact_settings where id)
      and s.updated_at=i.schedule_updated_at and coalesce(paid.amount,0)<i.amount_kzt
      and s.amount_kzt-private.installment_paid(s.id)>=i.amount_kzt-coalesce(paid.amount,0)
  from private.bank_invoices i
  join public.cases c on c.id=i.case_id join public.clients cl on cl.id=c.client_id
  join public.payment_schedule s on s.id=i.installment_id
  left join lateral (
    select sum(p.amount_kzt) as amount from private.bank_invoice_payments link
      join public.payments p on p.id=link.payment_id
    where link.invoice_id=i.id and p.status='confirmed'
  ) paid on true
  where i.case_id=p_case_id and auth.uid() is not null and private.staff_mfa_passed()
    and ((cl.user_id=auth.uid() and public.client_consent_status()) or private.can_manage_payments(c.id))
  order by i.invoice_number desc limit 100;
$$;

create function public.staff_record_bank_invoice_payment(
  p_case_id uuid, p_invoice_id uuid, p_amount_kzt numeric, p_paid_on date,
  p_reference text, p_client_note text, p_idempotency_key uuid, p_receipt_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare invoice private.bank_invoices%rowtype; payment uuid; already_paid numeric;
begin
  perform private.lock_financial_case(p_case_id);
  select * into invoice from private.bank_invoices where id=p_invoice_id and case_id=p_case_id;
  if not found then raise exception 'Invoice unavailable'; end if;
  select id into payment from public.payments where case_id=p_case_id and idempotency_key=p_idempotency_key;
  if found then
    if not exists (select 1 from private.bank_invoice_payments
      where invoice_id=p_invoice_id and payment_id=payment) then raise exception 'Payment key cannot be reused'; end if;
    return public.staff_record_payment(p_case_id, p_amount_kzt, p_paid_on, p_reference,
      p_client_note, p_idempotency_key, p_receipt_id, invoice.installment_id);
  end if;
  if not exists (select 1 from public.payment_schedule s
    where s.id=invoice.installment_id and s.cancelled_at is null
      and s.updated_at=invoice.schedule_updated_at)
    or invoice.payment_details is distinct from (select payment_details from public.contact_settings where id)
    then raise exception 'Invoice amount changed'; end if;
  select coalesce(sum(p.amount_kzt),0) into already_paid from private.bank_invoice_payments link
    join public.payments p on p.id=link.payment_id where link.invoice_id=p_invoice_id and p.status='confirmed';
  if already_paid+p_amount_kzt>invoice.amount_kzt then raise exception 'Payment exceeds invoice balance'; end if;
  payment := public.staff_record_payment(p_case_id, p_amount_kzt, p_paid_on, p_reference,
    p_client_note, p_idempotency_key, p_receipt_id, invoice.installment_id);
  insert into private.bank_invoice_payments(payment_id, invoice_id) values(payment, p_invoice_id);
  insert into public.audit_events(actor_user_id, case_id, entity_type, entity_id, action, after_data)
  values(auth.uid(), p_case_id, 'bank_invoice', p_invoice_id, 'payment_matched', jsonb_build_object('payment_id', payment));
  return payment;
end;
$$;

revoke all on function public.admin_set_bank_invoices(boolean),
  public.client_create_bank_invoice(uuid, uuid, timestamptz, bigint, uuid),
  public.bank_invoice_for_download(uuid), public.case_bank_invoice_list(uuid),
  public.staff_record_bank_invoice_payment(uuid, uuid, numeric, date, text, text, uuid, uuid) from public, anon;
grant execute on function public.admin_set_bank_invoices(boolean),
  public.client_create_bank_invoice(uuid, uuid, timestamptz, bigint, uuid),
  public.bank_invoice_for_download(uuid), public.case_bank_invoice_list(uuid),
  public.staff_record_bank_invoice_payment(uuid, uuid, numeric, date, text, text, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
