-- Pitch Chart: accounts, team membership and cloud sync.
--
-- Run this once in the Supabase SQL editor (SQL Editor > New query > paste > Run).
-- It is safe to run again. See docs/accounts-and-sync.md.
--
-- Model
--   clubs          one row per team. Holds the private join code and the
--                  access settings for players and fans.
--   members        everyone on the team: admin, staff, player or fan. No limit
--                  on how many. A player profile belongs to one login only.
--   join_requests  requests made from the team link, waiting for approval.
--   records        every app record (teams, players, games, pitches, ...) as
--                  JSON, keyed by (club, table, id). Deletes are kept as
--                  tombstones so other devices learn about them.
--   game_charters  which device is charting each game (one charter per game).
--
-- Row level security is on for every table: you only see teams you belong to,
-- only admins and staff can change team data, and membership changes go
-- through the functions below, which check roles.


-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Default access for players and fans (staff can change it in the app):
--   individual: 'none' | 'self' (players only) | 'all'   -- individual player stats
--   scouting:   opponent scouting reports
--   live:       follow games live on the chart (read-only)
-- Team totals are always visible to every member.
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  join_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  access jsonb not null default '{
    "players": {"individual": "self", "scouting": false, "live": true},
    "fans":    {"individual": "none", "scouting": false, "live": false}
  }'::jsonb,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Everyone on a team. One login per person per team, and one login per player.
create table if not exists public.members (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'staff', 'player', 'fan')),
  player_id text,
  name text not null default '',
  contact text not null default '',
  added_at timestamptz not null default now(),
  primary key (club_id, user_id),
  unique (club_id, player_id),
  check ((role = 'player') = (player_id is not null))
);
create index if not exists members_user_idx on public.members (user_id);

-- Requests to join, made from the team link.
create table if not exists public.join_requests (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('staff', 'player', 'fan')),
  player_id text,
  name text not null default '',
  contact text not null default '',
  status text not null default 'pending' check (status in ('pending', 'declined')),
  created_at timestamptz not null default now(),
  unique (club_id, user_id),
  check ((role = 'player') = (player_id is not null))
);

create table if not exists public.records (
  club_id uuid not null references public.clubs (id) on delete cascade,
  tbl text not null,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid default auth.uid(),
  primary key (club_id, tbl, id)
);
create index if not exists records_pull_idx on public.records (club_id, updated_at, tbl, id);

create table if not exists public.game_charters (
  club_id uuid not null references public.clubs (id) on delete cascade,
  game_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id text not null,
  name text not null default '',
  heartbeat_at timestamptz not null default now(),
  primary key (club_id, game_id)
);

-- The server stamps every record write, so devices with wrong clocks still
-- sync in order.
create or replace function public.records_stamp() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  return new;
end $$;

drop trigger if exists records_stamp on public.records;
create trigger records_stamp before insert or update on public.records
  for each row execute function public.records_stamp();

