-- RoamTally: Join a trip with its code + live team location sharing.
-- Safe to run more than once. Run it in Supabase → SQL Editor → New query → Run.

-- 1) Link a trip member row to a real signed-in user (companions added by name stay null).
alter table public.trip_members add column if not exists user_id uuid references auth.users(id) on delete set null;
create unique index if not exists uq_trip_members_trip_user
  on public.trip_members (trip_id, user_id) where user_id is not null;

-- Link existing organizer rows to the trip owner (trips created before this update).
update public.trip_members tm
   set user_id = t.owner_id
  from public.trips t
 where tm.trip_id = t.trip_id
   and tm.role = 'organizer'
   and tm.user_id is null
   and not exists (select 1 from public.trip_members x where x.trip_id = t.trip_id and x.user_id = t.owner_id);

-- 2) Join a trip with its join code. Runs with owner rights so a user who is not yet a
--    member can find the trip, but it only ever adds the CALLER (auth.uid()) to it.
create or replace function public.join_trip_by_code(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips%rowtype;
  v_name text;
  v_mascot text;
begin
  if v_uid is null then
    raise exception 'Please sign in first.';
  end if;

  select * into v_trip from public.trips
  where upper(join_code) = upper(trim(p_code))
  limit 1;

  if not found then
    raise exception 'No trip found for that code.';
  end if;

  if v_uid = any(v_trip.member_ids) then
    return v_trip.trip_id; -- already a member
  end if;

  if coalesce(array_length(v_trip.member_ids, 1), 0) >= 5 then
    raise exception 'This trip already has 5 members.';
  end if;

  select coalesce(nullif(display_name, ''), 'Traveler'), coalesce(mascot_id, 'mavi-pelican')
    into v_name, v_mascot
  from public.profiles where uid = v_uid;

  update public.trips
     set member_ids = array_append(member_ids, v_uid),
         updated_at = now()
   where trip_id = v_trip.trip_id;

  insert into public.trip_members (member_id, trip_id, user_id, display_name, mascot_id, role, budget_limit)
  values (
    'mem_' || replace(gen_random_uuid()::text, '-', ''),
    v_trip.trip_id, v_uid, left(coalesce(v_name, 'Traveler'), 80), coalesce(v_mascot, 'mavi-pelican'), 'traveler', 0
  )
  on conflict do nothing;

  return v_trip.trip_id;
end;
$$;

revoke all on function public.join_trip_by_code(text) from public;
grant execute on function public.join_trip_by_code(text) to authenticated;

-- 3) Live locations. One row per person per trip. A row exists only while that person
--    has "Share my location" switched on; switching it off deletes the row.
create table if not exists public.member_locations (
  trip_id text not null references public.trips(trip_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  mascot_id text not null default 'mavi-pelican',
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy_m double precision,
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

alter table public.member_locations enable row level security;

-- Everyone on the same trip can SEE the locations of that trip.
drop policy if exists "member_locations_select" on public.member_locations;
create policy "member_locations_select" on public.member_locations
  for select using (public.is_trip_member(trip_id));

-- Only you can write or remove YOUR OWN location, and only for a trip you belong to.
drop policy if exists "member_locations_insert_own" on public.member_locations;
create policy "member_locations_insert_own" on public.member_locations
  for insert with check (auth.uid() = user_id and public.is_trip_member(trip_id));

drop policy if exists "member_locations_update_own" on public.member_locations;
create policy "member_locations_update_own" on public.member_locations
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id and public.is_trip_member(trip_id));

drop policy if exists "member_locations_delete_own" on public.member_locations;
create policy "member_locations_delete_own" on public.member_locations
  for delete using (auth.uid() = user_id);

create index if not exists idx_member_locations_trip on public.member_locations (trip_id);

-- 4) Push location changes live to the other members' screens (Supabase Realtime).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'member_locations'
  ) then
    alter publication supabase_realtime add table public.member_locations;
  end if;
end $$;
