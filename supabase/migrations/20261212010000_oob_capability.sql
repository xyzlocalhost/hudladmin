-- Out-of-band (OOB) capability detection.
-- The agent reports hardware identity; the server derives oob_available.
alter table public.devices
  add column if not exists manufacturer text,
  add column if not exists model text,
  add column if not exists cpu_model text,
  add column if not exists oob_available boolean,
  add column if not exists oob_method text,
  add column if not exists oob_detail text,
  add column if not exists oob_checked_at timestamptz;
