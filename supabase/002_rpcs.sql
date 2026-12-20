create or replace function public._valid_payment(p_payment jsonb)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_method jsonb;
  v_key text;
  v_val jsonb;
begin
  if p_payment is null or jsonb_typeof(p_payment) <> 'object' then
    return false;
  end if;

  -- legacy flat keys (strings) plus 'methods' (array of account objects)
  for v_key, v_val in select e.key, e.value from jsonb_each(p_payment) as e(key, value)
  loop
    if v_key = 'methods' then
      if jsonb_typeof(v_val) <> 'array' or jsonb_array_length(v_val) > 10 then
        return false;
      end if;
      for v_method in select m.value from jsonb_array_elements(v_val) as m(value)
      loop
        if jsonb_typeof(v_method) <> 'object' then
          return false;
        end if;
        if exists (
          select 1 from jsonb_each(v_method) as f(key, value)
          where f.key not in ('type', 'label', 'bank_name', 'account_title', 'account_number')
            or jsonb_typeof(f.value) <> 'string'
            or char_length(f.value #>> '{}') > 200
        ) then
          return false;
        end if;
        if coalesce(v_method ->> 'type', '') not in
          ('jazzcash', 'easypaisa', 'sadapay', 'nayapay', 'bank', 'other')
        then
          return false;
        end if;
        if char_length(btrim(coalesce(v_method ->> 'account_number', ''))) = 0 then
          return false;
        end if;
      end loop;
    elsif v_key in ('jazzcash', 'easypaisa', 'bank_name', 'bank_account', 'account_title') then
      if jsonb_typeof(v_val) not in ('string', 'null')
        or (jsonb_typeof(v_val) = 'string' and char_length(v_val #>> '{}') > 500)
      then
        return false;
      end if;
    else
      return false;
    end if;
  end loop;

  return true;
end;
$$;

create or replace function public._apply_order_transition(
  p_order_id uuid,
  p_to_status text,
  p_actor text,
  p_note text default null,
  p_courier text default null,
  p_tracking_number text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order public.orders%rowtype;
begin
  select o.*
    into v_order
    from public.orders as o
    where o.id = p_order_id
    for update;

  if not found then
    raise exception using message = 'order_not_found';
  end if;

  perform public._validate_transition(v_order.status, p_to_status, p_actor);

  update public.orders as o
    set status = p_to_status,
        confirmed_at = case
          when p_to_status = 'confirmed' then coalesce(o.confirmed_at, now())
          else o.confirmed_at
        end,
        updated_at = now()
    where o.id = p_order_id;

  insert into public.order_events (
    order_id,
    status,
    actor,
    note,
    courier,
    tracking_number
  )
  values (
    p_order_id,
    p_to_status,
    p_actor,
    p_note,
    p_courier,
    p_tracking_number
  );

  perform public._bump(p_order_id, v_order.shop_id);
end;
$$;

create or replace function public._order_public_json(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order public.orders%rowtype;
  v_shop public.shops%rowtype;
  v_items jsonb;
  v_events jsonb;
begin
  select o.*
    into v_order
    from public.orders as o
    where o.id = p_order_id;

  if not found then
    raise exception using message = 'order_not_found';
  end if;

  select s.*
    into v_shop
    from public.shops as s
    where s.id = v_order.shop_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'name', i.name,
        'option', i.option,
        'quantity', i.quantity,
        'unit_price', i.unit_price,
        'position', i.position
      )
      order by i.position
    ),
    '[]'::jsonb
  )
    into v_items
    from public.order_items as i
    where i.order_id = p_order_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'status', e.status,
        'actor', e.actor,
        'note', e.note,
        'courier', e.courier,
        'tracking_number', e.tracking_number,
        'created_at', e.created_at
      )
      order by e.created_at, e.id
    ),
    '[]'::jsonb
  )
    into v_events
    from public.order_events as e
    where e.order_id = p_order_id;

  return jsonb_build_object(
    'code', v_order.code,
    'signal_key', v_order.signal_key,
    'status', v_order.status,
    'items', v_items,
    'subtotal', v_order.subtotal,
    'delivery_fee', v_order.delivery_fee,
    'discount', v_order.discount,
    'total', v_order.total,
    'lang', v_order.lang,
    'expires_at', v_order.expires_at,
    'customer_name', v_order.customer_name,
    'customer_phone', v_order.customer_phone,
    'city', v_order.city,
    'area', v_order.area,
    'address', v_order.address,
    'landmark', v_order.landmark,
    'lat', v_order.lat,
    'lng', v_order.lng,
    'payment_method', v_order.payment_method,
    'advance_due', v_order.advance_due,
    'customer_note', v_order.customer_note,
    'accepted', v_order.seller_accepted_at is not null,
    'accepted_at', v_order.seller_accepted_at,
    'consented', v_order.consented,
    'has_screenshot', v_order.payment_screenshot is not null,
    'events', v_events,
    'shop', jsonb_build_object(
      'name', v_shop.name,
      'logo', v_shop.logo,
      'color', v_shop.color,
      'whatsapp', v_shop.whatsapp,
      'payment', v_shop.payment,
      'language', v_shop.language,
      'pay_cod', v_shop.pay_cod,
      'pay_advance', v_shop.pay_advance,
      'advance_percent', v_shop.advance_percent
    )
  );
end;
$$;

drop function if exists public.create_shop(text, text, text, text, jsonb, text, integer);

