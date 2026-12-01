-- Applied 2026-12-01. Delete protections (DESIGN rule 20) + company soft delete.
--  * deletion_log: append-only audit of protected deletes (sent / signed documents) and company delete / restore.
--    Admins can read and add rows; nobody can change or remove them.
--  * delete_document_logged(): writes the log row and deletes the document in ONE transaction (runs as the caller,
--    so row-level security still applies). The app checks the protection tier (typed number, emailed code, reason)
--    before calling it.
--  * Companies are never hard-deleted by the app any more: "Delete" sets deleted_at, and every child record stays.
--    Foreign keys that used to cascade (or blank the link) now refuse a hard delete, so nothing can be wiped by accident.

/* ---------- Company soft delete ---------- */
alter table public.companies add column if not exists deleted_at timestamptz;
alter table public.companies add column if not exists deleted_by uuid references auth.users(id) on delete set null;
create index if not exists companies_deleted_at_idx on public.companies (deleted_at) where deleted_at is not null;

-- Child records must never be removed (or unlinked) when a company goes away.
do $$
declare r record;
begin
  for r in
    select c.conname, c.conrelid::regclass as tbl, a.attname as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f' and c.confrelid = 'public.companies'::regclass and c.confdeltype in ('c', 'n', 'd')
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I foreign key (%I) references public.companies(id) on delete restrict', r.tbl, r.conname, r.col);
  end loop;
end $$;

/* ---------- Deletion log ---------- */
create table if not exists public.deletion_log (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  user_email text,
  table_name text not null,
  record_id uuid,
  label text,
  tier int check (tier between 1 and 3),
  action text not null default 'Deleted' check (action in ('Deleted', 'Restored')),
  reason text,
  snapshot jsonb,
  kept_files jsonb not null default '[]'::jsonb
);
create index if not exists deletion_log_at_idx on public.deletion_log (at desc);
alter table public.deletion_log enable row level security;

drop policy if exists deletion_log_admin_read on public.deletion_log;
create policy deletion_log_admin_read on public.deletion_log for select to authenticated using (public.is_admin());
drop policy if exists deletion_log_admin_add on public.deletion_log;
create policy deletion_log_admin_add on public.deletion_log for insert to authenticated
  with check (public.is_admin() and user_id = auth.uid());
-- No update or delete policy for anyone: the log is append-only.
revoke update, delete, truncate on public.deletion_log from anon, authenticated;

/* Log + delete one document atomically. Runs as the caller (RLS applies). */
create or replace function public.delete_document_logged(
  p_id uuid, p_label text, p_tier int, p_reason text, p_snapshot jsonb, p_kept jsonb
) returns void
language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'permission denied: only admins can delete documents'; end if;
  insert into public.deletion_log (user_id, user_email, table_name, record_id, label, tier, reason, snapshot, kept_files)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()), 'documents', p_id, p_label, p_tier,
          nullif(trim(p_reason), ''), p_snapshot, coalesce(p_kept, '[]'::jsonb));
  delete from public.documents where id = p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'document not found'; end if;
end $$;

/* Soft delete (or restore) one company and log it, atomically. */
create or replace function public.set_company_deleted(p_id uuid, p_deleted boolean, p_reason text default null)
returns void
language plpgsql security invoker set search_path = public as $$
declare c record;
begin
  if not public.is_admin() then raise exception 'permission denied: only admins can delete companies'; end if;
  select id, name, deleted_at into c from public.companies where id = p_id;
  if not found then raise exception 'company not found'; end if;
  if p_deleted and c.deleted_at is not null then return; end if;
  if not p_deleted and c.deleted_at is null then return; end if;
  update public.companies
     set deleted_at = case when p_deleted then now() else null end,
         deleted_by = case when p_deleted then auth.uid() else null end
   where id = p_id;
  insert into public.deletion_log (user_id, user_email, table_name, record_id, label, tier, action, reason)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()), 'companies', p_id, c.name, 1,
          case when p_deleted then 'Deleted' else 'Restored' end, nullif(trim(p_reason), ''));
end $$;

revoke execute on function public.delete_document_logged(uuid, text, int, text, jsonb, jsonb) from anon, public;
revoke execute on function public.set_company_deleted(uuid, boolean, text) from anon, public;
grant execute on function public.delete_document_logged(uuid, text, int, text, jsonb, jsonb) to authenticated;
grant execute on function public.set_company_deleted(uuid, boolean, text) to authenticated;
