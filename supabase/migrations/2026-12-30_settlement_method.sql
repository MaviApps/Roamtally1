-- RoamTally: record HOW a settlement was paid (cash or online) + optional reference.
-- Safe to run more than once. Supabase → SQL Editor → New query → paste → Run.
alter table public.expenses add column if not exists payment_method text;
alter table public.expenses add column if not exists payment_ref text;

alter table public.expenses drop constraint if exists expenses_payment_method_check;
alter table public.expenses add constraint expenses_payment_method_check
  check (payment_method is null or payment_method in ('cash', 'upi', 'card', 'bank_transfer', 'other_online'));

alter table public.expenses drop constraint if exists expenses_payment_ref_len;
alter table public.expenses add constraint expenses_payment_ref_len
  check (payment_ref is null or char_length(payment_ref) <= 80);
