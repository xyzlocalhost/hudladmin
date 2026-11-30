-- Real persistence status reported by agent heartbeats (not assumed from commands).
alter table public.devices
  add column if not exists persistence_enabled boolean,
  add column if not exists persistence_method text,
  add column if not exists persistence_detail text,
  add column if not exists persistence_checked_at timestamptz,
  add column if not exists agent_profile text;
