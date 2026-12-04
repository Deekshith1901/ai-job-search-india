create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  company text not null default '',
  title text not null default '',
  fit_score int,
  status text not null default 'draft'
    check (status in ('draft','applied','interview','offer','rejected')),
  job_url text,
  result jsonb not null
);

alter table public.applications add column if not exists user_id uuid references auth.users(id) on delete cascade;
create index if not exists applications_user_created_idx on public.applications(user_id, created_at desc);

-- RLS on with no policies: only the server (service role key) can read/write.
alter table public.applications enable row level security;

create table if not exists public.job_search_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  profile jsonb not null,
  role text not null,
  location text not null default '',
  country text not null default 'in',
  schedule text not null check (schedule in ('full_time', 'part_time')),
  opportunity text not null check (opportunity in ('job', 'internship')),
  enabled boolean not null default false,
  last_checked_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

create index if not exists job_search_preferences_due_idx
  on public.job_search_preferences(enabled, last_checked_at);

create table if not exists public.background_job_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null,
  external_id text not null,
  title text not null,
  company text not null default '',
  location text not null default '',
  description text not null default '',
  job_url text not null,
  listing_created_at timestamptz,
  contract_time text,
  contract_type text,
  salary_min numeric,
  salary_max numeric,
  created_at timestamptz not null default now(),
  email_notification_sent_at timestamptz default now(),
  unique(user_id, source, external_id)
);

alter table public.background_job_matches
  add column if not exists email_notification_sent_at timestamptz default now();
create index if not exists background_job_matches_user_created_idx
  on public.background_job_matches(user_id, created_at desc);
create index if not exists background_job_matches_pending_email_idx
  on public.background_job_matches(user_id, created_at)
  where email_notification_sent_at is null;

alter table public.job_search_preferences enable row level security;
alter table public.background_job_matches enable row level security;
-- No client policies: only server routes using the service-role key may access these tables.
