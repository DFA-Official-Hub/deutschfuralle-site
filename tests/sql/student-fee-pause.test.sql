-- Money gate F1: student_fee_pause (reminder pause, until, reason) is readable/writable only by admins, record_payments staff,
-- or reminders staff who can also see money. student_meta no longer has the pause columns.
-- Runs after admin-portal-upgrade.test.sql and staff-money-gate.test.sql in the same database (admin A, staff S, TEST rows 1 and 2).
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', u, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'email', (select email from auth.users where id = nullif(u, '')::uuid), 'email_verified', true)::text, false);
end $$;
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$ begin if not coalesce(ok, false) then raise exception 'FAIL: %', msg; end if; raise notice 'ok - %', msg; end $$;
reset role;

-- 1) the copy: put the old columns back with a value, re-apply the migration, the value moves and the columns go away
select pg_temp.as_user('');
alter table public.student_meta add column if not exists reminders_paused boolean not null default false, add column if not exists reminders_paused_until date, add column if not exists pause_reason text;
insert into public.student_meta (enrollment_id, reminders_paused, reminders_paused_until, pause_reason) values (2, true, '2027-02-01', 'owes 40000 promised friday')
  on conflict (enrollment_id) do update set reminders_paused = true, reminders_paused_until = '2027-02-01', pause_reason = 'owes 40000 promised friday';
\ir ../../supabase/migrations/20261126100000_student_fee_pause.sql
select pg_temp.check((select reminders_paused and reminders_paused_until = '2027-02-01' and pause_reason = 'owes 40000 promised friday' from public.student_fee_pause where enrollment_id = 2), 'F1: the migration copies existing pause values into student_fee_pause');
select pg_temp.check(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'student_meta' and column_name in ('reminders_paused', 'reminders_paused_until', 'pause_reason')), 'F1: the old student_meta pause columns are dropped after the copy');
select pg_temp.check(exists (select 1 from public.student_meta where enrollment_id = 2), 'F1: the student_meta row itself (tags, test mark) stays');
select pg_temp.check(has_table_privilege('authenticated', 'public.student_fee_pause', 'SELECT,INSERT,UPDATE') and not has_table_privilege('authenticated', 'public.student_fee_pause', 'DELETE')
  and not has_table_privilege('anon', 'public.student_fee_pause', 'SELECT'), 'F1: authenticated may select/insert/update (RLS decides), never delete; anon nothing');

-- 2) every non-money flag ON, money flags OFF: reads no pause data, cannot write it
update public.profiles set role = 'staff' where id = '00000000-0000-0000-0000-00000000000b';
insert into public.staff_permissions (user_id) values ('00000000-0000-0000-0000-00000000000b') on conflict (user_id) do nothing;
update public.staff_permissions set view_students = true, see_contacts = true, edit_student_info = true, add_students = true, open_payment_slips = true, batches = true, attendance = true,
  notes_tags = true, reminders = true, documents_emails = true, export = true, view_activity = true, record_payments = false, discounts_refunds = false, disabled = false
  where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select pg_temp.check((select count(*) from public.student_fee_pause) = 0, 'F1: staff with every non-money flag (reminders included) read no pause rows');
select pg_temp.check(not private.can_see_money() and not private.can_fee_pause(), 'F1: can_see_money / can_fee_pause are false without record_payments or discounts_refunds');
update public.student_fee_pause set reminders_paused = false;
do $$ begin insert into public.student_fee_pause (enrollment_id, reminders_paused) values (1, false) on conflict (enrollment_id) do nothing; raise exception 'non-money staff wrote a pause'; exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.check((select reminders_paused from public.student_fee_pause where enrollment_id = 2), 'F1: non-money staff cannot resume (update touches nothing)');

-- 3) Teacher preset (view_students, batches, attendance, notes_tags) reads no pause data
update public.staff_permissions set see_contacts = false, edit_student_info = false, add_students = false, open_payment_slips = false, reminders = false, documents_emails = false, export = false, view_activity = false
  where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select pg_temp.check((select count(*) from public.student_fee_pause) = 0, 'F1: Teacher reads no pause data');
select pg_temp.check((select count(*) from public.student_meta) > 0, 'F1: Teacher still reads student_meta (tags), which has no pause fields now');
reset role;

-- 4) reminders + discounts_refunds: reads and writes; record_payments alone: reads; disabled: nothing; admin: reads
update public.staff_permissions set reminders = true, discounts_refunds = true where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select pg_temp.check((select count(*) from public.student_fee_pause) = 2, 'F1: reminders + money staff read pause rows');
update public.student_fee_pause set reminders_paused = false where enrollment_id = 2;
reset role;
select pg_temp.check((select not reminders_paused and reminders_paused_until is null and pause_reason is null from public.student_fee_pause where enrollment_id = 2), 'F1: resuming clears until and reason');
select pg_temp.check((select count(*) from public.admin_activity where enrollment_id = 2 and action = 'reminders_resumed') = 1, 'F1: resume is logged');
update public.staff_permissions set reminders = false, discounts_refunds = false, record_payments = true where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select pg_temp.check((select count(*) from public.student_fee_pause) = 2, 'F1: record_payments staff read pause rows');
reset role;
update public.staff_permissions set disabled = true where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select pg_temp.check((select count(*) from public.student_fee_pause) = 0, 'F1: disabled staff read no pause rows');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select pg_temp.check((select count(*) from public.student_fee_pause) = 2, 'F1: admin reads pause rows');
reset role;
update public.staff_permissions set disabled = false, record_payments = false where user_id = '00000000-0000-0000-0000-00000000000b';
