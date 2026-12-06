-- R4: the password chosen from a staff invite sends no "password changed" email (GoTrue stores a temporary password when the link is opened, then the chosen one);
-- every other password change still does. Also: the invite-pending state from auth fields, and the atomic 1-per-window send claim.
-- Own psql session. The stub schema has no pg_net, no auth.users password columns and a bare login_events, so this file adds
-- just enough of them (names and types as on production) and records every net.http_post call instead of making it.
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$ begin if not coalesce(ok, false) then raise exception 'FAIL: %', msg; end if; raise notice 'ok - %', msg; end $$;
create schema if not exists net;
create table if not exists public.net_calls (id serial primary key, body jsonb);
create or replace function net.http_post(url text, headers jsonb default '{}', body jsonb default '{}', timeout_milliseconds int default 1000) returns bigint language plpgsql as $$ begin insert into public.net_calls (body) values (body); return 1; end $$;
alter table public.login_events add column if not exists user_id uuid, add column if not exists email text, add column if not exists kind text not null default '', add column if not exists created_at timestamptz not null default now();   -- the stub keeps only the id
create table if not exists public.site_settings (key text primary key, value text, updated_at timestamptz default now());
insert into public.site_settings (key, value) values ('cron_token', 'test-token') on conflict (key) do nothing;
alter table auth.users add column if not exists encrypted_password text, add column if not exists invited_at timestamptz, add column if not exists last_sign_in_at timestamptz;
\i supabase/migrations/20261125230000_invite_first_password_quiet.sql
\i supabase/migrations/20261125230000_invite_first_password_quiet.sql
select pg_temp.check((select count(*) from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'dfa_pw_change') = 1, 'R4: trigger dfa_pw_change exists once (migration re-runnable)');
truncate public.net_calls;


