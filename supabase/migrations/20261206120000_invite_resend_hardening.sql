-- QA round 6 (Dec 6): Resend invite must provably replace the previous link.
-- invite_token_fingerprint returns a one-way fingerprint of the pending invite token (md5 of the stored hash + its send time),
-- never the token. The admission function reads it before and after generateLink: if it did not change, the old link would
-- still work, so nothing is sent and the admin gets a fixed error. service_role only. Re-runnable.
create or replace function public.invite_token_fingerprint(p_user uuid) returns text
language plpgsql stable security definer set search_path to '' as $$
declare fp text;
begin
  select md5(coalesce(u.confirmation_token, '') || '|' || coalesce(u.confirmation_sent_at::text, '')) into fp
    from auth.users u where u.id = p_user and coalesce(u.confirmation_token, '') <> '';
  return fp;  -- null: no pending invite token
end $$;
revoke execute on function public.invite_token_fingerprint(uuid) from public, anon, authenticated;
grant execute on function public.invite_token_fingerprint(uuid) to service_role;