create or replace function public.create_shop(
  name text,
  color text,
  logo text,
  whatsapp text,
  payment jsonb,
  language text,
  expiry_hours integer,
  pay_cod boolean default true,
  pay_advance boolean default false,
  advance_percent integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_secret text;
  v_phone text;
  v_whatsapp text;
  v_payment jsonb;
  v_shop public.shops%rowtype;
begin
  if create_shop.name is null or char_length(btrim(create_shop.name)) not between 1 and 60
    or create_shop.color is null or create_shop.color !~ '^#[0-9A-Fa-f]{6}$'
    or create_shop.whatsapp is null
    or char_length(create_shop.whatsapp) > 32
    or create_shop.language is null
    or create_shop.language not in ('en', 'ur')
    or create_shop.expiry_hours is null
    or create_shop.expiry_hours not between 1 and 720
    or create_shop.pay_cod is null
    or create_shop.pay_advance is null
    or (not create_shop.pay_cod and not create_shop.pay_advance)
    or create_shop.advance_percent is null
    or create_shop.advance_percent not between 10 and 100
  then
    raise exception using message = 'validation_failed';
  end if;

  if create_shop.logo is not null
    and (create_shop.logo not like 'data:image/%' or octet_length(create_shop.logo) > 153600)
  then
    raise exception using message = 'validation_failed';
  end if;

  v_phone := public._norm_phone(create_shop.whatsapp);
  v_whatsapp := '92' || substring(v_phone from 2);
  v_payment := coalesce(create_shop.payment, '{}'::jsonb);

  if not public._valid_payment(v_payment) then
    raise exception using message = 'validation_failed';
  end if;

  v_secret := encode(gen_random_bytes(18), 'hex');

  insert into public.shops (
    name,
    color,
    logo,
    whatsapp,
    payment,
    language,
    default_expiry_hours,
    pay_cod,
    pay_advance,
    advance_percent
  )
  values (
    btrim(create_shop.name),
    create_shop.color,
    create_shop.logo,
    v_whatsapp,
    v_payment,
    create_shop.language,
    create_shop.expiry_hours,
    create_shop.pay_cod,
    create_shop.pay_advance,
    create_shop.advance_percent
  )
  returning * into v_shop;

  insert into public.shop_secrets (shop_id, secret_hash)
  values (v_shop.id, encode(digest(v_secret, 'sha256'), 'hex'));

  return jsonb_build_object(
    'secret', v_secret,
    'shop', jsonb_build_object(
      'id', v_shop.id,
      'signal_key', v_shop.signal_key,
      'name', v_shop.name,
      'color', v_shop.color,
      'logo', v_shop.logo,
      'whatsapp', v_shop.whatsapp,
      'payment', v_shop.payment,
      'language', v_shop.language,
      'default_expiry_hours', v_shop.default_expiry_hours,
      'pay_cod', v_shop.pay_cod,
      'pay_advance', v_shop.pay_advance,
      'advance_percent', v_shop.advance_percent,
      'has_pin', v_shop.pin_hash is not null,
      'is_demo', v_shop.is_demo,
      'created_at', v_shop.created_at
    )
  );
end;
$$;

create or replace function public.seller_get_shop(secret text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_shop public.shops%rowtype;
begin
  v_shop_id := public._shop_from_secret(seller_get_shop.secret);
  perform public._expire_stale(v_shop_id, null);

  select s.*
    into v_shop
    from public.shops as s
    where s.id = v_shop_id;

  if not found then
    raise exception using message = 'invalid_secret';
  end if;

  return jsonb_build_object(
    'id', v_shop.id,
      'signal_key', v_shop.signal_key,
    'name', v_shop.name,
    'color', v_shop.color,
    'logo', v_shop.logo,
    'whatsapp', v_shop.whatsapp,
    'payment', v_shop.payment,
    'language', v_shop.language,
    'default_expiry_hours', v_shop.default_expiry_hours,
    'pay_cod', v_shop.pay_cod,
    'pay_advance', v_shop.pay_advance,
    'advance_percent', v_shop.advance_percent,
    'has_pin', v_shop.pin_hash is not null,
    'is_demo', v_shop.is_demo,
    'created_at', v_shop.created_at
  );
end;
$$;

create or replace function public.seller_update_shop(secret text, patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_shop public.shops%rowtype;
  v_phone text;
  v_whatsapp text;
  v_expiry integer;
  v_payment jsonb;
begin
  v_shop_id := public._shop_from_secret(seller_update_shop.secret);

  if seller_update_shop.patch is null or jsonb_typeof(seller_update_shop.patch) <> 'object' then
    raise exception using message = 'validation_failed';
  end if;

  if seller_update_shop.patch = '{}'::jsonb
    or exists (
      select 1
      from jsonb_object_keys(seller_update_shop.patch) as patch_keys(key)
      where patch_keys.key not in (
        'name',
        'color',
        'logo',
        'whatsapp',
        'payment',
        'language',
        'default_expiry_hours',
        'pay_cod',
        'pay_advance',
        'advance_percent'
      )
    )
  then
    raise exception using message = 'validation_failed';
  end if;

  if seller_update_shop.patch ? 'name'
    and (
      jsonb_typeof(seller_update_shop.patch -> 'name') <> 'string'
      or char_length(btrim(seller_update_shop.patch ->> 'name')) not between 1 and 60
    )
  then
    raise exception using message = 'validation_failed';
  end if;

  if seller_update_shop.patch ? 'color'
    and (
      jsonb_typeof(seller_update_shop.patch -> 'color') <> 'string'
      or seller_update_shop.patch ->> 'color' !~ '^#[0-9A-Fa-f]{6}$'
    )
  then
    raise exception using message = 'validation_failed';
  end if;

  if seller_update_shop.patch ? 'logo'
    and seller_update_shop.patch -> 'logo' <> 'null'::jsonb
    and (
      jsonb_typeof(seller_update_shop.patch -> 'logo') <> 'string'
      or seller_update_shop.patch ->> 'logo' not like 'data:image/%'
      or octet_length(seller_update_shop.patch ->> 'logo') > 153600
    )
  then
    raise exception using message = 'validation_failed';
  end if;

  if seller_update_shop.patch ? 'whatsapp' then
    if jsonb_typeof(seller_update_shop.patch -> 'whatsapp') <> 'string'
      or char_length(seller_update_shop.patch ->> 'whatsapp') > 32
    then
      raise exception using message = 'validation_failed';
    end if;
    v_phone := public._norm_phone(seller_update_shop.patch ->> 'whatsapp');
    v_whatsapp := '92' || substring(v_phone from 2);
  end if;

  if seller_update_shop.patch ? 'payment'
    and seller_update_shop.patch -> 'payment' <> 'null'::jsonb
    and not public._valid_payment(seller_update_shop.patch -> 'payment')
  then
    raise exception using message = 'validation_failed';
  end if;

  if seller_update_shop.patch ? 'language'
    and (
      jsonb_typeof(seller_update_shop.patch -> 'language') <> 'string'
      or seller_update_shop.patch ->> 'language' not in ('en', 'ur')
    )
  then
    raise exception using message = 'validation_failed';
  end if;

  if seller_update_shop.patch ? 'default_expiry_hours' then
    if jsonb_typeof(seller_update_shop.patch -> 'default_expiry_hours') <> 'number'
      or seller_update_shop.patch ->> 'default_expiry_hours' !~ '^[0-9]+$'
      or char_length(seller_update_shop.patch ->> 'default_expiry_hours') > 3
    then
      raise exception using message = 'validation_failed';
    end if;
    v_expiry := (seller_update_shop.patch ->> 'default_expiry_hours')::integer;
    if v_expiry not between 1 and 720 then
      raise exception using message = 'validation_failed';
    end if;
  end if;

  if seller_update_shop.patch ? 'pay_cod'
    and jsonb_typeof(seller_update_shop.patch -> 'pay_cod') <> 'boolean'
  then
    raise exception using message = 'validation_failed';
  end if;
  if seller_update_shop.patch ? 'pay_advance'
    and jsonb_typeof(seller_update_shop.patch -> 'pay_advance') <> 'boolean'
  then
    raise exception using message = 'validation_failed';
  end if;
  if seller_update_shop.patch ? 'advance_percent' then
    if jsonb_typeof(seller_update_shop.patch -> 'advance_percent') <> 'number'
      or seller_update_shop.patch ->> 'advance_percent' !~ '^[0-9]{2,3}$'
      or (seller_update_shop.patch ->> 'advance_percent')::integer not between 10 and 100
    then
      raise exception using message = 'validation_failed';
    end if;
  end if;

  v_payment := case
    when seller_update_shop.patch -> 'payment' = 'null'::jsonb then '{}'::jsonb
    else seller_update_shop.patch -> 'payment'
  end;

  update public.shops as s
    set name = case when seller_update_shop.patch ? 'name' then btrim(seller_update_shop.patch ->> 'name') else s.name end,
        color = case when seller_update_shop.patch ? 'color' then seller_update_shop.patch ->> 'color' else s.color end,
        logo = case when seller_update_shop.patch ? 'logo' then seller_update_shop.patch ->> 'logo' else s.logo end,
        whatsapp = case when seller_update_shop.patch ? 'whatsapp' then v_whatsapp else s.whatsapp end,
        payment = case when seller_update_shop.patch ? 'payment' then v_payment else s.payment end,
        language = case when seller_update_shop.patch ? 'language' then seller_update_shop.patch ->> 'language' else s.language end,
        default_expiry_hours = case
          when seller_update_shop.patch ? 'default_expiry_hours' then v_expiry
          else s.default_expiry_hours
        end,
        pay_cod = case when seller_update_shop.patch ? 'pay_cod' then (seller_update_shop.patch ->> 'pay_cod')::boolean else s.pay_cod end,
        pay_advance = case when seller_update_shop.patch ? 'pay_advance' then (seller_update_shop.patch ->> 'pay_advance')::boolean else s.pay_advance end,
        advance_percent = case when seller_update_shop.patch ? 'advance_percent' then (seller_update_shop.patch ->> 'advance_percent')::integer else s.advance_percent end
    where s.id = v_shop_id
    returning s.* into v_shop;

  if not found then
    raise exception using message = 'invalid_secret';
  end if;

  return jsonb_build_object(
    'id', v_shop.id,
      'signal_key', v_shop.signal_key,
    'name', v_shop.name,
    'color', v_shop.color,
    'logo', v_shop.logo,
    'whatsapp', v_shop.whatsapp,
    'payment', v_shop.payment,
    'language', v_shop.language,
    'default_expiry_hours', v_shop.default_expiry_hours,
    'pay_cod', v_shop.pay_cod,
    'pay_advance', v_shop.pay_advance,
    'advance_percent', v_shop.advance_percent,
    'has_pin', v_shop.pin_hash is not null,
    'is_demo', v_shop.is_demo,
    'created_at', v_shop.created_at
  );
end;
$$;

create or replace function public.seller_reset_secret(secret text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_secret text;
begin
  v_shop_id := public._shop_from_secret(seller_reset_secret.secret);

  v_secret := encode(gen_random_bytes(18), 'hex');

  update public.shop_secrets as ss
    set secret_hash = encode(digest(v_secret, 'sha256'), 'hex')
    where ss.shop_id = v_shop_id;

  if not found then
    raise exception using message = 'invalid_secret';
  end if;

  return jsonb_build_object('secret', v_secret);
end;
$$;

create or replace function public.seller_set_pin(secret text, pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
begin
  v_shop_id := public._shop_from_secret(seller_set_pin.secret);

  if seller_set_pin.pin is not null
    and (char_length(seller_set_pin.pin) not between 4 and 8 or seller_set_pin.pin !~ '^[0-9]{4,8}$')
  then
    raise exception using message = 'validation_failed';
  end if;

  update public.shops as s
    set pin_hash = case
      when seller_set_pin.pin is null then null
      else crypt(seller_set_pin.pin, gen_salt('bf'))
    end
    where s.id = v_shop_id;

  if not found then
    raise exception using message = 'invalid_secret';
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

comment on function public.seller_set_pin(text, text) is
  'The PIN is a convenience lock for a shared phone, not the security boundary.';

create or replace function public.seller_verify_pin(secret text, pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_pin_hash text;
begin
  v_shop_id := public._shop_from_secret(seller_verify_pin.secret);

  if seller_verify_pin.pin is null
    or char_length(seller_verify_pin.pin) not between 4 and 8
    or seller_verify_pin.pin !~ '^[0-9]{4,8}$'
  then
    raise exception using message = 'validation_failed';
  end if;

  select s.pin_hash
    into v_pin_hash
    from public.shops as s
    where s.id = v_shop_id;

  if not found then
    raise exception using message = 'invalid_secret';
  end if;

  if v_pin_hash is null then
    raise exception using message = 'not_allowed';
  end if;

  if crypt(seller_verify_pin.pin, v_pin_hash) <> v_pin_hash then
    raise exception using message = 'pin_wrong';
  end if;

  return true;
end;
$$;

create or replace function public.seller_delete_shop(secret text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
begin
  v_shop_id := public._shop_from_secret(seller_delete_shop.secret);
  delete from public.shops as s where s.id = v_shop_id;

  if not found then
    raise exception using message = 'invalid_secret';
  end if;

  return jsonb_build_object('deleted', true);
end;
$$;

create or replace function public.seller_create_order(
  secret text,
  items jsonb,
  delivery_fee integer,
  discount integer,
  expiry_hours integer default null,
  customer_phone text default null,
  lang text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_shop_language text;
  v_expiry_hours integer;
  v_customer_phone text;
  v_lang text;
  v_subtotal bigint := 0;
  v_total bigint;
  v_order_id uuid := gen_random_uuid();
  v_code text;
  v_item jsonb;
  v_name text;
  v_option text;
  v_quantity integer;
  v_unit_price integer;
  v_position integer := 0;
begin
  v_shop_id := public._shop_from_secret(seller_create_order.secret);

  if seller_create_order.delivery_fee is null or seller_create_order.delivery_fee < 0
    or seller_create_order.discount is null or seller_create_order.discount < 0
    or seller_create_order.items is null
  then
    raise exception using message = 'validation_failed';
  end if;

  if jsonb_typeof(seller_create_order.items) is distinct from 'array' then
    raise exception using message = 'validation_failed';
  end if;

  if jsonb_array_length(seller_create_order.items) not between 1 and 100 then
    raise exception using message = 'validation_failed';
  end if;

  select s.language, s.default_expiry_hours
    into v_shop_language, v_expiry_hours
    from public.shops as s
    where s.id = v_shop_id;

  if not found then
    raise exception using message = 'invalid_secret';
  end if;

  if seller_create_order.expiry_hours is not null then
    if seller_create_order.expiry_hours not between 1 and 720 then
      raise exception using message = 'validation_failed';
    end if;
    v_expiry_hours := seller_create_order.expiry_hours;
  end if;

  v_lang := coalesce(seller_create_order.lang, v_shop_language);
  if v_lang not in ('en', 'ur') then
    raise exception using message = 'validation_failed';
  end if;

  if seller_create_order.customer_phone is not null then
    if char_length(seller_create_order.customer_phone) > 32 then
      raise exception using message = 'validation_failed';
    end if;
    v_customer_phone := public._norm_phone(seller_create_order.customer_phone);
  end if;

  for v_item in select value from jsonb_array_elements(seller_create_order.items)
  loop
    if jsonb_typeof(v_item) is distinct from 'object' then
      raise exception using message = 'validation_failed';
    end if;

    if exists (
      select 1
      from jsonb_object_keys(v_item) as item_keys(key)
      where item_keys.key not in ('name', 'option', 'quantity', 'unit_price')
    )
      or jsonb_typeof(v_item -> 'name') is distinct from 'string'
      or char_length(btrim(v_item ->> 'name')) not between 1 and 80
      or jsonb_typeof(v_item -> 'quantity') is distinct from 'number'
      or v_item ->> 'quantity' !~ '^[0-9]{1,3}$'
      or jsonb_typeof(v_item -> 'unit_price') is distinct from 'number'
      or v_item ->> 'unit_price' !~ '^[0-9]{1,8}$'
    then
      raise exception using message = 'validation_failed';
    end if;

    v_quantity := (v_item ->> 'quantity')::integer;
    v_unit_price := (v_item ->> 'unit_price')::integer;

    if v_quantity not between 1 and 999
      or v_unit_price not between 0 and 10000000
    then
      raise exception using message = 'validation_failed';
    end if;

    if v_item ? 'option' and v_item -> 'option' <> 'null'::jsonb
      and (
        jsonb_typeof(v_item -> 'option') <> 'string'
        or char_length(v_item ->> 'option') > 40
      )
    then
      raise exception using message = 'validation_failed';
    end if;

    v_subtotal := v_subtotal + (v_quantity::bigint * v_unit_price::bigint);
    if v_subtotal > 2147483647 then
      raise exception using message = 'validation_failed';
    end if;
  end loop;

  v_total := v_subtotal + seller_create_order.delivery_fee::bigint - seller_create_order.discount::bigint;
  if v_total < 0 or v_total > 2147483647 then
    raise exception using message = 'validation_failed';
  end if;

  v_code := public._gen_code();

  insert into public.orders (
    id,
    code,
    shop_id,
    status,
    lang,
    customer_phone,
    subtotal,
    delivery_fee,
    discount,
    total,
    expires_at
  )
  values (
    v_order_id,
    v_code,
    v_shop_id,
    'waiting',
    v_lang,
    v_customer_phone,
    v_subtotal::integer,
    seller_create_order.delivery_fee,
    seller_create_order.discount,
    v_total::integer,
    now() + make_interval(hours => v_expiry_hours)
  );

  for v_item in select value from jsonb_array_elements(seller_create_order.items)
  loop
    v_name := btrim(v_item ->> 'name');
    v_option := case
      when v_item -> 'option' is null or v_item -> 'option' = 'null'::jsonb then null
      else v_item ->> 'option'
    end;
    v_quantity := (v_item ->> 'quantity')::integer;
    v_unit_price := (v_item ->> 'unit_price')::integer;

    insert into public.order_items (
      order_id,
      position,
      name,
      option,
      quantity,
      unit_price
    )
    values (
      v_order_id,
      v_position,
      v_name,
      v_option,
      v_quantity,
      v_unit_price
    );

    v_position := v_position + 1;
  end loop;

  insert into public.order_events (order_id, status, actor)
  values (v_order_id, 'waiting', 'seller');
  perform public._bump(v_order_id, v_shop_id);

  return jsonb_build_object('order_id', v_order_id, 'code', v_code);
end;
$$;

create or replace function public.seller_list_orders(
  secret text,
  search text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_orders jsonb;
begin
  v_shop_id := public._shop_from_secret(seller_list_orders.secret);
  perform public._expire_stale(v_shop_id, null);

  if seller_list_orders.search is not null and char_length(seller_list_orders.search) > 200 then
    raise exception using message = 'validation_failed';
  end if;

  select coalesce(jsonb_agg(result.order_json order by result.created_at desc), '[]'::jsonb)
    into v_orders
    from (
      select
        o.created_at,
        jsonb_build_object(
          'id', o.id,
          'code', o.code,
          'status', o.status,
          'lang', o.lang,
          'customer_name', o.customer_name,
          'customer_phone', o.customer_phone,
          'city', o.city,
          'area', o.area,
          'total', o.total,
          'payment_method', o.payment_method,
          'advance_due', o.advance_due,
          'accepted_at', o.seller_accepted_at,
          'has_screenshot', o.payment_screenshot is not null,
          'expires_at', o.expires_at,
          'confirmed_at', o.confirmed_at,
          'created_at', o.created_at,
          'updated_at', o.updated_at,
          'items', (
            select coalesce(
              jsonb_agg(
                jsonb_build_object(
                  'id', i.id,
                  'position', i.position,
                  'name', i.name,
                  'option', i.option,
                  'quantity', i.quantity,
                  'unit_price', i.unit_price
                )
                order by i.position
              ),
              '[]'::jsonb
            )
            from public.order_items as i
            where i.order_id = o.id
          ),
          'repeat_count', case
            when o.customer_phone is null then 0
            else (
              select count(*)::integer
              from public.orders as other_order
              where other_order.shop_id = o.shop_id
                and other_order.customer_phone = o.customer_phone
                and other_order.id <> o.id
                and other_order.status <> 'cancelled'
            )
          end
        ) as order_json
      from public.orders as o
      where o.shop_id = v_shop_id
        and (
          seller_list_orders.search is null
          or btrim(seller_list_orders.search) = ''
          or o.code ilike '%' || seller_list_orders.search || '%'
          or coalesce(o.customer_name, '') ilike '%' || seller_list_orders.search || '%'
          or coalesce(o.customer_phone, '') ilike '%' || seller_list_orders.search || '%'
          or coalesce(o.city, '') ilike '%' || seller_list_orders.search || '%'
          or coalesce(o.area, '') ilike '%' || seller_list_orders.search || '%'
          or exists (
            select 1
            from public.order_items as search_item
            where search_item.order_id = o.id
              and search_item.name ilike '%' || seller_list_orders.search || '%'
          )
        )
    ) as result;

  return v_orders;
end;
$$;

create or replace function public.seller_get_order(secret text, order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_order public.orders%rowtype;
  v_items jsonb;
  v_events jsonb;
  v_private_note text;
  v_rider_token text;
begin
  v_shop_id := public._shop_from_secret(seller_get_order.secret);
  perform public._expire_stale(v_shop_id, null);

  select o.*
    into v_order
    from public.orders as o
    where o.id = seller_get_order.order_id
      and o.shop_id = v_shop_id;

  if not found then
    raise exception using message = 'order_not_found';
  end if;

  select coalesce(jsonb_agg(to_jsonb(i) order by i.position), '[]'::jsonb)
    into v_items
    from public.order_items as i
    where i.order_id = seller_get_order.order_id;

  select coalesce(
    jsonb_agg(to_jsonb(e) order by e.created_at, e.id),
    '[]'::jsonb
  )
    into v_events
    from public.order_events as e
    where e.order_id = seller_get_order.order_id;

  select n.note
    into v_private_note
    from public.seller_customer_notes as n
    where n.shop_id = v_shop_id
      and n.phone = v_order.customer_phone;

  select rt.token
    into v_rider_token
    from public.rider_tokens as rt
    where rt.order_id = seller_get_order.order_id
      and rt.expires_at > now()
    order by rt.created_at desc
    limit 1;

  return to_jsonb(v_order) || jsonb_build_object(
    'items', v_items,
    'has_screenshot', v_order.payment_screenshot is not null,
    'events', v_events,
    'private_note', v_private_note,
    'rider_token', v_rider_token
  );
end;
$$;

create or replace function public.seller_update_status(
  secret text,
  order_id uuid,
  status text,
  note text default null,
  courier text default null,
  tracking_number text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
begin
  v_shop_id := public._shop_from_secret(seller_update_status.secret);

  if seller_update_status.order_id is null
    or seller_update_status.status is null
    or (seller_update_status.note is not null and char_length(seller_update_status.note) > 300)
    or (seller_update_status.courier is not null and char_length(seller_update_status.courier) > 100)
    or (seller_update_status.tracking_number is not null and char_length(seller_update_status.tracking_number) > 100)
  then
    raise exception using message = 'validation_failed';
  end if;

  perform public._expire_stale(v_shop_id, null);

  if not exists (
    select 1 from public.orders as o
    where o.id = seller_update_status.order_id and o.shop_id = v_shop_id
  ) then
    raise exception using message = 'order_not_found';
  end if;

  if seller_update_status.status = 'dispatched' and exists (
    select 1 from public.orders as o
    where o.id = seller_update_status.order_id
      and o.status = 'confirmed'
      and o.seller_accepted_at is null
  ) then
    raise exception using message = 'not_allowed';
  end if;

  perform public._apply_order_transition(
    seller_update_status.order_id,
    seller_update_status.status,
    'seller',
    seller_update_status.note,
    seller_update_status.courier,
    seller_update_status.tracking_number
  );

  return jsonb_build_object('order_id', seller_update_status.order_id, 'status', seller_update_status.status);
end;
$$;

create or replace function public.seller_accept_order(
  secret text,
  order_id uuid,
  note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_order public.orders%rowtype;
begin
  v_shop_id := public._shop_from_secret(seller_accept_order.secret);

  if seller_accept_order.order_id is null
    or (seller_accept_order.note is not null and char_length(seller_accept_order.note) > 300)
  then
    raise exception using message = 'validation_failed';
  end if;

  perform public._expire_stale(v_shop_id, null);

  select o.*
    into v_order
    from public.orders as o
    where o.id = seller_accept_order.order_id
      and o.shop_id = v_shop_id
    for update;

  if not found then
    raise exception using message = 'order_not_found';
  end if;

  if v_order.status <> 'confirmed' or v_order.seller_accepted_at is not null then
    raise exception using message = 'invalid_transition';
  end if;

  if v_order.payment_method = 'advance' and v_order.payment_screenshot is null then
    raise exception using message = 'not_allowed';
  end if;

  update public.orders as o
    set seller_accepted_at = now(),
        updated_at = now()
    where o.id = v_order.id;

  insert into public.order_events (order_id, status, actor, note)
  values (v_order.id, 'confirmed', 'seller', seller_accept_order.note);

  perform public._bump(v_order.id, v_shop_id);

  return jsonb_build_object('order_id', v_order.id, 'accepted', true);
end;
$$;

create or replace function public.seller_delete_order(secret text, order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
begin
  v_shop_id := public._shop_from_secret(seller_delete_order.secret);

  if seller_delete_order.order_id is null then
    raise exception using message = 'validation_failed';
  end if;

  delete from public.orders as o
    where o.id = seller_delete_order.order_id
      and o.shop_id = v_shop_id;

  if not found then
    raise exception using message = 'order_not_found';
  end if;

  return jsonb_build_object('deleted', true);
end;
$$;

create or replace function public.seller_today_stats(secret text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_day_start timestamptz;
  v_next_day timestamptz;
  v_orders_today bigint;
  v_confirmed_value bigint;
  v_pending_cod bigint;
begin
  v_shop_id := public._shop_from_secret(seller_today_stats.secret);
  perform public._expire_stale(v_shop_id, null);

  v_day_start := date_trunc('day', now() at time zone 'Asia/Karachi')
    at time zone 'Asia/Karachi';
  v_next_day := v_day_start + interval '1 day';

  select count(*)
    into v_orders_today
    from public.orders as o
    where o.shop_id = v_shop_id
      and o.created_at >= v_day_start
      and o.created_at < v_next_day;

  select coalesce(sum(o.total), 0)
    into v_confirmed_value
    from public.orders as o
    where o.shop_id = v_shop_id
      and o.confirmed_at >= v_day_start
      and o.confirmed_at < v_next_day;

  select coalesce(sum(o.total - o.advance_due), 0)
    into v_pending_cod
    from public.orders as o
    where o.shop_id = v_shop_id
      and o.payment_method in ('cod', 'advance')
      and o.status in ('confirmed', 'dispatched', 'unreachable');

  return jsonb_build_object(
    'orders_today', v_orders_today,
    'confirmed_value_today', v_confirmed_value,
    'pending_cod', v_pending_cod
  );
end;
$$;

create or replace function public.seller_set_customer_note(
  secret text,
  phone text,
  note text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_phone text;
begin
  v_shop_id := public._shop_from_secret(seller_set_customer_note.secret);

  if seller_set_customer_note.note is null
    or char_length(seller_set_customer_note.note) > 500
    or seller_set_customer_note.phone is null
    or char_length(seller_set_customer_note.phone) > 32
  then
    raise exception using message = 'validation_failed';
  end if;

  v_phone := public._norm_phone(seller_set_customer_note.phone);

  insert into public.seller_customer_notes (shop_id, phone, note, updated_at)
  values (v_shop_id, v_phone, seller_set_customer_note.note, now())
  on conflict on constraint seller_customer_notes_pkey do update
    set note = excluded.note,
        updated_at = excluded.updated_at;

  return jsonb_build_object('phone', v_phone, 'note', seller_set_customer_note.note);
end;
$$;

create or replace function public.seller_create_rider_link(secret text, order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop_id uuid;
  v_order public.orders%rowtype;
  v_token text;
begin
  v_shop_id := public._shop_from_secret(seller_create_rider_link.secret);

  if seller_create_rider_link.order_id is null then
    raise exception using message = 'validation_failed';
  end if;

  perform public._expire_stale(v_shop_id, null);

  select o.*
    into v_order
    from public.orders as o
    where o.id = seller_create_rider_link.order_id
      and o.shop_id = v_shop_id
    for update;

  if not found then
    raise exception using message = 'order_not_found';
  end if;

  select rt.token
    into v_token
    from public.rider_tokens as rt
    where rt.order_id = seller_create_rider_link.order_id
      and rt.expires_at > now()
    order by rt.created_at desc
    limit 1;

  if v_token is null then
    v_token := translate(encode(gen_random_bytes(18), 'base64'), '+/', '-_');
    insert into public.rider_tokens (token, order_id, expires_at)
    values (v_token, seller_create_rider_link.order_id, now() + interval '7 days');
  end if;

  perform public._bump(seller_create_rider_link.order_id, v_shop_id);
  return jsonb_build_object('token', v_token);
end;
$$;

create or replace function public.get_order_public(order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if get_order_public.order_id is null then
    raise exception using message = 'validation_failed';
  end if;

  perform public._expire_stale(null, get_order_public.order_id);
  return public._order_public_json(get_order_public.order_id);
end;
$$;

drop function if exists public.customer_confirm_order(uuid, text, text, text, text, text, text, numeric, numeric, text, text, boolean, text);

create or replace function public.customer_confirm_order(
  order_id uuid,
  name text,
  phone text,
  city text,
  area text,
  address text,
  landmark text,
  lat numeric,
  lng numeric,
  payment_method text,
  screenshot text,
  consented boolean,
  lang text,
  note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order public.orders%rowtype;
  v_phone text;
  v_shop public.shops%rowtype;
  v_advance_due integer := 0;
begin
  if customer_confirm_order.order_id is null
    or customer_confirm_order.name is null or char_length(btrim(customer_confirm_order.name)) not between 1 and 100
    or customer_confirm_order.phone is null
    or char_length(customer_confirm_order.phone) > 32
    or customer_confirm_order.city is null or char_length(btrim(customer_confirm_order.city)) not between 1 and 80
    or customer_confirm_order.area is null or char_length(btrim(customer_confirm_order.area)) not between 1 and 120
    or customer_confirm_order.address is null or char_length(btrim(customer_confirm_order.address)) not between 1 and 500
    or (customer_confirm_order.landmark is not null and char_length(customer_confirm_order.landmark) > 200)
    or (customer_confirm_order.note is not null and char_length(customer_confirm_order.note) > 300)
    or customer_confirm_order.payment_method is null
    or customer_confirm_order.payment_method not in ('cod', 'advance')
    or customer_confirm_order.consented is distinct from true
    or customer_confirm_order.lang is null
    or customer_confirm_order.lang not in ('en', 'ur')
    or (customer_confirm_order.lat is not null and customer_confirm_order.lat not between -90 and 90)
    or (customer_confirm_order.lng is not null and customer_confirm_order.lng not between -180 and 180)
    or (
      customer_confirm_order.screenshot is not null
      and (
        customer_confirm_order.screenshot not like 'data:image/%'
        or char_length(customer_confirm_order.screenshot) > 700000
      )
    )
  then
    raise exception using message = 'validation_failed';
  end if;

  v_phone := public._norm_phone(customer_confirm_order.phone);
  perform public._expire_stale(null, customer_confirm_order.order_id);

  select o.*
    into v_order
    from public.orders as o
    where o.id = customer_confirm_order.order_id
    for update;

  if not found then
    raise exception using message = 'order_not_found';
  end if;

  if v_order.status = 'expired' or v_order.expires_at <= now() then
    raise exception using message = 'order_expired';
  end if;

  if v_order.status <> 'waiting' then
    raise exception using message = 'invalid_transition';
  end if;

  select s.* into v_shop from public.shops as s where s.id = v_order.shop_id;

  if (customer_confirm_order.payment_method = 'cod' and not v_shop.pay_cod)
    or (customer_confirm_order.payment_method = 'advance' and not v_shop.pay_advance)
    or (customer_confirm_order.payment_method = 'advance' and customer_confirm_order.screenshot is null)
  then
    raise exception using message = 'validation_failed';
  end if;

  if customer_confirm_order.payment_method = 'advance' then
    v_advance_due := least(v_order.total, ceil(v_order.total * v_shop.advance_percent / 100.0)::integer);
  end if;

  update public.orders as o
    set customer_name = btrim(customer_confirm_order.name),
        customer_phone = v_phone,
        city = btrim(customer_confirm_order.city),
        area = btrim(customer_confirm_order.area),
        address = btrim(customer_confirm_order.address),
        landmark = nullif(btrim(coalesce(customer_confirm_order.landmark, '')), ''),
        lat = customer_confirm_order.lat,
        lng = customer_confirm_order.lng,
        payment_method = customer_confirm_order.payment_method,
        advance_due = v_advance_due,
        customer_note = nullif(btrim(coalesce(customer_confirm_order.note, '')), ''),
        payment_screenshot = customer_confirm_order.screenshot,
        consented = true,
        lang = customer_confirm_order.lang
    where o.id = customer_confirm_order.order_id;

  perform public._apply_order_transition(
    customer_confirm_order.order_id,
    'confirmed',
    'customer',
    null,
    null,
    null
  );

  return public._order_public_json(customer_confirm_order.order_id);
end;
$$;

create or replace function public.customer_cancel_order(
  order_id uuid,
  note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order public.orders%rowtype;
begin
  if customer_cancel_order.order_id is null or (customer_cancel_order.note is not null and char_length(customer_cancel_order.note) > 300) then
    raise exception using message = 'validation_failed';
  end if;

  perform public._expire_stale(null, customer_cancel_order.order_id);

  select o.*
    into v_order
    from public.orders as o
    where o.id = customer_cancel_order.order_id
    for update;

  if not found then
    raise exception using message = 'order_not_found';
  end if;

  if v_order.status = 'expired' or v_order.expires_at <= now() then
    raise exception using message = 'order_expired';
  end if;

  perform public._apply_order_transition(
    customer_cancel_order.order_id,
    'cancelled',
    'customer',
    customer_cancel_order.note,
    null,
    null
  );

  return public._order_public_json(customer_cancel_order.order_id);
end;
$$;

create or replace function public.rider_get_order(token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order_id uuid;
  v_order public.orders%rowtype;
  v_shop_name text;
begin
  if rider_get_order.token is null or rider_get_order.token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception using message = 'rider_link_invalid';
  end if;

  select rt.order_id
    into v_order_id
    from public.rider_tokens as rt
    where rt.token = rider_get_order.token
      and rt.expires_at > now();

  if not found then
    raise exception using message = 'rider_link_invalid';
  end if;

  perform public._expire_stale(null, v_order_id);

  select o.*
    into v_order
    from public.orders as o
    where o.id = v_order_id;

  if not found then
    raise exception using message = 'rider_link_invalid';
  end if;

  select s.name
    into v_shop_name
    from public.shops as s
    where s.id = v_order.shop_id;

  return jsonb_build_object(
    'code', v_order.code,
    'status', v_order.status,
    'customer_name', v_order.customer_name,
    'customer_phone', v_order.customer_phone,
    'city', v_order.city,
    'area', v_order.area,
    'address', v_order.address,
    'landmark', v_order.landmark,
    'lat', v_order.lat,
    'lng', v_order.lng,
    'payment_method', v_order.payment_method,
    'cod_amount', case when v_order.payment_method in ('cod', 'advance') then v_order.total - v_order.advance_due else 0 end,
    'customer_note', v_order.customer_note,
    'shop_name', v_shop_name
  );
end;
$$;

create or replace function public.rider_set_outcome(
  token text,
  outcome text,
  note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order_id uuid;
begin
  if rider_set_outcome.token is null or rider_set_outcome.token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception using message = 'rider_link_invalid';
  end if;

  if rider_set_outcome.outcome is null
    or rider_set_outcome.outcome not in ('delivered', 'unreachable', 'refused')
    or (rider_set_outcome.note is not null and char_length(rider_set_outcome.note) > 300)
  then
    raise exception using message = 'validation_failed';
  end if;

  select rt.order_id
    into v_order_id
    from public.rider_tokens as rt
    where rt.token = rider_set_outcome.token
      and rt.expires_at > now();

  if not found then
    raise exception using message = 'rider_link_invalid';
  end if;

  perform public._expire_stale(null, v_order_id);
  perform public._apply_order_transition(
    v_order_id,
    rider_set_outcome.outcome,
    'rider',
    rider_set_outcome.note,
    null,
    null
  );

  return jsonb_build_object('order_id', v_order_id, 'status', rider_set_outcome.outcome);
end;
$$;

create or replace function public.demo_create_session()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_secret text;
  v_shop_id uuid;
  v_order_id uuid;
  v_waiting_order_id uuid;
  v_code text;
  v_order_number integer := 0;
  v_sample record;
  v_item record;
  v_samples jsonb := jsonb_build_array(
    jsonb_build_object(
      'customer_name', 'Ayesha Khan',
      'customer_phone', '03001234567',
      'city', 'Lahore',
      'area', 'Gulberg III',
      'address', 'House 18, Main Boulevard',
      'status', 'waiting',
      'payment_method', null,
      'subtotal', 2650,
      'delivery_fee', 250,
      'discount', 0,
      'total', 2900,
      'items', jsonb_build_array(
        jsonb_build_object('name', 'Printed kurti', 'option', 'M', 'quantity', 1, 'unit_price', 1750),
        jsonb_build_object('name', 'Chiffon dupatta', 'option', null, 'quantity', 1, 'unit_price', 900)
      )
    ),
    jsonb_build_object(
      'customer_name', 'Hira Ahmed',
      'customer_phone', '03011234567',
      'city', 'Karachi',
      'area', 'Bahadurabad',
      'address', 'Flat 5, Block 3',
      'status', 'confirmed',
      'payment_method', 'cod',
      'subtotal', 4800,
      'delivery_fee', 250,
      'discount', 0,
      'total', 5050,
      'items', jsonb_build_array(
        jsonb_build_object('name', 'Embroidered suit', 'option', 'L', 'quantity', 1, 'unit_price', 4800)
      )
    ),
    jsonb_build_object(
      'customer_name', 'Mahnoor Ali',
      'customer_phone', '03021234567',
      'city', 'Islamabad',
      'area', 'F-7/3',
      'address', 'Street 12, House 9',
      'status', 'dispatched',
      'payment_method', 'cod',
      'subtotal', 6200,
      'delivery_fee', 300,
      'discount', 0,
      'total', 6500,
      'courier', 'TCS',
      'tracking_number', 'TCS 7788123456',
      'items', jsonb_build_array(
        jsonb_build_object('name', 'Lawn 3-piece suit', 'option', 'Unstitched', 'quantity', 1, 'unit_price', 6200)
      )
    ),
    jsonb_build_object(
      'customer_name', 'Sara Iqbal',
      'customer_phone', '03031234567',
      'city', 'Lahore',
      'area', 'Johar Town',
      'address', 'House 42, Block H',
      'status', 'delivered',
      'payment_method', 'advance',
      'subtotal', 4200,
      'delivery_fee', 250,
      'discount', 200,
      'total', 4250,
      'items', jsonb_build_array(
        jsonb_build_object('name', 'Lawn 2-piece set', 'option', 'S', 'quantity', 1, 'unit_price', 4200)
      )
    ),
    jsonb_build_object(
      'customer_name', 'Nimra Raza',
      'customer_phone', '03041234567',
      'city', 'Rawalpindi',
      'area', 'Satellite Town',
      'address', 'House 7, Commercial Market',
      'status', 'cancelled',
      'payment_method', null,
      'subtotal', 1800,
      'delivery_fee', 200,
      'discount', 0,
      'total', 2000,
      'items', jsonb_build_array(
        jsonb_build_object('name', 'Winter shawl', 'option', 'Maroon', 'quantity', 1, 'unit_price', 1800)
      )
    )
  );
begin
  delete from public.shops as s
    where s.is_demo
      and s.created_at < now() - interval '24 hours';

  delete from public.orders as o
    where o.created_at < now() - interval '90 days';

  delete from public.signals as sg
    where sg.bumped_at < now() - interval '90 days';

  v_secret := encode(gen_random_bytes(18), 'hex');

  insert into public.shops (
    name,
    color,
    whatsapp,
    payment,
    language,
    default_expiry_hours,
    is_demo,
    pay_cod,
    pay_advance,
    advance_percent
  )
  values (
    'Zara''s Closet',
    '#17624A',
    '923001234567',
    '{}'::jsonb,
    'en',
    48,
    true,
    true,
    true,
    50
  )
  returning id into v_shop_id;

  insert into public.shop_secrets (shop_id, secret_hash)
  values (v_shop_id, encode(digest(v_secret, 'sha256'), 'hex'));

  for v_sample in select value from jsonb_array_elements(v_samples)
  loop
    v_order_number := v_order_number + 1;
    v_order_id := gen_random_uuid();
    v_code := public._gen_code();

    insert into public.orders (
      id,
      code,
      shop_id,
      status,
      lang,
      customer_name,
      customer_phone,
      city,
      area,
      address,
      payment_method,
      advance_due,
      subtotal,
      delivery_fee,
      discount,
      total,
      expires_at
    )
    values (
      v_order_id,
      v_code,
      v_shop_id,
      'waiting',
      'en',
      v_sample.value ->> 'customer_name',
      public._norm_phone(v_sample.value ->> 'customer_phone'),
      v_sample.value ->> 'city',
      v_sample.value ->> 'area',
      v_sample.value ->> 'address',
      v_sample.value ->> 'payment_method',
      case when v_sample.value ->> 'payment_method' = 'advance'
        then ceil((v_sample.value ->> 'total')::integer / 2.0)::integer else 0 end,
      (v_sample.value ->> 'subtotal')::integer,
      (v_sample.value ->> 'delivery_fee')::integer,
      (v_sample.value ->> 'discount')::integer,
      (v_sample.value ->> 'total')::integer,
      now() + interval '48 hours'
    );

    for v_item in
      select value, ordinality
      from jsonb_array_elements(v_sample.value -> 'items') with ordinality
    loop
      insert into public.order_items (
        order_id,
        position,
        name,
        option,
        quantity,
        unit_price
      )
      values (
        v_order_id,
        (v_item.ordinality - 1)::integer,
        v_item.value ->> 'name',
        v_item.value ->> 'option',
        (v_item.value ->> 'quantity')::integer,
        (v_item.value ->> 'unit_price')::integer
      );
    end loop;

    insert into public.order_events (order_id, status, actor)
    values (v_order_id, 'waiting', 'seller');
    perform public._bump(v_order_id, v_shop_id);

    if v_order_number = 1 then
      v_waiting_order_id := v_order_id;
    elsif v_order_number = 2 then
      perform public._apply_order_transition(v_order_id, 'confirmed', 'customer');
    elsif v_order_number = 3 then
      perform public._apply_order_transition(v_order_id, 'confirmed', 'customer');
      perform public._apply_order_transition(
        v_order_id,
        'dispatched',
        'seller',
        'Collected by courier',
        'TCS',
        'TCS 7788123456'
      );
    elsif v_order_number = 4 then
      perform public._apply_order_transition(v_order_id, 'confirmed', 'customer');
      perform public._apply_order_transition(v_order_id, 'dispatched', 'seller');
      perform public._apply_order_transition(v_order_id, 'delivered', 'rider');
    else
      perform public._apply_order_transition(v_order_id, 'cancelled', 'seller');
    end if;

    if v_order_number in (3, 4) then
      update public.orders as o
        set seller_accepted_at = now()
        where o.id = v_order_id;
    end if;
  end loop;

  return jsonb_build_object(
    'secret', v_secret,
    'waiting_order_id', v_waiting_order_id
  );
end;
$$;

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.create_shop(text, text, text, text, jsonb, text, integer, boolean, boolean, integer)
  to anon, authenticated;
grant execute on function public.seller_get_shop(text)
  to anon, authenticated;
grant execute on function public.seller_update_shop(text, jsonb)
  to anon, authenticated;
grant execute on function public.seller_reset_secret(text)
  to anon, authenticated;
grant execute on function public.seller_set_pin(text, text)
  to anon, authenticated;
grant execute on function public.seller_verify_pin(text, text)
  to anon, authenticated;
grant execute on function public.seller_delete_shop(text)
  to anon, authenticated;
grant execute on function public.seller_create_order(text, jsonb, integer, integer, integer, text, text)
  to anon, authenticated;
grant execute on function public.seller_list_orders(text, text)
  to anon, authenticated;
grant execute on function public.seller_get_order(text, uuid)
  to anon, authenticated;
grant execute on function public.seller_update_status(text, uuid, text, text, text, text)
  to anon, authenticated;
grant execute on function public.seller_accept_order(text, uuid, text)
  to anon, authenticated;
grant execute on function public.seller_delete_order(text, uuid)
  to anon, authenticated;
grant execute on function public.seller_today_stats(text)
  to anon, authenticated;
grant execute on function public.seller_set_customer_note(text, text, text)
  to anon, authenticated;
grant execute on function public.seller_create_rider_link(text, uuid)
  to anon, authenticated;
grant execute on function public.get_order_public(uuid)
  to anon, authenticated;
grant execute on function public.customer_confirm_order(uuid, text, text, text, text, text, text, numeric, numeric, text, text, boolean, text, text)
  to anon, authenticated;
grant execute on function public.customer_cancel_order(uuid, text)
  to anon, authenticated;
grant execute on function public.rider_get_order(text)
  to anon, authenticated;
grant execute on function public.rider_set_outcome(text, text, text)
  to anon, authenticated;
grant execute on function public.demo_create_session()
  to anon, authenticated;