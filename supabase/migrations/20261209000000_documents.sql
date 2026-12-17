-- Steelbinder cloud sync: documents table.
-- Applied on deploy by tools/cloudflare-build.sh (supabase db push). To set up by hand instead,
-- paste this file into the Supabase SQL Editor and run it. It is safe to run twice.

create table if not exists public.documents (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  title text not null default 'Untitled',
  content text not null default '',
  created bigint not null,              -- client time (ms since epoch)
  updated bigint not null,              -- client time of the last edit (ms)
  deleted boolean not null default false, -- tombstone so deletes reach other devices
  server_updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists documents_user_server_updated
  on public.documents (user_id, server_updated_at);

-- Server clock for incremental pulls (immune to client clock skew).
create or replace function public.documents_touch()
returns trigger
language plpgsql
as $$
begin
  new.server_updated_at := now();
  return new;
end;
$$;

drop trigger if exists documents_touch on public.documents;
create trigger documents_touch
  before insert or update on public.documents
  for each row execute function public.documents_touch();

-- Every user can only see and change their own documents.
alter table public.documents enable row level security;

drop policy if exists "documents_select_own" on public.documents;
create policy "documents_select_own" on public.documents
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "documents_insert_own" on public.documents;
create policy "documents_insert_own" on public.documents
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "documents_update_own" on public.documents;
create policy "documents_update_own" on public.documents
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "documents_delete_own" on public.documents;
create policy "documents_delete_own" on public.documents
  for delete to authenticated using (auth.uid() = user_id);
