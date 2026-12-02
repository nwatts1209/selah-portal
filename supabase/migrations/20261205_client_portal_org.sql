-- Client Portal: the business's public details for the client side.
-- Clients cannot read org_settings directly (it also holds rates, fees and notification settings),
-- so this returns only the public-facing values the portal needs: company name, website, portal address,
-- contact email/phone and the consultant's name and title (the document signer in Company Profile).
create or replace function public.client_org_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.client_company_id() is null then null else (
    select jsonb_build_object(
      'company_name', o.company_name, 'tagline', o.tagline, 'website', o.website, 'portal_url', o.portal_url,
      'email', o.email, 'system_email', o.system_email, 'phone', o.phone,
      'consultant_name', o.signer_name, 'consultant_title', o.signer_title)
    from public.org_settings o where o.id = 1) end
$$;
revoke all on function public.client_org_info() from public, anon;
grant execute on function public.client_org_info() to authenticated;
