-- Teammates only see their own devices; platform super-admin sees all.
create or replace function public.can_access_device(d_owner uuid, d_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin() or auth.uid() = d_owner;
$$;
