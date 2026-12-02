-- Start Engagement guide, Next Step card and Your Process (SOP).

-- An engagement can cover more than one service (engagements.service_id stays as the main one).
create table if not exists public.engagement_services (
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete restrict,
  sort integer not null default 0,
  primary key (engagement_id, service_id)
);
alter table public.engagement_services enable row level security;
create policy "Admins manage engagement_services" on public.engagement_services for all using (public.is_admin()) with check (public.is_admin());
insert into public.engagement_services (engagement_id, service_id) select id, service_id from public.engagements where service_id is not null on conflict do nothing;

-- Your Process: the SOP steps and their checklist items. Null = the built-in default in src/lib/process.ts.
alter table public.org_settings add column if not exists process_steps jsonb;

-- Which checklist items are done (or skipped) on each engagement.
create table if not exists public.engagement_checklist (
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  item_key text not null,
  done_at timestamptz,
  done_by text,
  skipped boolean not null default false,
  primary key (engagement_id, item_key)
);
alter table public.engagement_checklist enable row level security;
create policy "Admins manage engagement_checklist" on public.engagement_checklist for all using (public.is_admin()) with check (public.is_admin());
