alter table public.profiles
  add column locale text not null default 'ru' check (locale in ('ru', 'kk'));

create function public.update_client_locale(p_locale text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null
    or public.account_access_status() is distinct from 'approved'
    or not exists (select 1 from public.clients where user_id = actor_id) then
    raise exception 'Not authorized';
  end if;
  if p_locale is null or p_locale not in ('ru', 'kk') then
    raise exception 'Invalid locale';
  end if;

  update public.profiles
    set locale = p_locale, updated_at = clock_timestamp()
    where user_id = actor_id and locale <> p_locale;
end;
$$;

revoke all on function public.update_client_locale(text) from public, anon;
grant execute on function public.update_client_locale(text) to authenticated;

notify pgrst, 'reload schema';
