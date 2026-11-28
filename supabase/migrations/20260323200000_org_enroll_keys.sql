-- Multi-tenant enroll: orgs, members, per-account enroll keys, super-admin.

alter table public.profiles
  add column if not exists is_super_admin boolean not null default false;

-- First (oldest) profile becomes platform super-admin.
update public.profiles p
set is_super_admin = true
where p.id = (
  select id from public.profiles order by created_at asc nulls last, id asc limit 1
);

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.org_members (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index if not exists org_members_user_idx on public.org_members (user_id);

-- secret: plaintext used only by service role to stamp /get/[slug] EXEs.
-- secret_hash: sha256 hex for enroll auth. Never expose secret via RLS.
create table if not exists public.enroll_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  owner_user_id uuid not null references public.profiles (id) on delete cascade,
  slug text not null unique,
  label text not null default '',
  secret text not null,
  secret_hash text not null unique,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists enroll_keys_owner_idx on public.enroll_keys (owner_user_id);
create index if not exists enroll_keys_org_idx on public.enroll_keys (org_id);

alter table public.devices
  add column if not exists org_id uuid references public.organizations (id) on delete set null;

create index if not exists devices_org_id_idx on public.devices (org_id);

-- Default org for existing fleet
insert into public.organizations (name, slug, created_by)
select
  'Hudl',
  'hudl',
  (select id from public.profiles where is_super_admin order by created_at asc limit 1)
where not exists (select 1 from public.organizations where slug = 'hudl');

insert into public.org_members (org_id, user_id, role)
select o.id, p.id, 'owner'
from public.organizations o
cross join public.profiles p
where o.slug = 'hudl'
  and p.is_super_admin = true
on conflict do nothing;

update public.devices d
set org_id = (select id from public.organizations where slug = 'hudl' limit 1)
where d.org_id is null;

-- Helpers for RLS
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select is_super_admin from public.profiles where id = auth.uid()),
    false
  );
$$;

create or replace function public.user_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select org_id from public.org_members where user_id = auth.uid();
$$;

-- Teammates only see their own devices; platform super-admin sees all.
-- d_org reserved for future org-wide sharing.
create or replace function public.can_access_device(d_owner uuid, d_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin() or auth.uid() = d_owner;
$$;

alter table public.organizations enable row level security;
alter table public.org_members enable row level security;
alter table public.enroll_keys enable row level security;

drop policy if exists "orgs_select_member" on public.organizations;
create policy "orgs_select_member"
  on public.organizations for select
  using (
    public.is_super_admin()
    or id in (select public.user_org_ids())
  );

drop policy if exists "org_members_select" on public.org_members;
create policy "org_members_select"
  on public.org_members for select
  using (
    public.is_super_admin()
    or user_id = auth.uid()
    or org_id in (select public.user_org_ids())
  );

-- Authenticated users can list their keys' metadata only via a view (no secret).
create or replace view public.enroll_keys_public
with (security_invoker = true)
as
select
  id,
  org_id,
  owner_user_id,
  slug,
  label,
  revoked_at,
  created_at
from public.enroll_keys
where
  public.is_super_admin()
  or owner_user_id = auth.uid()
  or org_id in (select public.user_org_ids());

-- No direct select on enroll_keys for authenticated (secret stays service-role only).
-- Super-admin management goes through Next.js API + service role.

drop policy if exists "devices_select_own" on public.devices;
create policy "devices_select_member"
  on public.devices for select
  using (public.can_access_device(owner_id, org_id));

drop policy if exists "devices_update_own" on public.devices;
create policy "devices_update_member"
  on public.devices for update
  using (public.can_access_device(owner_id, org_id))
  with check (public.can_access_device(owner_id, org_id));

drop policy if exists "devices_delete_own" on public.devices;
create policy "devices_delete_member"
  on public.devices for delete
  using (
    public.is_super_admin()
    or auth.uid() = owner_id
  );

-- Alerts / activity: own or super-admin (org-wide share can expand later)
drop policy if exists "alerts_select_own" on public.alerts;
create policy "alerts_select_member"
  on public.alerts for select
  using (
    public.is_super_admin()
    or auth.uid() = owner_id
  );

drop policy if exists "activity_select_own" on public.activity_events;
create policy "activity_select_member"
  on public.activity_events for select
  using (
    public.is_super_admin()
    or auth.uid() = owner_id
  );

-- Super-admin can read all profiles (team UI)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_super_admin());
