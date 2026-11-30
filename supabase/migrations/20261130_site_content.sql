-- Applied 2026-11-30. Editable website content for selahimpact.com (Portal → Website).
-- One row per page/section; the website falls back to its built-in defaults when a key is missing.
create table if not exists public.site_content (
  key text primary key check (key in ('settings','home','services','about','local')),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.site_content enable row level security;
create policy "Public reads website content" on public.site_content for select to anon, authenticated using (true);
create policy "Admins manage website content" on public.site_content for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.touch_site_content() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
create trigger site_content_touch before insert or update on public.site_content for each row execute function public.touch_site_content();

create or replace function public.touch_blog_post() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists blog_posts_touch on public.blog_posts;
create trigger blog_posts_touch before update on public.blog_posts for each row execute function public.touch_blog_post();
