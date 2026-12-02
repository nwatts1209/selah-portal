-- Start Engagement guide: each service can list the files to ask the client for (its starting file requests).
-- Picked services' lists are merged (duplicates removed by label) into file_requests on the new engagement.
-- Safe before it's applied: the app only reads/writes starting_files when the column exists.
alter table public.services add column if not exists starting_files text[] not null default '{}';
