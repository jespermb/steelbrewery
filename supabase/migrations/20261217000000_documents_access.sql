-- Lock down who can reach the documents table through the Supabase Data API.
--
-- Row-level security limits every signed-in user to their own rows. The grants make
-- that independent of the project's "expose new tables automatically" setting:
-- signed-in users get exactly the four operations sync needs, and anonymous
-- visitors get nothing at all.
--
-- Every new table must follow the same pattern: enable RLS, grant to
-- `authenticated` only, and add one policy per operation on auth.uid() = user_id.

alter table public.documents enable row level security;

revoke all on table public.documents from anon, public;
grant select, insert, update, delete on table public.documents to authenticated;

-- Same rules as before, with auth.uid() wrapped in a sub-select so Postgres
-- evaluates it once per query instead of once per row.
drop policy if exists "documents_select_own" on public.documents;
create policy "documents_select_own" on public.documents
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "documents_insert_own" on public.documents;
create policy "documents_insert_own" on public.documents
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "documents_update_own" on public.documents;
create policy "documents_update_own" on public.documents
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "documents_delete_own" on public.documents;
create policy "documents_delete_own" on public.documents
  for delete to authenticated
  using ((select auth.uid()) = user_id);
