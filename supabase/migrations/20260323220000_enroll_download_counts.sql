alter table public.enroll_keys
  add column if not exists download_count integer not null default 0,
  add column if not exists last_downloaded_at timestamptz;

create or replace function public.bump_enroll_download(p_slug text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.enroll_keys
  set
    download_count = download_count + 1,
    last_downloaded_at = now()
  where slug = p_slug
    and revoked_at is null;
end;
$$;
