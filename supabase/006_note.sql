-- 006: optional delivery note from the customer ("call before arriving", "after 5 pm").
-- Run AFTER 001-005, then re-run 002_rpcs.sql. Idempotent.
alter table public.orders add column if not exists customer_note text null;
alter table public.orders drop constraint if exists orders_customer_note_chk;
alter table public.orders add constraint orders_customer_note_chk
  check (customer_note is null or char_length(customer_note) <= 300);