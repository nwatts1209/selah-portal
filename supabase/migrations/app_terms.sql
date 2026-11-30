-- App Terms: renames of the app's words (Company → Client, etc.). Only changed forms are stored; blanks fall back to the automatic forms.
create table if not exists public.app_terms (
  key text primary key,
  standard text, plural text, possessive text, plural_possessive text, in_sentence text, short text,
  updated_at timestamptz not null default now()
);
alter table public.app_terms enable row level security;
drop policy if exists "Signed-in users read app terms" on public.app_terms;
create policy "Signed-in users read app terms" on public.app_terms for select to authenticated using (true);
drop policy if exists "Admins manage app terms" on public.app_terms;
create policy "Admins manage app terms" on public.app_terms for all using (public.is_admin()) with check (public.is_admin());
