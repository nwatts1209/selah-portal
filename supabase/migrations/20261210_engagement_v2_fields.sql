-- Engagement v2 follow-ups: owner, engagement number, notes per engagement, richer file requests.

-- Owner (who runs the engagement) and a human number like ENG-1001.
alter table public.engagements
  add column if not exists owner_id uuid references public.profiles(id) on delete set null,
  add column if not exists number text;
create sequence if not exists public.engagement_number_seq start 1001;
update public.engagements e set number = 'ENG-' || nextval('public.engagement_number_seq')
  from (select id from public.engagements where number is null order by created_at) x where e.id = x.id;
create unique index if not exists engagements_number_key on public.engagements(number);
create or replace function public.engagement_number_default() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.number is null then new.number := 'ENG-' || nextval('public.engagement_number_seq'); end if;
  return new;
end $$;
drop trigger if exists engagements_number on public.engagements;
create trigger engagements_number before insert on public.engagements for each row execute function public.engagement_number_default();
-- Existing engagements: the admin becomes the owner.
update public.engagements set owner_id = (select id from public.profiles where lower(email) = 'nathan@selahimpact.com' limit 1) where owner_id is null;

-- Notes can belong to an engagement (still always to a company).
alter table public.research_notes add column if not exists engagement_id uuid references public.engagements(id) on delete set null;
create index if not exists research_notes_engagement on public.research_notes(engagement_id);

-- File requests: a not-yet-sent state, who it's for, and reminders.
alter table public.file_requests drop constraint if exists file_requests_status_check;
alter table public.file_requests add constraint file_requests_status_check check (status in ('not_sent','open','received','cancelled'));
alter table public.file_requests
  add column if not exists contact_id uuid references public.contacts(id) on delete set null,
  add column if not exists sent_at timestamptz,
  add column if not exists reminded_at timestamptz;
update public.file_requests set sent_at = created_at where sent_at is null and status <> 'not_sent';

-- Clients only ever see file requests that were actually sent (open or received), never "not_sent" drafts.
do $$ declare d text; begin
  select pg_get_functiondef('public.client_portal()'::regprocedure) into d;
  if position($q$r.status <> 'cancelled'$q$ in d) = 0 then raise exception 'client_portal() file_requests filter not found'; end if;
  d := replace(d, $q$r.status <> 'cancelled'$q$, $q$r.status in ('open','received')$q$);
  execute d;
end $$;
