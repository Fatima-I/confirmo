create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) <= 60),
  color text not null default '#17624A'
    check (color ~ '^#[0-9A-Fa-f]{6}$'),
  logo text null
    check (
      logo is null
      or (
        logo like 'data:image/%'
        and octet_length(logo) <= 153600
      )
    ),
  whatsapp text not null
    check (whatsapp ~ '^923[0-9]{9}$'),
  payment jsonb not null default '{}'::jsonb
    check (
      jsonb_typeof(payment) = 'object'
      and (
        payment -> 'jazzcash' is null
        or jsonb_typeof(payment -> 'jazzcash') in ('string', 'null')
      )
      and (
        payment -> 'easypaisa' is null
        or jsonb_typeof(payment -> 'easypaisa') in ('string', 'null')
      )
      and (
        payment -> 'bank_name' is null
        or jsonb_typeof(payment -> 'bank_name') in ('string', 'null')
      )
      and (
        payment -> 'bank_account' is null
        or jsonb_typeof(payment -> 'bank_account') in ('string', 'null')
      )
      and (
        payment -> 'account_title' is null
        or jsonb_typeof(payment -> 'account_title') in ('string', 'null')
      )
    ),
  language text not null default 'en'
    check (language in ('en', 'ur')),
  default_expiry_hours integer not null default 48
    check (default_expiry_hours between 1 and 720),
  pin_hash text null,
  owner_id uuid null references auth.users (id),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.shop_secrets (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  secret_hash text not null unique
    check (secret_hash ~ '^[0-9a-f]{64}$')
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    check (code ~ '^[A-HJ-NP-Z]{1,2}[0-9]{3}$'),
  shop_id uuid not null references public.shops (id) on delete cascade,
  status text not null
    check (status in (
      'waiting',
      'confirmed',
      'dispatched',
      'delivered',
      'cancelled',
      'expired',
      'refused',
      'unreachable'
    )),
  lang text not null
    check (lang in ('en', 'ur')),
  customer_name text null,
  customer_phone text null
    check (customer_phone is null or customer_phone ~ '^03[0-9]{9}$'),
  city text null,
  area text null,
  address text null,
  landmark text null,
  lat numeric(9, 6) null
    check (lat is null or lat between -90 and 90),
  lng numeric(9, 6) null
    check (lng is null or lng between -180 and 180),
  payment_method text null
    check (payment_method is null or payment_method in ('cod', 'advance')),
  payment_screenshot text null
    check (
      payment_screenshot is null
      or (
        payment_screenshot like 'data:image/%'
        and char_length(payment_screenshot) <= 700000
      )
    ),
  consented boolean not null default false,
  subtotal integer not null check (subtotal >= 0),
  delivery_fee integer not null check (delivery_fee >= 0),
  discount integer not null check (discount >= 0),
  total integer not null check (
    total >= 0
    and total::bigint = subtotal::bigint + delivery_fee::bigint - discount::bigint
  ),
  expires_at timestamptz not null,
  confirmed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  position integer not null,
  name text not null check (char_length(name) <= 80),
  option text null check (option is null or char_length(option) <= 40),
  quantity integer not null check (quantity between 1 and 999),
  unit_price integer not null check (unit_price between 0 and 10000000)
);

create table if not exists public.order_events (
  id bigserial primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status text not null
    check (status in (
      'waiting',
      'confirmed',
      'dispatched',
      'delivered',
      'cancelled',
      'expired',
      'refused',
      'unreachable'
    )),
  actor text not null
    check (actor in ('seller', 'customer', 'rider', 'system')),
  note text null check (note is null or char_length(note) <= 300),
  courier text null,
  tracking_number text null,
  created_at timestamptz not null default now()
);

create table if not exists public.rider_tokens (
  token text primary key check (token ~ '^[A-Za-z0-9_-]{24}$'),
  order_id uuid not null references public.orders (id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now()
);

create table if not exists public.seller_customer_notes (
  shop_id uuid not null references public.shops (id) on delete cascade,
  phone text not null check (phone ~ '^03[0-9]{9}$'),
  note text not null check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (shop_id, phone)
);

create table if not exists public.order_signals (
  order_id uuid primary key references public.orders (id) on delete cascade,
  shop_id uuid not null references public.shops (id) on delete cascade,
  bumped_at timestamptz not null default now()
);

create index if not exists orders_shop_created_at_idx
  on public.orders (shop_id, created_at desc);
create index if not exists orders_shop_customer_phone_idx
  on public.orders (shop_id, customer_phone);
create index if not exists order_events_order_id_idx
  on public.order_events (order_id);
create index if not exists order_items_order_id_idx
  on public.order_items (order_id);

alter table public.shops enable row level security;
alter table public.shop_secrets enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.rider_tokens enable row level security;
alter table public.seller_customer_notes enable row level security;
alter table public.order_signals enable row level security;

drop policy if exists order_signals_select on public.order_signals;
create policy order_signals_select
  on public.order_signals
  for select
  to anon, authenticated
  using (true);

revoke all on all tables in schema public from anon, authenticated;
grant select on table public.order_signals to anon, authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'order_signals'
  ) then
    alter publication supabase_realtime add table public.order_signals;
  end if;
