-- Full Name: always first + last, kept up to date by the database. Contacts sort by first name.
alter table public.contacts add column if not exists full_name text generated always as (btrim(coalesce(first_name,'') || ' ' || coalesce(last_name,''))) stored;
create index if not exists contacts_full_name_idx on public.contacts (lower(full_name));
