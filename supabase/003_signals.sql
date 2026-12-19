-- 003: replace public.order_signals (which exposed order ids, the customer-link secret)
-- with public.signals, which holds only random opaque keys and a timestamp.
-- Run AFTER 001 and 002. Idempotent. Then re-run 002_rpcs.sql (it now returns signal_key).

alter table public.orders add column if not exists signal_key uuid not null default gen_random_uuid();
alter table public.shops  add column if not exists signal_key uuid not null default gen_random_uuid();
create unique index if not exists orders_signal_key_idx on public.orders (signal_key);
create unique index if not exists shops_signal_key_idx  on public.shops (signal_key);

create table if not exists public.signals (
  key uuid primary key,
  bumped_at timestamptz not null default now()
);
alter table public.signals enable row level security;
drop policy if exists signals_select on public.signals;
create policy signals_select on public.signals for select to anon, authenticated using (true);
revoke all on table public.signals from anon, authenticated;
grant select on table public.signals to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'signals'
  ) then
    alter publication supabase_realtime add table public.signals;
  end if;
end;
$$;

drop table if exists public.order_signals cascade;

create or replace function public._bump(p_order_id uuid, p_shop_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_order_id is null or p_shop_id is null then
    raise exception using message = 'validation_failed';
  end if;

  insert into public.signals (key, bumped_at)
  select o.signal_key, now() from public.orders as o where o.id = p_order_id
  union all
  select s.signal_key, now() from public.shops as s where s.id = p_shop_id
  on conflict (key) do update set bumped_at = excluded.bumped_at;
end;
$$;

-- Note: create or replace keeps the existing privileges, so _bump stays internal-only.