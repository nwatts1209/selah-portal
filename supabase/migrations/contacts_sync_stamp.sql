-- When the sync stamps a contact, use the database clock so "last synced" always equals "last edited" for that save.
-- (The app's clock ran a few ms behind, so every synced contact looked edited again and was re-sent in a loop.)
create or replace function public.contacts_sync_stamp() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.outlook_synced_at is not null then new.outlook_synced_at := now(); new.updated_at := now(); end if;
  elsif new.outlook_synced_at is not null and new.outlook_synced_at is distinct from old.outlook_synced_at then
    new.outlook_synced_at := now(); new.updated_at := now();
  end if;
  return new;
end $$;
drop trigger if exists contacts_sync_stamp on public.contacts;
create trigger contacts_sync_stamp before insert or update on public.contacts
  for each row execute function public.contacts_sync_stamp();
update public.contacts set outlook_synced_at = updated_at where outlook_id is not null and outlook_synced_at is not null and updated_at > outlook_synced_at and updated_at - outlook_synced_at < interval '5 seconds';
