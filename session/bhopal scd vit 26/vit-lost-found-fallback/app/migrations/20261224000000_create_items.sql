-- create items
-- ONE schema file for both modes:
--   Manual Mode: server.js runs it against RDS at startup.
--   Easy Mode:   `aws amplifygen3 deploy` applies it as a migration.
create table if not exists public.items (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 1 and 80),
  location    text not null check (char_length(location) between 1 and 80),
  posted_by   text check (char_length(posted_by) <= 40),
  photo_key   text,
  status      text not null default 'waiting' check (status in ('waiting', 'claimed')),
  claimed_by  text check (char_length(claimed_by) <= 40),
  created_at  timestamptz not null default now(),
  claimed_at  timestamptz
);

create index if not exists items_status_created_idx on public.items (status, created_at desc);

-- Only the server touches this table (it logs in as the table owner).
-- RLS on with no policies and no grants = Amplify's public Data API can't read or write it.
alter table public.items enable row level security;
