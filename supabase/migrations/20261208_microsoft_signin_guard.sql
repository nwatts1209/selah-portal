-- Microsoft (Azure / Entra ID) sign-in guard.  NOT APPLIED YET — apply before turning on the Azure provider.
--
-- Why: Supabase trusts the "email" a Microsoft account reports. Another company's Microsoft tenant can type ANY
-- email onto one of its users (the "nOAuth" problem). Supabase only knows the email is real when the token carries
-- the optional claim xms_edov = true ("email domain owner verified"); if the claim is missing it treats the email
-- as verified anyway. And our access rules are by email: handle_new_user() makes nathan@… an admin, and
-- client_contact_id() gives portal access to any signed-in person whose email matches a contact.
--
-- Rules enforced here, in the database, so a dashboard mistake can't open a hole:
--   1. Microsoft can never CREATE a portal account. It can only sign in to an account that already exists
--      (made by Invite To Portal or an emailed code, both of which prove the person owns the inbox).
--      → A brand-new Microsoft sign-in whose email matches a contact gets no account and no access.
--   2. A Microsoft identity can only be attached to an existing account when Microsoft proves the email's domain
--      belongs to that tenant (xms_edov true). If the optional claim isn't configured, linking fails closed.
-- Result: Microsoft sign-in can't make anyone an admin or a client; it is only a faster key for an existing account.

-- 1. No new accounts from Microsoft.
create or replace function public.block_microsoft_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data->>'provider', '') = 'azure' then
    raise exception 'Microsoft sign-in only works for an existing Selah account. Sign in with an emailed code first.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.block_microsoft_signup() from public, anon, authenticated;

drop trigger if exists before_auth_user_created_block_microsoft on auth.users;
create trigger before_auth_user_created_block_microsoft
  before insert on auth.users
  for each row execute function public.block_microsoft_signup();

-- 2. Only verified Microsoft emails can be linked (automatic linking on sign-in, or "Link" in Sign-In & Security).
--    Supabase keeps the token's extra claims under identity_data.custom_claims.
create or replace function public.require_verified_microsoft_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare edov text;
begin
  if new.provider = 'azure' then
    edov := lower(coalesce(new.identity_data->'custom_claims'->>'xms_edov', new.identity_data->>'xms_edov', ''));
    if edov not in ('true', '1') then
      raise exception 'Microsoft did not confirm this email address (xms_edov). Linking refused.'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.require_verified_microsoft_identity() from public, anon, authenticated;

drop trigger if exists before_identity_insert_require_verified_microsoft on auth.identities;
create trigger before_identity_insert_require_verified_microsoft
  before insert on auth.identities
  for each row execute function public.require_verified_microsoft_identity();

-- Check after applying (both should list one row):
--   select tgname from pg_trigger where tgname in ('before_auth_user_created_block_microsoft','before_identity_insert_require_verified_microsoft');
-- To undo:
--   drop trigger if exists before_auth_user_created_block_microsoft on auth.users;
--   drop trigger if exists before_identity_insert_require_verified_microsoft on auth.identities;