-- 1. invited login. GoTrue: the invite leaves '' ; opening the link stores a temporary password ('' -> temp); the person then chooses theirs (temp -> chosen).
insert into auth.users (id, email, encrypted_password, invited_at) values ('00000000-0000-0000-0000-0000000004a1', 'Newstaff@Test.Local', '', now());
update auth.users set encrypted_password = 'temp-hash', last_sign_in_at = now() where id = '00000000-0000-0000-0000-0000000004a1';  -- GoTrue sets last_sign_in_at in the same request as the temp password
select pg_temp.check((select count(*) from public.net_calls) = 0, 'B23-1: the temporary password GoTrue stores when the invite is opened sends no email');
-- the security function writes login_ok / code_ok BEFORE the password is set (that was the v12 bug): it must not matter
insert into public.login_events (user_id, kind) values ('00000000-0000-0000-0000-0000000004a1', 'login_ok'), ('00000000-0000-0000-0000-0000000004a1', 'code_ok');
update auth.users set encrypted_password = 'chosen-1' where id = '00000000-0000-0000-0000-0000000004a1';
select pg_temp.check((select count(*) from public.net_calls) = 0, 'B23-1: login_ok / code_ok already on record, the password they choose is still quiet');
select pg_temp.check((select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004a1' and kind = 'pw_temp' and email = 'newstaff@test.local') = 1
  and (select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004a1' and kind = 'pw_first' and email = 'newstaff@test.local') = 1, 'R4: both steps are recorded (pw_temp, pw_first; lower-case email)');

-- 2. a second change is a real change: the notice goes out
update auth.users set encrypted_password = 'chosen-2' where id = '00000000-0000-0000-0000-0000000004a1';
select pg_temp.check((select count(*) from public.net_calls where body->>'action' = 'pw_changed' and body->>'user_id' = '00000000-0000-0000-0000-0000000004a1') = 1, 'B23-1: the second password change sends the notice');
update auth.users set encrypted_password = 'chosen-3' where id = '00000000-0000-0000-0000-0000000004a1';
select pg_temp.check((select count(*) from public.net_calls) = 2, 'B23-1: and so does every one after it');
select pg_temp.check((select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004a1' and kind in ('pw_temp','pw_first')) = 2, 'R4: no further pw_temp / pw_first events');

-- 3. a student (not invited) always gets the notice, even with no sign-in history
truncate public.net_calls;
insert into auth.users (id, email, encrypted_password) values ('00000000-0000-0000-0000-0000000004b1', 'student@test.local', 'hash-a');
update auth.users set encrypted_password = 'hash-b' where id = '00000000-0000-0000-0000-0000000004b1';
select pg_temp.check((select count(*) from public.net_calls) = 1, 'B23-1: a student password change emails');
select pg_temp.check((select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004b1' and kind in ('pw_temp','pw_first')) = 0, 'R4: no pw_temp / pw_first for a non-invited login');
-- a student whose password is empty and gets one: unchanged behaviour (notice), not the invite path
truncate public.net_calls;
insert into auth.users (id, email, encrypted_password) values ('00000000-0000-0000-0000-0000000004b2', 'student2@test.local', '');
update auth.users set encrypted_password = 'hash-s' where id = '00000000-0000-0000-0000-0000000004b2';
select pg_temp.check((select count(*) from public.net_calls) = 1 and (select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004b2') = 0, 'B23-1: a non-invited login that had an empty password is not treated as an invite');

-- 4. an invitee who ALREADY had a password (old is not empty, no pw_temp on record): the notice
truncate public.net_calls;
insert into auth.users (id, email, encrypted_password, invited_at) values ('00000000-0000-0000-0000-0000000004d1', 'second@test.local', 'h1', now());
update auth.users set encrypted_password = 'h2' where id = '00000000-0000-0000-0000-0000000004d1';
select pg_temp.check((select count(*) from public.net_calls) = 1 and (select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004d1') = 0, 'B23-1: an invitee who already had a password emails');

-- 5. NULL password (handled like empty for an invitee); null -> password for a non-invited row and unrelated updates send nothing, as before
truncate public.net_calls;
insert into auth.users (id, email, invited_at) values ('00000000-0000-0000-0000-0000000004e1', 'nullpw@test.local', now());
update auth.users set encrypted_password = 'temp', last_sign_in_at = now() where id = '00000000-0000-0000-0000-0000000004e1';
update auth.users set encrypted_password = 'mine' where id = '00000000-0000-0000-0000-0000000004e1';
select pg_temp.check((select count(*) from public.net_calls) = 0 and (select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004e1' and kind in ('pw_temp','pw_first')) = 2, 'B23-1: an invitee stored with a NULL password follows the same quiet path');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000004c1', 'oauth@test.local');
update auth.users set encrypted_password = 'hash-c' where id = '00000000-0000-0000-0000-0000000004c1';
update auth.users set email = 'oauth2@test.local' where id = '00000000-0000-0000-0000-0000000004b1';
select pg_temp.check((select count(*) from public.net_calls) = 0, 'R4: null -> password on a non-invited row and unrelated updates send nothing (unchanged behaviour)');

-- 6. a Forgot-password reset after the invite was completed still emails
truncate public.net_calls;
update auth.users set encrypted_password = 'reset' where id = '00000000-0000-0000-0000-0000000004e1';
select pg_temp.check((select count(*) from public.net_calls) = 1, 'B23-1: a reset after the password was chosen still emails');

-- 6b. T23-1: the second quiet change needs a pw_temp younger than 60 minutes AND last_sign_in_at within 120s of that pw_temp (no later sign-in) AND no pw_first.
-- Opening the invite is simulated by storing the temp password and setting last_sign_in_at; timestamps are then moved back so we don't have to wait.
-- 30 s after opening: still the real set-password flow, quiet
truncate public.net_calls;
insert into auth.users (id, email, encrypted_password, invited_at) values ('00000000-0000-0000-0000-0000000004f1', 't30s@test.local', '', now());
update auth.users set encrypted_password = 'temp-30', last_sign_in_at = now() - interval '30 seconds' where id = '00000000-0000-0000-0000-0000000004f1';
update public.login_events set created_at = now() - interval '30 seconds' where user_id = '00000000-0000-0000-0000-0000000004f1' and kind = 'pw_temp';
update auth.users set encrypted_password = 'chosen-30' where id = '00000000-0000-0000-0000-0000000004f1';
select pg_temp.check((select count(*) from public.net_calls) = 0 and (select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004f1' and kind = 'pw_first') = 1, 'T23-1: password set 30 seconds after the invite is opened is quiet (pw_first recorded)');

-- 45 min after opening: still inside the hour, last_sign_in still the invite session, quiet
truncate public.net_calls;
insert into auth.users (id, email, encrypted_password, invited_at) values ('00000000-0000-0000-0000-0000000004f2', 't45m@test.local', '', now());
update auth.users set encrypted_password = 'temp-45', last_sign_in_at = now() - interval '45 minutes' where id = '00000000-0000-0000-0000-0000000004f2';
update public.login_events set created_at = now() - interval '45 minutes' where user_id = '00000000-0000-0000-0000-0000000004f2' and kind = 'pw_temp';
update auth.users set encrypted_password = 'chosen-45' where id = '00000000-0000-0000-0000-0000000004f2';
select pg_temp.check((select count(*) from public.net_calls) = 0 and (select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004f2' and kind = 'pw_first') = 1, 'T23-1: password set 45 minutes after the invite is opened is still quiet');

-- Forgot 10 min later: recovery sign-in moves last_sign_in_at, so the 120s window is missed and the reset emails (no pw_first)
truncate public.net_calls;
insert into auth.users (id, email, encrypted_password, invited_at) values ('00000000-0000-0000-0000-0000000004f3', 'forgot10@test.local', '', now());
update auth.users set encrypted_password = 'temp-f10', last_sign_in_at = now() - interval '10 minutes' where id = '00000000-0000-0000-0000-0000000004f3';
update public.login_events set created_at = now() - interval '10 minutes' where user_id = '00000000-0000-0000-0000-0000000004f3' and kind = 'pw_temp';
update auth.users set last_sign_in_at = now() where id = '00000000-0000-0000-0000-0000000004f3';  -- recovery sign-in
update auth.users set encrypted_password = 'reset-f10' where id = '00000000-0000-0000-0000-0000000004f3';
select pg_temp.check((select count(*) from public.net_calls) = 1 and (select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004f3' and kind = 'pw_first') = 0, 'T23-1: a Forgot reset 10 minutes after opening the invite emails');

-- 3 h later, same session (last_sign_in_at still the invite): pw_temp is older than 60 minutes, so it emails
truncate public.net_calls;
insert into auth.users (id, email, encrypted_password, invited_at) values ('00000000-0000-0000-0000-0000000004f4', 'late3h@test.local', '', now());
update auth.users set encrypted_password = 'temp-3h', last_sign_in_at = now() - interval '3 hours' where id = '00000000-0000-0000-0000-0000000004f4';
update public.login_events set created_at = now() - interval '3 hours' where user_id = '00000000-0000-0000-0000-0000000004f4' and kind = 'pw_temp';
update auth.users set encrypted_password = 'stolen-3h' where id = '00000000-0000-0000-0000-0000000004f4';
select pg_temp.check((select count(*) from public.net_calls) = 1 and (select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004f4' and kind = 'pw_first') = 0, 'T23-1: a password set 3 hours later (same session) emails');


-- 7. invite state comes from the auth fields, not login_events
insert into auth.users (id, email, encrypted_password, invited_at) values
  ('00000000-0000-0000-0000-0000000005a1', 'p1@test.local', '', now()),                                  -- pending
  ('00000000-0000-0000-0000-0000000005a2', 'p2@test.local', '', now()),                                  -- opened link, password stored -> not pending
  ('00000000-0000-0000-0000-0000000005a3', 'p3@test.local', '', now()),                                  -- signed in -> not pending
  ('00000000-0000-0000-0000-0000000005a4', 'p4@test.local', '', now()),                                  -- not staff -> not pending
  ('00000000-0000-0000-0000-0000000005a5', 'p5@test.local', null, now());                                -- NULL password, pending
update auth.users set encrypted_password = 'x' where id = '00000000-0000-0000-0000-0000000005a2';
update auth.users set last_sign_in_at = now() where id = '00000000-0000-0000-0000-0000000005a3';
insert into public.profiles (id, username, role) values
  ('00000000-0000-0000-0000-0000000005a1','pend1','staff'),('00000000-0000-0000-0000-0000000005a2','pend2','staff'),('00000000-0000-0000-0000-0000000005a3','pend3','staff'),
  ('00000000-0000-0000-0000-0000000005a4','pend4','user'),('00000000-0000-0000-0000-0000000005a5','pend5','staff');
insert into public.login_events (user_id, kind) values ('00000000-0000-0000-0000-0000000005a1', 'login_ok');   -- login_events must not change the answer
select pg_temp.check(public.invite_is_pending('00000000-0000-0000-0000-0000000005a1') and public.invite_is_pending('00000000-0000-0000-0000-0000000005a5'), 'a. staff, never signed in, no password: pending (empty or NULL password, login_events ignored)');
select pg_temp.check(not public.invite_is_pending('00000000-0000-0000-0000-0000000005a2') and not public.invite_is_pending('00000000-0000-0000-0000-0000000005a3'), 'a. a stored password or a sign-in: not pending');
select pg_temp.check(not public.invite_is_pending('00000000-0000-0000-0000-0000000005a4') and not public.invite_is_pending('00000000-0000-0000-0000-0000000004b1') and not public.invite_is_pending(gen_random_uuid()), 'a. not staff / not invited / unknown account: not pending');
select pg_temp.check((select array_agg(x order by x) from public.invite_pending_ids() x where x::text like '00000000-0000-0000-0000-0000000005a%') = array['00000000-0000-0000-0000-0000000005a1','00000000-0000-0000-0000-0000000005a5']::uuid[], 'a. invite_pending_ids lists exactly the pending ones');

-- 8. the 1-per-window claim
select pg_temp.check(public.invite_send_claim('00000000-0000-0000-0000-0000000005a1') = 0, 'a. first claim: allowed');
select pg_temp.check(public.invite_send_claim('00000000-0000-0000-0000-0000000005a1') between 1 and 300, 'a. second claim inside the window: refused with the seconds to wait');
update public.staff_invite_sends set sent_at = now() - interval '301 seconds' where user_id = '00000000-0000-0000-0000-0000000005a1';
select pg_temp.check(public.invite_send_claim('00000000-0000-0000-0000-0000000005a1') = 0, 'a. after the window: allowed again');
select pg_temp.check(public.invite_send_claim('00000000-0000-0000-0000-0000000005a5') = 0 and public.invite_send_claim('00000000-0000-0000-0000-0000000005a1') > 0, 'a. the limit is per account');
select public.invite_send_release('00000000-0000-0000-0000-0000000005a1');
select pg_temp.check(public.invite_send_claim('00000000-0000-0000-0000-0000000005a1') = 0, 'a. a released claim (the email failed) can be taken again at once');

-- 9. grants: only service_role may call the helpers or touch the table
select pg_temp.check(has_function_privilege('service_role','public.invite_send_claim(uuid,integer)','execute') and has_function_privilege('service_role','public.invite_is_pending(uuid)','execute')
  and has_function_privilege('service_role','public.invite_pending_ids()','execute') and has_function_privilege('service_role','public.invite_send_release(uuid)','execute'), 'service_role can call the invite helpers');
select pg_temp.check(not has_function_privilege('anon','public.invite_send_claim(uuid,integer)','execute') and not has_function_privilege('authenticated','public.invite_send_claim(uuid,integer)','execute')
  and not has_function_privilege('anon','public.invite_is_pending(uuid)','execute') and not has_function_privilege('authenticated','public.invite_is_pending(uuid)','execute')
  and not has_function_privilege('authenticated','public.invite_pending_ids()','execute') and not has_function_privilege('authenticated','public.invite_send_release(uuid)','execute'), 'anon and authenticated cannot call the invite helpers');
select pg_temp.check(not has_table_privilege('anon','public.staff_invite_sends','select') and not has_table_privilege('authenticated','public.staff_invite_sends','select')
  and not has_table_privilege('authenticated','public.staff_invite_sends','truncate') and has_table_privilege('service_role','public.staff_invite_sends','insert'), 'staff_invite_sends: service_role only');
select pg_temp.check((select relrowsecurity from pg_class where oid = 'public.staff_invite_sends'::regclass), 'staff_invite_sends: RLS on');
