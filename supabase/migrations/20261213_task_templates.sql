-- Task templates (PENDING until approved): the standard tasks for each service, offered when the service is on an engagement.
-- "due_days" = days after the engagement start date (0 = start date, null = no date).
create table if not exists public.task_templates (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id) on delete cascade,
  title text not null,
  client_action boolean not null default false,   -- the client does it (shows under Due From Client)
  assigned_to text,
  due_days integer check (due_days is null or due_days >= 0),
  notes text,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists task_templates_service_idx on public.task_templates (service_id, sort);
alter table public.task_templates enable row level security;
drop policy if exists "Admins manage task templates" on public.task_templates;
create policy "Admins manage task templates" on public.task_templates for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Tasks remember which template they came from (so the same template task isn't offered twice), and can carry notes.
alter table public.engagement_tasks add column if not exists template_id uuid references public.task_templates(id) on delete set null;
alter table public.engagement_tasks add column if not exists notes text;
