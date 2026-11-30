-- Stage history: when each engagement entered each stage (powers the Engagement Tracker dates).
create table if not exists public.engagement_stage_history (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  stage text not null,
  entered_at timestamptz not null default now()
);
create index if not exists engagement_stage_history_eng_idx on public.engagement_stage_history(engagement_id, entered_at);
alter table public.engagement_stage_history enable row level security;
drop policy if exists "Admins manage stage history" on public.engagement_stage_history;
create policy "Admins manage stage history" on public.engagement_stage_history for all using (public.is_admin()) with check (public.is_admin());

create or replace function public.log_engagement_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    insert into public.engagement_stage_history(engagement_id, stage) values (new.id, new.stage);
  end if;
  return new;
end $$;
drop trigger if exists engagements_stage_history on public.engagements;
revoke execute on function public.log_engagement_stage() from public, anon, authenticated;
create trigger engagements_stage_history after insert or update of stage on public.engagements
  for each row execute function public.log_engagement_stage();

-- Backfill: one row for each engagement's current stage (start date if known, otherwise created date).
insert into public.engagement_stage_history(engagement_id, stage, entered_at)
select e.id, e.stage, coalesce(e.start_date::timestamptz, e.created_at)
from public.engagements e
where not exists (select 1 from public.engagement_stage_history h where h.engagement_id = e.id);