end;
$$;

create or replace function public._shop_from_secret(p_secret text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
begin
  if p_secret is null or char_length(p_secret) <> 36
    or p_secret !~ '^[0-9a-fA-F]{36}$'
  then
    raise exception using message = 'invalid_secret';
  end if;

  select ss.shop_id
    into v_shop_id
    from public.shop_secrets as ss
    where ss.secret_hash = encode(digest(p_secret, 'sha256'), 'hex');

  if v_shop_id is null then
    raise exception using message = 'invalid_secret';
  end if;

  return v_shop_id;
end;
$$;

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

  insert into public.order_signals (order_id, shop_id, bumped_at)
  values (p_order_id, p_shop_id, now())
  on conflict (order_id) do update
    set shop_id = excluded.shop_id,
        bumped_at = excluded.bumped_at;
end;
$$;

create or replace function public._expire_stale(
  p_shop_id uuid default null,
  p_order_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order record;
  v_expired_count integer := 0;
begin
  if (p_shop_id is null) = (p_order_id is null) then
    raise exception using message = 'validation_failed';
  end if;

  for v_order in
    select o.id, o.shop_id
    from public.orders as o
    where o.status = 'waiting'
      and o.expires_at <= now()
      and (
        (p_shop_id is not null and o.shop_id = p_shop_id)
        or (p_order_id is not null and o.id = p_order_id)
      )
    for update
  loop
    perform public._validate_transition('waiting', 'expired', 'system');

    update public.orders
      set status = 'expired',
          updated_at = now()
      where id = v_order.id
        and status = 'waiting';

    if found then
      insert into public.order_events (order_id, status, actor)
      values (v_order.id, 'expired', 'system');
      perform public._bump(v_order.id, v_order.shop_id);
      v_expired_count := v_expired_count + 1;
    end if;
  end loop;

  return v_expired_count;
end;
$$;

create or replace function public._norm_phone(p_phone text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_digits text;
begin
  if p_phone is null then
    raise exception using message = 'validation_failed';
  end if;

  v_digits := regexp_replace(p_phone, '[^0-9]', '', 'g');

  if v_digits like '92%' and char_length(v_digits) = 12 then
    v_digits := '0' || substring(v_digits from 3);
  end if;

  if v_digits !~ '^03[0-9]{9}$' then
    raise exception using message = 'validation_failed';
  end if;

  return v_digits;
end;
$$;

create or replace function public._gen_code()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_random bytea;
  v_code text;
  v_number integer;
  v_attempt integer;
begin
  perform pg_advisory_xact_lock(hashtext('public.orders.code'));

  for v_attempt in 1..30 loop
    v_random := gen_random_bytes(3);
    v_number := (
      get_byte(v_random, 1) * 256 + get_byte(v_random, 2)
    ) % 1000;
    v_code := substr(v_alphabet, (get_byte(v_random, 0) % length(v_alphabet)) + 1, 1)
      || lpad(v_number::text, 3, '0');

    if not exists (select 1 from public.orders where code = v_code) then
      return v_code;
    end if;
  end loop;

  for v_attempt in 1..30 loop
    v_random := gen_random_bytes(4);
    v_number := (
      get_byte(v_random, 2) * 256 + get_byte(v_random, 3)
    ) % 1000;
    v_code := substr(v_alphabet, (get_byte(v_random, 0) % length(v_alphabet)) + 1, 1)
      || substr(v_alphabet, (get_byte(v_random, 1) % length(v_alphabet)) + 1, 1)
      || lpad(v_number::text, 3, '0');

    if not exists (select 1 from public.orders where code = v_code) then
      return v_code;
    end if;
  end loop;

  raise exception using message = 'validation_failed';
end;
$$;

create or replace function public._validate_transition(
  p_from_status text,
  p_to_status text,
  p_actor text
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_from_status = 'waiting'
    and (
      (p_to_status = 'confirmed' and p_actor = 'customer')
      or (p_to_status = 'cancelled' and p_actor in ('customer', 'seller'))
      or (p_to_status = 'expired' and p_actor = 'system')
    )
  then
    return;
  end if;

  if p_from_status = 'confirmed'
    and (
      (p_to_status = 'dispatched' and p_actor = 'seller')
      or (p_to_status = 'cancelled' and p_actor in ('customer', 'seller'))
    )
  then
    return;
  end if;

  if p_from_status = 'dispatched'
    and (
      (p_to_status = 'delivered' and p_actor in ('seller', 'rider'))
      or (p_to_status in ('unreachable', 'refused') and p_actor = 'rider')
      or (p_to_status = 'cancelled' and p_actor = 'seller')
    )
  then
    return;
  end if;

  if p_from_status = 'unreachable'
    and (
      (p_to_status = 'dispatched' and p_actor = 'seller')
      or (p_to_status = 'delivered' and p_actor in ('seller', 'rider'))
      or (p_to_status = 'refused' and p_actor = 'rider')
      or (p_to_status = 'cancelled' and p_actor = 'seller')
    )
  then
    return;
  end if;

  raise exception using message = 'invalid_transition';
end;
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
