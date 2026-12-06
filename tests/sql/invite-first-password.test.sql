-- R4: the first password chosen from a staff invite sends no "password changed" email; every other password change still does.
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
alter table auth.users add column if not exists encrypted_password text, add column if not exists invited_at timestamptz;
\i supabase/migrations/20261125230000_invite_first_password_quiet.sql
\i supabase/migrations/20261125230000_invite_first_password_quiet.sql
select pg_temp.check((select count(*) from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'dfa_pw_change') = 1, 'R4: trigger dfa_pw_change exists once (migration re-runnable)');
truncate public.net_calls;

-- 1. invited login, first password (the invite leaves an empty password): no email, one 'pw_first' event
insert into auth.users (id, email, encrypted_password, invited_at) values ('00000000-0000-0000-0000-0000000004a1', 'Newstaff@Test.Local', '', now());
update auth.users set encrypted_password = 'hash-1' where id = '00000000-0000-0000-0000-0000000004a1';
select pg_temp.check((select count(*) from public.net_calls) = 0, 'R4: first password from an invite sends no "password changed" email');
select pg_temp.check((select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004a1' and kind = 'pw_first' and email = 'newstaff@test.local') = 1, 'R4: the first password is still recorded (pw_first, lower-case email)');

-- 2. once the person has signed in, a change is a real change: the notice goes out
insert into public.login_events (user_id, kind) values ('00000000-0000-0000-0000-0000000004a1', 'login_ok');
update auth.users set encrypted_password = 'hash-2' where id = '00000000-0000-0000-0000-0000000004a1';
select pg_temp.check((select count(*) from public.net_calls where body->>'action' = 'pw_changed' and body->>'user_id' = '00000000-0000-0000-0000-0000000004a1') = 1, 'R4: after the first sign-in, a password change sends the notice');

-- 3. a normal (not invited) login always gets the notice, even with no sign-in history
truncate public.net_calls;
insert into auth.users (id, email, encrypted_password) values ('00000000-0000-0000-0000-0000000004b1', 'student@test.local', 'hash-a');
update auth.users set encrypted_password = 'hash-b' where id = '00000000-0000-0000-0000-0000000004b1';
select pg_temp.check((select count(*) from public.net_calls) = 1, 'R4: a non-invited login still gets the notice');
select pg_temp.check((select count(*) from public.login_events where user_id = '00000000-0000-0000-0000-0000000004b1' and kind = 'pw_first') = 0, 'R4: no pw_first event for a non-invited login');

-- 4. a password set on a row that had none at all (null), and an unrelated update, send nothing
truncate public.net_calls;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000004c1', 'oauth@test.local');
update auth.users set encrypted_password = 'hash-c' where id = '00000000-0000-0000-0000-0000000004c1';
update auth.users set email = 'oauth2@test.local' where id = '00000000-0000-0000-0000-0000000004b1';
select pg_temp.check((select count(*) from public.net_calls) = 0, 'R4: null -> password and unrelated updates send nothing (unchanged behaviour)');

-- 5. an invited login that only used an email code (code_ok) has signed in too
truncate public.net_calls;
insert into auth.users (id, email, encrypted_password, invited_at) values ('00000000-0000-0000-0000-0000000004d1', 'second@test.local', 'h1', now());
insert into public.login_events (user_id, kind) values ('00000000-0000-0000-0000-0000000004d1', 'code_ok');
update auth.users set encrypted_password = 'h2' where id = '00000000-0000-0000-0000-0000000004d1';
select pg_temp.check((select count(*) from public.net_calls) = 1, 'R4: invited login with a sign-in on record gets the notice');
