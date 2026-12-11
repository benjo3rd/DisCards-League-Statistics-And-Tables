-- ============================================================================
-- Vice City Archives — Supabase PostgreSQL Schema, RLS & Realtime Setup
-- Run this once in your Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Authorized Admins Table
create table if not exists public.admins (
  email text primary key check (email = lower(email) and char_length(email) between 3 and 254),
  created_at timestamptz not null default now()
);

-- Seed primary archive owner (lowercase)
insert into public.admins (email)
values ('benjaminclaveiii@gmail.com')
on conflict (email) do nothing;

-- Server-side admin check (requires authenticated user with confirmed email)
create or replace function public.is_archive_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.role() = 'authenticated'
    and exists (
      select 1
      from auth.users u
      where u.id = auth.uid()
        and u.email_confirmed_at is not null
        and (
          lower(coalesce(u.email, '')) = 'benjaminclaveiii@gmail.com'
          or exists (
            select 1
            from public.admins a
            where lower(a.email) = lower(coalesce(u.email, ''))
          )
        )
    );
$$;

revoke all on function public.is_archive_admin() from public;
grant execute on function public.is_archive_admin() to anon, authenticated;

-- 2. Core Archive Document (single row id = 'main')
create table if not exists public.archive_core (
  id text primary key check (id = 'main'),
  schema_version integer not null default 1,
  is_public boolean not null default true,
  premier_rows jsonb not null default '{}'::jsonb,
  relegation_rows jsonb not null default '{}'::jsonb,
  championship_rows jsonb not null default '{}'::jsonb,
  ucl_rows jsonb not null default '{}'::jsonb,
  cup_rows jsonb not null default '{}'::jsonb,
  clubs_data jsonb not null default '[]'::jsonb,
  club_players jsonb not null default '{}'::jsonb,
  owner_uid uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Club Profiles (crests, colors, districts, custom uploaded logos)
create table if not exists public.club_profiles (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  is_public boolean not null default true,
  club_name text not null check (char_length(club_name) between 1 and 80),
  emblem text not null check (char_length(emblem) between 1 and 60),
  primary_color text not null check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  secondary_color text not null check (secondary_color ~ '^#[0-9a-fA-F]{6}$'),
  planet text not null default 'Ocean Beach' check (char_length(planet) between 1 and 80),
  sector text not null check (char_length(sector) between 1 and 60),
  custom_image text check (
    custom_image is null
    or (
      char_length(custom_image) <= 300000
      and custom_image ~* '^data:image/(png|jpeg|jpg|webp|gif|svg\+xml);base64,'
    )
  ),
  owner_uid uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Full Season Tables (scanned / logged full division standings)
create table if not exists public.full_tables (
  id text primary key check (id ~ '^(premier|championship)_[0-9]{1,2}$'),
  is_public boolean not null default true,
  league text not null check (league in ('premier', 'championship')),
  season_index integer not null check (season_index between 0 and 99),
  matchday text check (matchday is null or char_length(matchday) <= 40),
  rows jsonb not null default '[]'::jsonb,
  client_updated_at text not null check (char_length(client_updated_at) <= 40),
  owner_uid uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Cup Tournaments (group stages & knockout brackets)
create table if not exists public.cup_tournaments (
  id text primary key check (id ~ '^(ucl|cup)_[0-9]{1,2}$'),
  is_public boolean not null default true,
  competition text not null check (competition in ('ucl', 'cup')),
  season_index integer not null check (season_index between 0 and 99),
  title text check (title is null or char_length(title) <= 100),
  groups jsonb,
  rounds jsonb not null default '[]'::jsonb,
  client_updated_at text not null check (char_length(client_updated_at) <= 40),
  owner_uid uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Enable Row Level Security on All Tables
alter table public.admins enable row level security;
alter table public.archive_core enable row level security;
alter table public.club_profiles enable row level security;
alter table public.full_tables enable row level security;
alter table public.cup_tournaments enable row level security;

-- 7. Policies: Admins Table (self-check or admin read only; writes via SQL Editor)
drop policy if exists "admins_select_self" on public.admins;
create policy "admins_select_self"
  on public.admins
  for select
  to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) or public.is_archive_admin());

-- 8. Policies: Archive Core (public read, admin-only write)
drop policy if exists "archive_core_public_read" on public.archive_core;
create policy "archive_core_public_read"
  on public.archive_core
  for select
  to anon, authenticated
  using (is_public = true);

drop policy if exists "archive_core_admin_insert" on public.archive_core;
create policy "archive_core_admin_insert"
  on public.archive_core
  for insert
  to authenticated
  with check (public.is_archive_admin());

drop policy if exists "archive_core_admin_update" on public.archive_core;
create policy "archive_core_admin_update"
  on public.archive_core
  for update
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "archive_core_admin_delete" on public.archive_core;
create policy "archive_core_admin_delete"
  on public.archive_core
  for delete
  to authenticated
  using (public.is_archive_admin());

-- 9. Policies: Club Profiles (public read, admin-only write)
drop policy if exists "club_profiles_public_read" on public.club_profiles;
create policy "club_profiles_public_read"
  on public.club_profiles
  for select
  to anon, authenticated
  using (is_public = true);

drop policy if exists "club_profiles_admin_insert" on public.club_profiles;
create policy "club_profiles_admin_insert"
  on public.club_profiles
  for insert
  to authenticated
  with check (public.is_archive_admin());

drop policy if exists "club_profiles_admin_update" on public.club_profiles;
create policy "club_profiles_admin_update"
  on public.club_profiles
  for update
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "club_profiles_admin_delete" on public.club_profiles;
create policy "club_profiles_admin_delete"
  on public.club_profiles
  for delete
  to authenticated
  using (public.is_archive_admin());

-- 10. Policies: Full Tables (public read, admin-only write)
drop policy if exists "full_tables_public_read" on public.full_tables;
create policy "full_tables_public_read"
  on public.full_tables
  for select
  to anon, authenticated
  using (is_public = true);

drop policy if exists "full_tables_admin_insert" on public.full_tables;
create policy "full_tables_admin_insert"
  on public.full_tables
  for insert
  to authenticated
  with check (public.is_archive_admin());

drop policy if exists "full_tables_admin_update" on public.full_tables;
create policy "full_tables_admin_update"
  on public.full_tables
  for update
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "full_tables_admin_delete" on public.full_tables;
create policy "full_tables_admin_delete"
  on public.full_tables
  for delete
  to authenticated
  using (public.is_archive_admin());

-- 11. Policies: Cup Tournaments (public read, admin-only write)
drop policy if exists "cup_tournaments_public_read" on public.cup_tournaments;
create policy "cup_tournaments_public_read"
  on public.cup_tournaments
  for select
  to anon, authenticated
  using (is_public = true);

drop policy if exists "cup_tournaments_admin_insert" on public.cup_tournaments;
create policy "cup_tournaments_admin_insert"
  on public.cup_tournaments
  for insert
  to authenticated
  with check (public.is_archive_admin());

drop policy if exists "cup_tournaments_admin_update" on public.cup_tournaments;
create policy "cup_tournaments_admin_update"
  on public.cup_tournaments
  for update
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "cup_tournaments_admin_delete" on public.cup_tournaments;
create policy "cup_tournaments_admin_delete"
  on public.cup_tournaments
  for delete
  to authenticated
  using (public.is_archive_admin());

-- 12. Enable Supabase Realtime on archive_core for live viewer updates
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'archive_core'
  ) then
    alter publication supabase_realtime add table public.archive_core;
  end if;
end $$;
