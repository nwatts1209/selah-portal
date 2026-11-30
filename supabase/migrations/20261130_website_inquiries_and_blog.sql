-- Applied 2026-11-30. Public website (selahimpact.com): consultation requests and blog posts.
-- See the selah-website repo; anonymous visitors may INSERT requests and READ published posts only.
create table if not exists public.website_inquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 200),
  email text not null check (char_length(email) between 3 and 320 and email like '%@%'),
  phone text check (phone is null or char_length(phone) <= 50),
  company text check (company is null or char_length(company) <= 200),
  job_title text check (job_title is null or char_length(job_title) <= 200),
  company_size text check (company_size is null or char_length(company_size) <= 50),
  interests text[] not null default '{}' check (cardinality(interests) <= 10),
  challenge text check (challenge is null or char_length(challenge) <= 5000),
  preferred_times text check (preferred_times is null or char_length(preferred_times) <= 500),
  how_heard text check (how_heard is null or char_length(how_heard) <= 200),
  source text not null default 'Website',
  status text not null default 'New',
  internal_notes text,
  company_id uuid references public.companies(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null
);
alter table public.website_inquiries enable row level security;
create policy "Anyone can submit a website inquiry" on public.website_inquiries
  for insert to anon, authenticated
  with check (status = 'New' and source = 'Website' and internal_notes is null and company_id is null and contact_id is null);
create policy "Admins manage website inquiries" on public.website_inquiries
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create index if not exists website_inquiries_created_idx on public.website_inquiries (created_at desc);

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  excerpt text,
  content_md text not null default '',
  category text,
  author text not null default 'Nathan Watts',
  read_minutes int,
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.blog_posts enable row level security;
create policy "Public reads published posts" on public.blog_posts
  for select to anon, authenticated using (published and published_at is not null and published_at <= now());
create policy "Admins manage blog posts" on public.blog_posts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create index if not exists blog_posts_published_idx on public.blog_posts (published_at desc) where published;
