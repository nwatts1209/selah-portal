-- Google business details for companies (filled by "Find On Google" on the company form). Intake data.
alter table public.companies
  add column if not exists google_place_id text,
  add column if not exists google_maps_url text,
  add column if not exists google_rating numeric(2,1),
  add column if not exists google_review_count integer,
  add column if not exists business_hours text[] not null default '{}';
comment on column public.companies.google_place_id is 'Google Places id (Intake)';
comment on column public.companies.google_maps_url is 'Google Maps listing (Intake)';
comment on column public.companies.google_rating is 'Google star rating at last lookup (Intake)';
comment on column public.companies.google_review_count is 'Google review count at last lookup (Intake)';
comment on column public.companies.business_hours is 'Opening hours, one line per day (Intake)';
