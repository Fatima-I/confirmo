-- 004: seller-defined payment terms (COD / full advance / partial advance) + amount due now.
-- Run AFTER 001-003, then re-run 002_rpcs.sql (it contains the updated functions). Idempotent.

alter table public.shops add column if not exists pay_cod boolean not null default true;
alter table public.shops add column if not exists pay_advance boolean not null default false;
alter table public.shops add column if not exists advance_percent integer not null default 100;

alter table public.shops drop constraint if exists shops_advance_percent_chk;
alter table public.shops add constraint shops_advance_percent_chk check (advance_percent between 10 and 100);
alter table public.shops drop constraint if exists shops_pay_some_chk;
alter table public.shops add constraint shops_pay_some_chk check (pay_cod or pay_advance);

alter table public.orders add column if not exists advance_due integer not null default 0;
alter table public.orders drop constraint if exists orders_advance_due_chk;
alter table public.orders add constraint orders_advance_due_chk check (advance_due >= 0 and advance_due <= total);