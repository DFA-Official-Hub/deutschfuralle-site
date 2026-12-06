-- QA round 3 (P0): the staff invite / role change runs as service_role, which has no USAGE on schema private.
-- Runs in its OWN psql session on purpose: plpgsql caches parsed expressions per connection, so a session that already ran
-- the guard as another role would hide the bug. Run with tests/sql/run.sh (needs a local Postgres).
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', u, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'email', 'x@test.local', 'email_verified', true)::text, false);
end $$;
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$ begin if not coalesce(ok, false) then raise exception 'FAIL: %', msg; end if; raise notice 'ok - %', msg; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'inv-admin@test.local'), ('00000000-0000-0000-0000-0000000000c1', 'inv-user@test.local');
insert into public.profiles (id, username, full_name, role) values ('00000000-0000-0000-0000-0000000000a1', 'invadmin', 'Inv Admin', 'admin'), ('00000000-0000-0000-0000-0000000000c1', 'invuser', 'Inv User', 'user');

select pg_temp.check(not has_schema_privilege('service_role', 'private', 'USAGE'), 'R3: schema private is not granted to service_role');  -- (live grants anon USAGE on purpose: the reviews_select anon policy calls private.is_admin())
-- what the invite does: create the login (+ profile), then promote to staff, all as service_role
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'invitee@test.local');
insert into public.profiles (id, username, full_name) values ('00000000-0000-0000-0000-0000000000f1', 'invitee1', 'Invitee One');
set role service_role;
update public.profiles set role = 'staff', full_name = 'Invitee One' where id = '00000000-0000-0000-0000-0000000000f1';
reset role;
select pg_temp.check((select role from public.profiles where id = '00000000-0000-0000-0000-0000000000f1') = 'staff', 'R3: service_role can promote an invited login to staff (no "permission denied for schema private")');
select pg_temp.check((select count(*) from public.staff_permissions where user_id = '00000000-0000-0000-0000-0000000000f1') = 1
  and not (select view_students or see_contacts or edit_student_info or add_students or record_payments or open_payment_slips or discounts_refunds or batches or attendance or notes_tags or reminders or documents_emails or export or view_activity or disabled from public.staff_permissions where user_id = '00000000-0000-0000-0000-0000000000f1'), 'R3: the invited staff member starts with every permission off');
-- the function then writes the chosen preset as service_role
set role service_role;
update public.staff_permissions set view_students = true, batches = true, attendance = true, notes_tags = true, updated_by = '00000000-0000-0000-0000-0000000000a1' where user_id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles set role = 'user' where id = '00000000-0000-0000-0000-0000000000f1';
reset role;
select pg_temp.check((select role from public.profiles where id = '00000000-0000-0000-0000-0000000000f1') = 'user', 'R3: service_role can also change the role back');
-- the guard still stops everyone else: a signed-in non-admin cannot change a role, an admin can
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1'); set role authenticated;
do $$ begin update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c1'; raise exception 'user promoted self'; exception when others then if sqlerrm like 'user promoted%' then raise; end if; end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1'); set role authenticated;
update public.profiles set role = 'staff' where id = '00000000-0000-0000-0000-0000000000f1';
reset role;
select pg_temp.check((select role from public.profiles where id = '00000000-0000-0000-0000-0000000000f1') = 'staff', 'R3: an admin can still change roles; a plain user cannot');
select pg_temp.as_user('');
delete from public.profiles where id in ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1'); delete from auth.users where id in ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1');
