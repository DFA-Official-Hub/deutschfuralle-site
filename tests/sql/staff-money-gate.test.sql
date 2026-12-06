-- Money gate (R5): fee_adjustments is readable by admins and by staff with record_payments or discounts_refunds; not by view_students alone.
-- Runs after admin-portal-upgrade.test.sql in the same database (uses its admin A, staff S and TEST Student rows).
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', u, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'email', (select email from auth.users where id = nullif(u, '')::uuid), 'email_verified', true)::text, false);
end $$;
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$ begin if not coalesce(ok, false) then raise exception 'FAIL: %', msg; end if; raise notice 'ok - %', msg; end $$;
reset role;
update public.profiles set role = 'staff' where id = '00000000-0000-0000-0000-00000000000b';
insert into public.staff_permissions (user_id) values ('00000000-0000-0000-0000-00000000000b') on conflict (user_id) do nothing;
insert into public.fee_adjustments (enrollment_id, kind, amount, reason, approved_by) select id, 'discount', 1, 'R5 money gate', 'Ali' from public.enrollments where full_name = 'TEST Other'
  and not exists (select 1 from public.fee_adjustments);
select pg_temp.check((select count(*) from public.fee_adjustments) > 0, 'Money gate: there is an adjustment to read');
-- Teacher preset: view_students, batches, attendance, notes_tags
update public.staff_permissions set view_students = true, batches = true, attendance = true, notes_tags = true, record_payments = false, discounts_refunds = false, disabled = false where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select pg_temp.check((select count(*) from public.fee_adjustments) = 0, 'Money gate: Teacher (view_students only) reads no discounts or refunds');
reset role;
update public.staff_permissions set record_payments = true where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select pg_temp.check((select count(*) from public.fee_adjustments) > 0, 'Money gate: staff with record_payments (Front desk) read adjustments');
reset role;
update public.staff_permissions set record_payments = false, discounts_refunds = true where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select pg_temp.check((select count(*) from public.fee_adjustments) > 0, 'Money gate: staff with discounts_refunds read adjustments');
reset role;
update public.staff_permissions set disabled = true where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select pg_temp.check((select count(*) from public.fee_adjustments) = 0, 'Money gate: disabled staff read nothing');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select pg_temp.check((select count(*) from public.fee_adjustments) > 0, 'Money gate: admin reads adjustments');
reset role;
update public.staff_permissions set disabled = false, discounts_refunds = false where user_id = '00000000-0000-0000-0000-00000000000b';
