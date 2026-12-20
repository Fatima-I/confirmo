-- 005: seller must accept every confirmed order (and verify the payment proof on advance orders)
-- before it can be dispatched. Run AFTER 001-004, then re-run 002_rpcs.sql. Idempotent.

alter table public.orders add column if not exists seller_accepted_at timestamptz null;

-- orders that are already past the confirmed stage count as accepted
update public.orders
   set seller_accepted_at = coalesce(confirmed_at, updated_at, now())
 where seller_accepted_at is null
   and status in ('dispatched', 'delivered', 'unreachable', 'refused');
