-- Applied 2026-12-01. Email from the portal + verifiable e-signatures + website lead alerts.
-- Signers open a private link (only a SHA-256 hash of the link token is stored). The public signing page talks to the
-- database only through the security-definer functions below, which check the token on every call.

create table if not exists public.signature_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('SE-' || upper(encode(extensions.gen_random_bytes(2), 'hex')) || '-' || upper(encode(extensions.gen_random_bytes(2), 'hex'))),
  document_id uuid references public.documents(id) on delete set null,
  kind text not null default 'sign' check (kind in ('sign', 'email')),
  status text not null default 'Sent' check (status in ('Sent', 'Completed', 'Cancelled', 'Expired')),
  subject text not null,
  message text,
  to_emails text[] not null default '{}',
  cc_emails text[] not null default '{}',
  selah_mode text not null default 'first' check (selah_mode in ('first', 'after', 'none')),
  require_code boolean not null default true,
  reminder_days int,
  expires_at timestamptz,
  snapshot jsonb not null,                -- the document exactly as sent (it can't change underneath a signer)
  snapshot_sha256 text not null,          -- fingerprint of the snapshot
  print_key text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  signed_pdf_path text,
  signed_pdf_sha256 text,                 -- fingerprint of the final signed PDF (what /verify checks)
  last_reminder_at timestamptz,
  completed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists signature_requests_doc_idx on public.signature_requests (document_id, created_at desc);

create table if not exists public.signature_signers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.signature_requests(id) on delete cascade,
  sort int not null default 0,
  party text not null check (party in ('client', 'selah')),
  name text not null,
  title text,
  email text,
  token_hash text unique,
  status text not null default 'Waiting' check (status in ('Waiting', 'Sent', 'Viewed', 'Verified', 'Signed')),
  code_hash text, code_expires_at timestamptz, code_attempts int not null default 0, code_sent_at timestamptz,
  sent_at timestamptz, viewed_at timestamptz, verified_at timestamptz, verified_by text, consent_at timestamptz, signed_at timestamptz,
  sig_type text check (sig_type in ('typed', 'drawn')), sig_font text, sig_text text, sig_image text,
  ip text, user_agent text
);
create index if not exists signature_signers_req_idx on public.signature_signers (request_id, sort);

create table if not exists public.signature_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.signature_requests(id) on delete cascade,
  signer_id uuid references public.signature_signers(id) on delete set null,
  at timestamptz not null default now(),
  action text not null,
  detail text,
  ip text,
  user_agent text
);
create index if not exists signature_events_req_idx on public.signature_events (request_id, at);

create table if not exists public.user_signatures (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  title text,
  sig_type text not null check (sig_type in ('typed', 'drawn')),
  sig_font text, sig_image text,
  updated_at timestamptz not null default now()
);

alter table public.signature_requests enable row level security;
alter table public.signature_signers enable row level security;
alter table public.signature_events enable row level security;
alter table public.user_signatures enable row level security;
create policy "Admins manage signature requests" on public.signature_requests for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage signers" on public.signature_signers for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage signature events" on public.signature_events for all using (public.is_admin()) with check (public.is_admin());
create policy "People manage their own saved signature" on public.user_signatures for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Private bucket for signed PDFs (admins only).
insert into storage.buckets (id, name, public) values ('signed-documents', 'signed-documents', false) on conflict (id) do nothing;
create policy "Admins manage signed documents" on storage.objects for all to authenticated
  using (bucket_id = 'signed-documents' and public.is_admin()) with check (bucket_id = 'signed-documents' and public.is_admin());

/* ---------- Public signing functions (token-checked) ---------- */
create or replace function public._sig_hash(t text) returns text language sql immutable set search_path = '' as
$$ select encode(extensions.digest(coalesce(t, ''), 'sha256'), 'hex') $$;

create or replace function public._sig_mask(e text) returns text language sql immutable set search_path = '' as
$$ select case when e is null or position('@' in e) = 0 then e else left(e, 1) || '•••' || substr(e, position('@' in e)) end $$;

create or replace function public._sig_signers(p_request uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'party', party, 'name', name, 'title', title, 'status', status,
    'signed_at', signed_at, 'sig_type', sig_type, 'sig_font', sig_font, 'sig_text', sig_text, 'sig_image', sig_image) order by sort), '[]'::jsonb)
  from public.signature_signers where request_id = p_request
$$;