-- ---------------------------------------------------------------------------
-- Role helpers (security definer so policies don't recurse)
-- ---------------------------------------------------------------------------

create or replace function public.my_role(p_club uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.members m where m.club_id = p_club and m.user_id = auth.uid();
$$;

create or replace function public.is_member(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role(p_club) is not null;
$$;

-- Admins and staff: can chart, edit team data and approve players and fans.
create or replace function public.is_editor(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role(p_club) in ('admin', 'staff'), false);
$$;

create or replace function public.is_admin(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role(p_club) = 'admin', false);
$$;

-- The signed-in login's email or phone.
create or replace function public.my_contact() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(lower(u.email), ''), nullif(u.phone, ''), '') from auth.users u where u.id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.clubs enable row level security;
alter table public.members enable row level security;
alter table public.join_requests enable row level security;
alter table public.records enable row level security;
alter table public.game_charters enable row level security;

drop policy if exists clubs_read on public.clubs;
create policy clubs_read on public.clubs for select to authenticated using (public.is_member(id));

-- Admins and staff see the whole member list; players and fans see only themselves.
drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated
  using (public.is_editor(club_id) or user_id = auth.uid());

drop policy if exists requests_read on public.join_requests;
create policy requests_read on public.join_requests for select to authenticated
  using (public.is_editor(club_id) or user_id = auth.uid());

drop policy if exists records_read on public.records;
create policy records_read on public.records for select to authenticated using (public.is_member(club_id));
drop policy if exists records_insert on public.records;
create policy records_insert on public.records for insert to authenticated with check (public.is_editor(club_id));
drop policy if exists records_update on public.records;
create policy records_update on public.records for update to authenticated
  using (public.is_editor(club_id)) with check (public.is_editor(club_id));

drop policy if exists charters_read on public.game_charters;
create policy charters_read on public.game_charters for select to authenticated using (public.is_member(club_id));

revoke all on public.clubs, public.members, public.join_requests, public.records, public.game_charters from anon;
grant select on public.clubs, public.members, public.join_requests, public.game_charters to authenticated;
grant select, insert, update on public.records to authenticated;

-- ---------------------------------------------------------------------------
-- Functions the app calls
-- ---------------------------------------------------------------------------

-- Start a team; the caller becomes its first admin.
create or replace function public.create_club(p_name text, p_my_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into public.clubs (name, created_by) values (coalesce(nullif(trim(p_name), ''), 'Our Team'), auth.uid())
    returning id into v_club;
  insert into public.members (club_id, user_id, role, name, contact)
    values (v_club, auth.uid(), 'admin', coalesce(trim(p_my_name), ''), coalesce(public.my_contact(), ''));
  return v_club;
end $$;

-- Admin: make a new team link. The old link stops working.
create or replace function public.reset_join_code(p_club uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := replace(gen_random_uuid()::text, '-', '');
begin
  if not public.is_admin(p_club) then raise exception 'Only an admin can reset the team link'; end if;
  update public.clubs set join_code = v_code where id = p_club;
  return v_code;
end $$;

-- What someone holding the team link sees before asking to join: the team
-- name and our roster (to pick which player they are). Nothing else.
create or replace function public.join_info(p_code text)
returns table (club_id uuid, club_name text, players jsonb, my_role text, my_request_role text, my_request_status text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_club public.clubs;
  v_our_team text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into v_club from public.clubs c where c.join_code = lower(trim(p_code));
  if v_club.id is null then raise exception 'That team link is not valid. Ask the team for a new one.'; end if;
  select r.data ->> 'ourTeamId' into v_our_team from public.records r
    where r.club_id = v_club.id and r.tbl = 'settings' and r.id = 'team' and not r.deleted;
  return query select
    v_club.id,
    v_club.name,
    coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', r.id,
          'firstName', r.data ->> 'firstName',
          'lastName', r.data ->> 'lastName',
          'number', r.data ->> 'number',
          'taken', exists (select 1 from public.members m where m.club_id = v_club.id and m.player_id = r.id)
        ) order by r.data ->> 'lastName', r.data ->> 'firstName')
      from public.records r
      where r.club_id = v_club.id and r.tbl = 'players' and not r.deleted
        and r.data ->> 'teamId' = v_our_team
        and coalesce((r.data ->> 'active')::boolean, true)
        and r.id not like 'sample-%'
    ), '[]'::jsonb),
    (select m.role from public.members m where m.club_id = v_club.id and m.user_id = auth.uid()),
    (select q.role from public.join_requests q where q.club_id = v_club.id and q.user_id = auth.uid()),
    (select q.status from public.join_requests q where q.club_id = v_club.id and q.user_id = auth.uid());
end $$;

-- Ask to join from the team link, as staff, a player or a fan.
create or replace function public.request_join(p_code text, p_role text, p_player text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select c.id into v_club from public.clubs c where c.join_code = lower(trim(p_code));
  if v_club is null then raise exception 'That team link is not valid. Ask the team for a new one.'; end if;
  if public.is_member(v_club) then raise exception 'You are already on this team'; end if;
  if p_role not in ('staff', 'player', 'fan') then raise exception 'Pick staff, player or fan'; end if;
  if p_role = 'player' then
    if p_player is null then raise exception 'Pick which player you are'; end if;
    if exists (select 1 from public.members m where m.club_id = v_club and m.player_id = p_player) then
      raise exception 'That player already has a profile. Ask a coach if this is a mistake.';
    end if;
  end if;
  insert into public.join_requests (club_id, user_id, role, player_id, name, contact, status)
    values (v_club, auth.uid(), p_role, case when p_role = 'player' then p_player end,
            coalesce(trim(p_name), ''), coalesce(public.my_contact(), ''), 'pending')
    on conflict (club_id, user_id) do update
      set role = excluded.role, player_id = excluded.player_id, name = excluded.name,
          contact = excluded.contact, status = 'pending', created_at = now()
    returning id into v_id;
  return v_id;
end $$;

-- Cancel your own request.
create or replace function public.cancel_request(p_club uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.join_requests where club_id = p_club and user_id = auth.uid();
$$;

-- Admins approve staff; admins and staff approve players and fans.
create or replace function public.can_manage_role(p_club uuid, p_role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_role in ('admin', 'staff') then public.is_admin(p_club) else public.is_editor(p_club) end;
$$;

create or replace function public.approve_request(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.join_requests;
begin
  select * into q from public.join_requests where id = p_request;
  if q.id is null then raise exception 'That request is gone'; end if;
  if not public.can_manage_role(q.club_id, q.role) then
    raise exception 'Only an admin can approve staff';
  end if;
  if q.role = 'player' and exists (select 1 from public.members m where m.club_id = q.club_id and m.player_id = q.player_id) then
    raise exception 'That player already has a profile';
  end if;
  insert into public.members (club_id, user_id, role, player_id, name, contact)
    values (q.club_id, q.user_id, q.role, q.player_id, q.name, q.contact)
    on conflict (club_id, user_id) do nothing;
  delete from public.join_requests where id = q.id;
end $$;

create or replace function public.decline_request(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.join_requests;
begin
  select * into q from public.join_requests where id = p_request;
  if q.id is null then return; end if;
  if not public.can_manage_role(q.club_id, q.role) then raise exception 'Only an admin can decline staff'; end if;
  update public.join_requests set status = 'declined' where id = q.id;
end $$;

-- Change someone's role (and which player they are). A team always keeps an admin.
create or replace function public.set_member_role(p_club uuid, p_user uuid, p_role text, p_player text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  select role into v_old from public.members where club_id = p_club and user_id = p_user;
  if v_old is null then raise exception 'Not on this team'; end if;
  if not (public.can_manage_role(p_club, v_old) and public.can_manage_role(p_club, p_role)) then
    raise exception 'Only an admin can change staff roles';
  end if;
  if v_old = 'admin' and p_role <> 'admin'
     and (select count(*) from public.members where club_id = p_club and role = 'admin') <= 1 then
    raise exception 'The team needs at least one admin';
  end if;
  update public.members
    set role = p_role, player_id = case when p_role = 'player' then p_player end
    where club_id = p_club and user_id = p_user;
end $$;

-- Remove someone, or leave the team yourself. A team always keeps an admin.
create or replace function public.remove_member(p_club uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
begin
  select role into v_role from public.members where club_id = p_club and user_id = p_user;
  if v_role is null then return; end if;
  if not (p_user = auth.uid() or public.can_manage_role(p_club, v_role)) then
    raise exception 'Only an admin can remove staff';
  end if;
  if v_role = 'admin' and (select count(*) from public.members where club_id = p_club and role = 'admin') <= 1 then
    raise exception 'The team needs at least one admin';
  end if;
  delete from public.members where club_id = p_club and user_id = p_user;
  delete from public.game_charters where club_id = p_club and user_id = p_user;
end $$;

-- Admins and staff set what players and fans can see.
create or replace function public.set_access(p_club uuid, p_access jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_editor(p_club) then raise exception 'Only admins and staff can change access'; end if;
  update public.clubs set access = p_access where id = p_club;
end $$;

create or replace function public.rename_club(p_club uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin(p_club) then raise exception 'Only an admin can rename the team'; end if;
  update public.clubs set name = trim(p_name) where id = p_club and trim(p_name) <> '';
end $$;

-- Your own name on the member list.
create or replace function public.set_my_name(p_club uuid, p_name text) returns void
language sql security definer set search_path = '' as $$
  update public.members set name = trim(p_name) where club_id = p_club and user_id = auth.uid();
$$;

-- Changes after a point, in a stable order for paging: rows after
-- (p_since, p_after_tbl, p_after_id). With p_back_seconds, starts that many
-- seconds before p_since instead (devices re-read a little each round so a
-- write that committed late is never missed). Row level security applies.
drop function if exists public.pull_records(uuid, timestamptz, text, text, int);
create or replace function public.pull_records(
  p_club uuid, p_since timestamptz, p_after_tbl text, p_after_id text, p_limit int default 500,
  p_back_seconds int default 0
) returns table (tbl text, id text, data jsonb, deleted boolean, updated_at timestamptz)
language sql stable set search_path = '' as $$
  select r.tbl, r.id, r.data, r.deleted, r.updated_at
  from public.records r
  where r.club_id = p_club
    and (
      p_since is null
      or (p_back_seconds > 0 and r.updated_at > p_since - make_interval(secs => p_back_seconds))
      or (p_back_seconds <= 0 and (r.updated_at, r.tbl, r.id) > (p_since, coalesce(p_after_tbl, ''), coalesce(p_after_id, '')))
    )
  order by r.updated_at, r.tbl, r.id
  limit least(greatest(p_limit, 1), 2000);
$$;

-- One charter per game. Claims the game for this device unless another device
-- has charted it in the last 10 minutes (p_force takes it over anyway).
-- Returns whoever holds it after the call.
create or replace function public.claim_charter(
  p_club uuid, p_game text, p_device text, p_name text, p_force boolean default false
) returns table (user_id uuid, device_id text, name text, heartbeat_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_editor(p_club) then raise exception 'Only admins and staff can chart'; end if;
  insert into public.game_charters as g (club_id, game_id, user_id, device_id, name, heartbeat_at)
    values (p_club, p_game, auth.uid(), p_device, coalesce(p_name, ''), now())
    on conflict (club_id, game_id) do update
      set user_id = excluded.user_id, device_id = excluded.device_id, name = excluded.name, heartbeat_at = now()
      where p_force or g.device_id = excluded.device_id or g.heartbeat_at < now() - interval '10 minutes';
  return query
    select g.user_id, g.device_id, g.name, g.heartbeat_at from public.game_charters g
    where g.club_id = p_club and g.game_id = p_game;
end $$;

create or replace function public.release_charter(p_club uuid, p_game text, p_device text) returns void
language sql security definer set search_path = '' as $$
  delete from public.game_charters where club_id = p_club and game_id = p_game and device_id = p_device
    and public.is_member(p_club);
$$;

-- Only signed-in users may call any of these.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'my_role', 'is_member', 'is_editor', 'is_admin', 'my_contact', 'create_club', 'reset_join_code',
      'join_info', 'request_join', 'cancel_request', 'can_manage_role', 'approve_request', 'decline_request',
      'set_member_role', 'remove_member', 'set_access', 'rename_club', 'set_my_name', 'pull_records',
      'claim_charter', 'release_charter')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- Live updates: devices following a game hear about new pitches right away.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.records;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.game_charters;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
