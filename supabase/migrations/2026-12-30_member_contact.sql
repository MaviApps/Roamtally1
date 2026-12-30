-- RoamTally: mobile number + email for trip members (Add Traveler form).
-- Safe to run more than once. Supabase → SQL Editor → New query → paste → Run.
alter table public.trip_members add column if not exists phone text;
alter table public.trip_members add column if not exists email text;

alter table public.trip_members drop constraint if exists trip_members_phone_format;
alter table public.trip_members add constraint trip_members_phone_format
  check (phone is null or phone ~ '^\+?[0-9]{10,15}$');

alter table public.trip_members drop constraint if exists trip_members_email_format;
alter table public.trip_members add constraint trip_members_email_format
  check (email is null or (char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'));
