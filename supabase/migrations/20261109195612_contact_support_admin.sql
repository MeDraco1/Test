-- Private contact inbox and atomic public-form rate limiting.
create table if not exists public.contact_submissions (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 1 and 120),
  company_name text not null default '' check (char_length(company_name) <= 160),
  email text not null check (char_length(email) between 3 and 254),
  subject text not null check (char_length(subject) between 1 and 180),
  inquiry_type text not null check (inquiry_type in (
    'General Inquiry', 'Product Information', 'Technical Support',
    'Business Partnership', 'Feature Request', 'Other'
  )),
  message text not null check (char_length(message) between 10 and 10000),
  consent_given boolean not null check (consent_given),
  status text not null default 'New' check (status in (
    'New', 'In Progress', 'Awaiting Response', 'Resolved'
  )),
  admin_notes text not null default '' check (char_length(admin_notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contact_submissions_created_at_idx
  on public.contact_submissions (created_at desc);
create index if not exists contact_submissions_status_created_at_idx
  on public.contact_submissions (status, created_at desc);
create index if not exists contact_submissions_type_created_at_idx
  on public.contact_submissions (inquiry_type, created_at desc);

-- Store only a keyed hash of the source address. One row per address; no raw IPs.
create table if not exists public.contact_rate_limits (
  key_hash text primary key check (char_length(key_hash) = 64),
  window_started_at timestamptz not null default now(),
  submissions integer not null default 0 check (submissions >= 0),
  updated_at timestamptz not null default now()
);
create index if not exists contact_rate_limits_updated_at_idx
  on public.contact_rate_limits (updated_at);

alter table public.contact_submissions enable row level security;
alter table public.contact_rate_limits enable row level security;
revoke all on table public.contact_submissions, public.contact_rate_limits from public, anon, authenticated;
grant all on table public.contact_submissions, public.contact_rate_limits to service_role;

create or replace function public.consume_contact_rate_limit(
  p_key_hash text,
  p_max_submissions integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submissions integer;
begin
  delete from public.contact_rate_limits where updated_at < now() - interval '7 days';

  if p_key_hash is null or char_length(p_key_hash) <> 64
     or p_max_submissions < 1 or p_max_submissions > 100
     or p_window_seconds < 60 or p_window_seconds > 86400 then
    raise exception 'Invalid rate-limit parameters' using errcode = '22023';
  end if;

  insert into public.contact_rate_limits as current_limit
    (key_hash, window_started_at, submissions, updated_at)
  values (p_key_hash, now(), 1, now())
  on conflict (key_hash) do update
    set window_started_at = case
          when current_limit.window_started_at <= now() - make_interval(secs => p_window_seconds)
            then now()
          else current_limit.window_started_at
        end,
        submissions = case
          when current_limit.window_started_at <= now() - make_interval(secs => p_window_seconds)
            then 1
          else current_limit.submissions + 1
        end,
        updated_at = now()
  returning submissions into v_submissions;

  return v_submissions <= p_max_submissions;
end;
$$;

revoke all on function public.consume_contact_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_contact_rate_limit(text, integer, integer) to service_role;
