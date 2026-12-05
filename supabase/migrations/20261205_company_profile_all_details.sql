-- Company Profile becomes the one place for every company detail (the website's business details are synced from it).
alter table org_settings
  add column if not exists address2 text,
  add column if not exists show_address_on_website boolean not null default false,
  add column if not exists contact_name text,
  add column if not exists contact_title text,
  add column if not exists about_text text,
  add column if not exists linkedin_url text,
  add column if not exists google_business_url text,
  add column if not exists facebook_url text,
  add column if not exists instagram_url text;

-- Carry over what was entered on the website's Site Settings page
update org_settings set
  contact_name = coalesce(contact_name, (select data->>'contactName' from site_content where key = 'settings')),
  contact_title = coalesce(contact_title, (select data->>'contactTitle' from site_content where key = 'settings')),
  about_text = coalesce(about_text, (select nullif(data->>'contactNote', '') from site_content where key = 'settings')),
  linkedin_url = coalesce(linkedin_url, (select nullif(data->>'linkedinUrl', '') from site_content where key = 'settings')),
  google_business_url = coalesce(google_business_url, (select nullif(data->>'googleBusinessUrl', '') from site_content where key = 'settings'))
where id = 1;
