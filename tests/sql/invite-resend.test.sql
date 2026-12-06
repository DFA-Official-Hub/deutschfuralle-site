-- QA round 6: invite_token_fingerprint (service_role only) changes when a new invite token replaces the old one; never returns the token.
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$ begin if not coalesce(ok, false) then raise exception 'FAIL: %', msg; end if; raise notice 'ok - %', msg; end $$;
reset role;
alter table auth.users add column if not exists confirmation_token text, add column if not exists confirmation_sent_at timestamptz;
insert into auth.users (id, email, confirmation_token, confirmation_sent_at) values ('00000000-0000-0000-0000-0000000000e1', 'invite-r6@test.local', 'hash-one', '2026-12-06 16:59:46+00');
select set_config('dfa.fp1', public.invite_token_fingerprint('00000000-0000-0000-0000-0000000000e1'), false);
select pg_temp.check(current_setting('dfa.fp1') ~ '^[0-9a-f]{32}$' and current_setting('dfa.fp1') not like '%hash-one%', 'R6: fingerprint is an md5, not the token');
update auth.users set confirmation_token = 'hash-two', confirmation_sent_at = '2026-12-06 17:06:00+00' where id = '00000000-0000-0000-0000-0000000000e1';
select pg_temp.check(public.invite_token_fingerprint('00000000-0000-0000-0000-0000000000e1') <> current_setting('dfa.fp1'), 'R6: a new invite token changes the fingerprint (the old link is replaced)');
update auth.users set confirmation_token = '' where id = '00000000-0000-0000-0000-0000000000e1';
select pg_temp.check(public.invite_token_fingerprint('00000000-0000-0000-0000-0000000000e1') is null, 'R6: no pending token -> null (resend refuses to send)');
select pg_temp.check(public.invite_token_fingerprint('00000000-0000-0000-0000-0000000000ff') is null, 'R6: unknown account -> null');
select pg_temp.check(has_function_privilege('service_role', 'public.invite_token_fingerprint(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.invite_token_fingerprint(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.invite_token_fingerprint(uuid)', 'EXECUTE'), 'R6: fingerprint is service_role only');
delete from auth.users where id = '00000000-0000-0000-0000-0000000000e1';