create or replace function public.sign_open(p_token text, p_ip text default null, p_ua text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.signature_signers; r public.signature_requests;
begin
  select * into s from public.signature_signers where token_hash = public._sig_hash(p_token);
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  select * into r from public.signature_requests where id = s.request_id;
  if r.status = 'Cancelled' then return jsonb_build_object('error', 'cancelled'); end if;
  if r.status = 'Sent' and r.expires_at is not null and r.expires_at < now() then
    update public.signature_requests set status = 'Expired' where id = r.id;
    insert into public.signature_events (request_id, action, detail) values (r.id, 'Expired', 'Signing link expired');
    return jsonb_build_object('error', 'expired');
  end if;
  if r.status = 'Expired' then return jsonb_build_object('error', 'expired'); end if;
  if s.signed_at is null and s.viewed_at is null then
    update public.signature_signers set viewed_at = now(), status = case when status = 'Sent' then 'Viewed' else status end where id = s.id;
    insert into public.signature_events (request_id, signer_id, action, ip, user_agent) values (r.id, s.id, 'Opened', p_ip, left(p_ua, 300));
  end if;
  select * into s from public.signature_signers where id = s.id;
  return jsonb_build_object('code', r.code, 'status', r.status, 'require_code', r.require_code, 'expires_at', r.expires_at,
    'completed_at', r.completed_at, 'snapshot', r.snapshot,
    'me', jsonb_build_object('id', s.id, 'party', s.party, 'name', s.name, 'title', s.title, 'email', public._sig_mask(s.email),
      'verified', s.verified_at is not null, 'signed', s.signed_at is not null, 'code_sent', s.code_sent_at is not null),
    'signers', public._sig_signers(r.id));
end $$;

create or replace function public.sign_verify_code(p_token text, p_code text, p_ip text default null, p_ua text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.signature_signers;
begin
  select * into s from public.signature_signers where token_hash = public._sig_hash(p_token);
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if s.verified_at is not null then return jsonb_build_object('ok', true); end if;
  if s.code_hash is null or s.code_expires_at < now() then return jsonb_build_object('error', 'code_expired'); end if;
  if s.code_attempts >= 5 then return jsonb_build_object('error', 'too_many'); end if;
  if s.code_hash <> public._sig_hash(regexp_replace(coalesce(p_code, ''), '\D', '', 'g') || s.id::text) then
    update public.signature_signers set code_attempts = code_attempts + 1 where id = s.id;
    insert into public.signature_events (request_id, signer_id, action, ip, user_agent) values (s.request_id, s.id, 'Wrong Code', p_ip, left(p_ua, 300));
    return jsonb_build_object('error', 'wrong_code', 'left', 4 - s.code_attempts);
  end if;
  update public.signature_signers set verified_at = now(), verified_by = 'Email code', status = 'Verified', code_hash = null where id = s.id;
  insert into public.signature_events (request_id, signer_id, action, detail, ip, user_agent) values (s.request_id, s.id, 'Identity Verified', 'Email code to ' || public._sig_mask(s.email), p_ip, left(p_ua, 300));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.sign_submit(p_token text, p_sig jsonb, p_ip text default null, p_ua text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.signature_signers; r public.signature_requests; t text; f text; txt text; img text; nxt uuid; remaining int;
begin
  select * into s from public.signature_signers where token_hash = public._sig_hash(p_token) for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  select * into r from public.signature_requests where id = s.request_id for update;
  if r.status <> 'Sent' then return jsonb_build_object('error', lower(r.status)); end if;
  if r.expires_at is not null and r.expires_at < now() then return jsonb_build_object('error', 'expired'); end if;
  if s.signed_at is not null then return jsonb_build_object('error', 'already_signed'); end if;
  if exists (select 1 from public.signature_signers where request_id = r.id and sort < s.sort and signed_at is null) then return jsonb_build_object('error', 'not_your_turn'); end if;
  if r.require_code and s.verified_at is null then return jsonb_build_object('error', 'not_verified'); end if;
  if coalesce((p_sig->>'consent')::boolean, false) is not true then return jsonb_build_object('error', 'no_consent'); end if;
  t := p_sig->>'type'; f := p_sig->>'font'; txt := left(trim(coalesce(p_sig->>'text', '')), 120); img := p_sig->>'image';
  if t = 'typed' then
    if txt = '' or f not in ('Great Vibes', 'Allura', 'Dancing Script', 'Homemade Apple') then return jsonb_build_object('error', 'bad_signature'); end if;
    img := null;
  elsif t = 'drawn' then
    if img is null or img not like 'data:image/png;base64,%' or length(img) > 400000 then return jsonb_build_object('error', 'bad_signature'); end if;
    f := null;
  else return jsonb_build_object('error', 'bad_signature'); end if;
  update public.signature_signers set status = 'Signed', signed_at = now(), consent_at = now(), sig_type = t, sig_font = f, sig_text = nullif(txt, ''),
    sig_image = img, ip = p_ip, user_agent = left(p_ua, 300) where id = s.id;
  insert into public.signature_events (request_id, signer_id, action, detail, ip, user_agent)
    values (r.id, s.id, 'Signed', case when t = 'typed' then 'Typed signature (' || f || ')' else 'Drawn signature' end, p_ip, left(p_ua, 300));
  select count(*) into remaining from public.signature_signers where request_id = r.id and signed_at is null;
  if remaining = 0 then
    update public.signature_requests set status = 'Completed', completed_at = now() where id = r.id;
    insert into public.signature_events (request_id, action, detail) values (r.id, 'Completed', 'Everyone has signed');
  else
    select id into nxt from public.signature_signers where request_id = r.id and signed_at is null order by sort limit 1;
  end if;
  return jsonb_build_object('ok', true, 'completed', remaining = 0, 'request_id', r.id, 'next_signer_id', nxt);
end $$;

-- Everything the printer needs for the PDF, including the certificate. Requires the request's secret print key.
create or replace function public.print_payload(p_request uuid, p_key text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.signature_requests;
begin
  select * into r from public.signature_requests where id = p_request and print_key = p_key;
  if not found then return null; end if;
  return jsonb_build_object('code', r.code, 'status', r.status, 'kind', r.kind, 'snapshot', r.snapshot, 'snapshot_sha256', r.snapshot_sha256,
    'created_at', r.created_at, 'completed_at', r.completed_at,
    'signers', (select coalesce(jsonb_agg(jsonb_build_object('party', party, 'name', name, 'title', title, 'email', email, 'status', status,
        'sent_at', sent_at, 'viewed_at', viewed_at, 'verified_at', verified_at, 'verified_by', verified_by, 'consent_at', consent_at, 'signed_at', signed_at,
        'sig_type', sig_type, 'sig_font', sig_font, 'sig_text', sig_text, 'sig_image', sig_image, 'ip', ip, 'user_agent', user_agent) order by sort), '[]'::jsonb)
      from public.signature_signers where request_id = r.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'action', action, 'detail', detail) order by at), '[]'::jsonb)
      from public.signature_events where request_id = r.id));
end $$;

-- Public check: is this envelope / this PDF a genuine, completed Selah signature?
create or replace function public.verify_lookup(p_code text default null, p_pdf_sha256 text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.signature_requests;
begin
  if coalesce(p_pdf_sha256, '') <> '' then
    select * into r from public.signature_requests where signed_pdf_sha256 = lower(p_pdf_sha256) and status = 'Completed';
  elsif coalesce(p_code, '') <> '' then
    select * into r from public.signature_requests where code = upper(trim(p_code)) and kind = 'sign';
  end if;
  if not found or r.id is null then return jsonb_build_object('found', false); end if;
  return jsonb_build_object('found', true, 'matched', case when coalesce(p_pdf_sha256, '') <> '' then 'pdf' else 'code' end,
    'code', r.code, 'status', r.status, 'completed_at', r.completed_at,
    'number', r.snapshot->'doc'->>'number', 'title', r.snapshot->'doc'->>'title',
    'signed_pdf_sha256', r.signed_pdf_sha256,
    'signers', (select coalesce(jsonb_agg(jsonb_build_object('party', party, 'name', name, 'title', title, 'signed_at', signed_at, 'verified_by', verified_by) order by sort), '[]'::jsonb)
      from public.signature_signers where request_id = r.id));
end $$;

revoke execute on function public._sig_signers(uuid) from public, anon, authenticated;
grant execute on function public.sign_open(text, text, text), public.sign_verify_code(text, text, text, text), public.sign_submit(text, jsonb, text, text),
  public.print_payload(uuid, text), public.verify_lookup(text, text) to anon, authenticated;

/* ---------- Website lead alerts ---------- */
create or replace function public.notify_new_inquiry() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'selah_sync_secret';
  if s is null then return new; end if;
  perform net.http_post(
    url := 'https://portal.selahimpact.com/api/leads/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', s),
    body := jsonb_build_object('id', new.id),
    timeout_milliseconds := 5000);
  return new;
end $$;
revoke execute on function public.notify_new_inquiry() from public, anon, authenticated;
drop trigger if exists website_inquiries_notify on public.website_inquiries;
create trigger website_inquiries_notify after insert on public.website_inquiries for each row execute function public.notify_new_inquiry();
alter table public.website_inquiries add column if not exists alert_sent_at timestamptz;

-- Applied 2026-12-01 (esign_token_enc): encrypted copy of each signer's link token (server-only key), so reminders resend the same link.
alter table public.signature_signers add column if not exists token_enc text;

-- Applied 2026-12-01 (esign_print_signer_id): print_payload also returns each signer's id (shown as the Signer ID on the seal and certificate).
-- (Same function as above with 'id', id added to each signer object.)
