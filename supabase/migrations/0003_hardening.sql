-- Innstramming: ikke-innloggede (anon) skal ikke kunne kalle funksjoner eller nå tabeller.
-- Triggerfunksjonene skal ikke kunne kalles direkte av noen.
revoke execute on function public.enforce_invite_only() from public, anon, authenticated;
revoke execute on function public.handle_new_user()     from public, anon, authenticated;

-- Brukes av RLS-reglene, så innloggede må fortsatt kunne kjøre dem.
revoke execute on function public.is_member(uuid)              from public, anon;
revoke execute on function public.is_user_in_group(uuid, uuid) from public, anon;
revoke execute on function public.shares_group_with(uuid)      from public, anon;
grant execute on function public.is_member(uuid)              to authenticated;
grant execute on function public.is_user_in_group(uuid, uuid) to authenticated;
grant execute on function public.shares_group_with(uuid)      to authenticated;

revoke all on all tables in schema public from anon;
revoke all on public.allowed_emails from authenticated;
