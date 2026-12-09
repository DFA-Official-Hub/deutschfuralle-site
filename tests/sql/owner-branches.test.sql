-- Owner -> admins -> staff (20261207090000_owner_admin_branches.sql). Run with tests/sql/run.sh.
-- People: owner O (role admin), admin A (branch 9001), admin B (branch 9002), staff SA (A's team), staff SB (B's team),
-- staff SO (owner's team), plain user U. Students: eA, eB, eO (owner), eU (unassigned).
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', u, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'email', (select email from auth.users where id = nullif(u, '')::uuid), 'email_verified', true)::text, false);
  perform set_config('request.headers', '{}', false);
end $$;
create or replace function pg_temp.hdr(b text) returns void language plpgsql as $$ begin
  perform set_config('request.headers', case when b is null then '{}' else json_build_object('x-dfa-branches', b)::text end, false);
end $$;
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$ begin if not coalesce(ok, false) then raise exception 'FAIL: %', msg; end if; raise notice 'ok - %', msg; end $$;
-- true when the statement fails (RLS / guard), false when it runs
create or replace function pg_temp.fails(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;
-- the SQLSTATE of the error (null when the statement succeeds), so a test can tell WHICH rule refused it
create or replace function pg_temp.errstate(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlstate; end $$;
create or replace function pg_temp.n(q text) returns bigint language plpgsql as $$ declare r bigint; begin execute q into r; return r; end $$;

reset role;
select private.unassigned_branch() as un, private.owner_branch() as ob \gset
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000f0001', 'owner.br@test.local'), ('00000000-0000-0000-0000-0000000f0002', 'admina.br@test.local'),
 ('00000000-0000-0000-0000-0000000f0003', 'adminb.br@test.local'), ('00000000-0000-0000-0000-0000000f0004', 'staffa.br@test.local'),
 ('00000000-0000-0000-0000-0000000f0005', 'staffb.br@test.local'), ('00000000-0000-0000-0000-0000000f0006', 'staffo.br@test.local'),
 ('00000000-0000-0000-0000-0000000f0007', 'user.br@test.local');
insert into public.profiles (id, username, full_name, role) values
 ('00000000-0000-0000-0000-0000000f0001', 'br_owner', 'Owner Br', 'admin'), ('00000000-0000-0000-0000-0000000f0002', 'br_admina', 'Admin A', 'staff'),
 ('00000000-0000-0000-0000-0000000f0003', 'br_adminb', 'Admin B', 'staff'), ('00000000-0000-0000-0000-0000000f0004', 'br_staffa', 'Staff A', 'staff'),
 ('00000000-0000-0000-0000-0000000f0005', 'br_staffb', 'Staff B', 'staff'), ('00000000-0000-0000-0000-0000000f0006', 'br_staffo', 'Staff O', 'staff'),
 ('00000000-0000-0000-0000-0000000f0007', 'br_user', 'User Br', 'user');
insert into public.branches (id, kind, name, admin_user) values (9001, 'admin', 'TEST Branch A', '00000000-0000-0000-0000-0000000f0002'), (9002, 'admin', 'TEST Branch B', '00000000-0000-0000-0000-0000000f0003');
update public.staff_permissions set branch_id = 9001 where user_id in ('00000000-0000-0000-0000-0000000f0002', '00000000-0000-0000-0000-0000000f0004');
update public.staff_permissions set branch_id = 9002 where user_id in ('00000000-0000-0000-0000-0000000f0003', '00000000-0000-0000-0000-0000000f0005');
-- staff get every flag (so only the branch limits them)
update public.staff_permissions set view_students = true, see_contacts = true, record_payments = true, discounts_refunds = true, batches = true, attendance = true,
  notes_tags = true, reminders = true, documents_emails = true, view_activity = true
 where user_id in ('00000000-0000-0000-0000-0000000f0004', '00000000-0000-0000-0000-0000000f0005', '00000000-0000-0000-0000-0000000f0006');

select pg_temp.check((select count(*) from public.branches where kind = 'owner') = 1 and (select count(*) from public.branches where kind = 'unassigned') = 1, 'one owner branch and one Unassigned branch exist');
select pg_temp.check((select branch_id from public.staff_permissions where user_id = '00000000-0000-0000-0000-0000000f0006') = private.owner_branch(), 'a new staff member joins the owner''s team by default');
select pg_temp.check((select count(*) from public.enrollments where branch_id is distinct from private.owner_branch()) = 0, 'backfill: every existing student belongs to the owner');
select pg_temp.check((select code from public.branches where id = 9001) ~ '^[a-f0-9]{16}$' and (select code from public.branches where kind = 'unassigned') is null, 'each admin gets an opaque 16-char link code; Unassigned has none');

-- students + rows in every related table
insert into public.batches (id, code, course_code, start_date, branch_id) overriding system value values (9101, 'TBRA-1', 'a1-normal', '2026-12-01', 9001), (9102, 'TBRB-1', 'a1-normal', '2026-12-01', 9002);
insert into public.enrollments (email, full_name, course_code, status, start_date, fee_total, branch_id, batch_id, source_ref) values
 ('ea@test.local', 'TEST eA', 'a1-normal', 'active', '2026-12-01', 25000, 9001, 9101, 'br-ea'),
 ('eb@test.local', 'TEST eB', 'a1-normal', 'active', '2026-12-01', 25000, 9002, 9102, 'br-eb'),
 ('eu@test.local', 'TEST eU', 'a1-normal', 'pending', null, null, private.unassigned_branch(), null, 'br-eu');
insert into public.enrollments (email, full_name, course_code, source_ref) values ('eo@test.local', 'TEST eO', 'a1-normal', 'br-eo');
select pg_temp.check((select branch_id from public.enrollments where source_ref = 'br-eo') = private.owner_branch(), 'a student added without a branch (owner, no header) goes to the owner');
do $$
declare r record;
begin
  for r in select id from public.enrollments where source_ref in ('br-ea', 'br-eb', 'br-eu', 'br-eo') loop
    insert into public.payments (enrollment_id, amount, installment_no, branch_id) values (r.id, 1000, 1, 9002);   -- branch_id given wrongly on purpose
    insert into public.fee_adjustments (enrollment_id, kind, amount, reason, approved_by) values (r.id, 'discount', 100, 'TEST', 'TEST');
    insert into public.student_meta (enrollment_id, tags) values (r.id, '{brtest}');
    insert into public.student_notes (enrollment_id, body, created_by) values (r.id, 'TEST note', '00000000-0000-0000-0000-0000000f0001');
    insert into public.student_fee_pause (enrollment_id, reminders_paused) values (r.id, true);
    insert into public.email_log (enrollment_id, kind, to_email, status) values (r.id, 'test', 'x@test.local', 'sent');
    insert into public.enrollment_audit (enrollment_id, kind) values (r.id, 'student_info');
    insert into public.doc_jobs (enrollment_id, kind) values (r.id, 'admission');
    insert into public.admin_activity (enrollment_id, action, summary) values (r.id, 'test', 'TEST');
  end loop;
end $$;
insert into public.class_sessions (id, batch_id, session_date, status) overriding system value values (9201, 9101, '2026-12-02', 'held'), (9202, 9102, '2026-12-02', 'held');
insert into public.attendance (session_id, enrollment_id, status) select 9201, id, 'present' from public.enrollments where source_ref = 'br-ea';
insert into public.attendance (session_id, enrollment_id, status) select 9202, id, 'present' from public.enrollments where source_ref = 'br-eb';

select pg_temp.check((select p.branch_id from public.payments p join public.enrollments e on e.id = p.enrollment_id where e.source_ref = 'br-ea') = 9001,
  'child rows always take the branch of their student (a wrong branch_id is overwritten)');
select pg_temp.check((select branch_id from public.class_sessions where id = 9202) = 9002, 'a class takes the branch of its batch');
select pg_temp.check((select a.branch_id from public.admin_activity a join public.enrollments e on e.id = a.enrollment_id where e.source_ref = 'br-eb' limit 1) = 9002, 'activity takes the branch of its student');

-- 1) isolation, table by table ----------------------------------------------------------------------------------------
do $$
declare t text; who record; c_a bigint; c_b bigint; c_o bigint; c_u bigint;
begin
  for who in select * from (values
      ('00000000-0000-0000-0000-0000000f0002', 'admin A', true), ('00000000-0000-0000-0000-0000000f0003', 'admin B', false),
      ('00000000-0000-0000-0000-0000000f0004', 'staff of A', true), ('00000000-0000-0000-0000-0000000f0005', 'staff of B', false)) v(uid, label, is_a) loop
    perform pg_temp.as_user(who.uid);
    foreach t in array array['payments','fee_adjustments','student_fee_pause','student_meta','student_notes','attendance'] loop
      execute 'set local role authenticated';
      execute format('select count(*) filter (where e.source_ref = ''br-ea''), count(*) filter (where e.source_ref = ''br-eb''), count(*) filter (where e.source_ref = ''br-eo''), count(*) filter (where e.source_ref = ''br-eu'') from public.%I x join public.enrollments e on e.id = x.enrollment_id', t)
        into c_a, c_b, c_o, c_u;
      execute 'reset role';
      -- staff cannot read enrollments directly, so count by enrollment ids with a definer-free join via the row's own branch
      if who.label like 'staff%' then
        execute 'set local role authenticated';
        execute format('select count(*) filter (where branch_id = 9001), count(*) filter (where branch_id = 9002), count(*) filter (where branch_id = private.owner_branch()), count(*) filter (where branch_id = private.unassigned_branch()) from public.%I', t)
          into c_a, c_b, c_o, c_u;
        execute 'reset role';
      end if;
      if who.label like 'staff%' and t = 'payments' then
        if c_a + c_b + c_o + c_u <> 0 then raise exception 'FAIL: staff read payments directly'; end if;
      elsif who.is_a then
        if not (c_a > 0 and c_b = 0 and c_o = 0 and c_u = 0) then raise exception 'FAIL: % reads % outside branch A (%/%/%/%)', who.label, t, c_a, c_b, c_o, c_u; end if;
      else
        if not (c_b > 0 and c_a = 0 and c_o = 0 and c_u = 0) then raise exception 'FAIL: % reads % outside branch B (%/%/%/%)', who.label, t, c_a, c_b, c_o, c_u; end if;
      end if;
    end loop;
  end loop;
  raise notice 'ok - admins read payments of their own branch only; admins and their staff read discounts, pauses, tags, notes and attendance of their own branch only';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000f0002'); set role authenticated;
select pg_temp.check((select count(*) from public.enrollments where source_ref like 'br-%') = 1 and (select source_ref from public.enrollments where source_ref like 'br-%') = 'br-ea', 'admin A reads only branch A students');
select pg_temp.check((select count(*) from public.batches where id in (9101, 9102)) = 1 and (select count(*) from public.class_sessions where id in (9201, 9202)) = 1, 'admin A reads only branch A batches and classes');
select pg_temp.check((select count(*) from public.admin_activity where branch_id <> 9001) = 0 and (select count(*) from public.email_log where branch_id is distinct from 9001) = 0
  and (select count(*) from public.enrollment_audit where branch_id <> 9001) = 0, 'admin A reads activity, email log and audit of branch A only');
select pg_temp.check((select count(*) from public.branches) = 1 and (select id from public.branches) = 9001, 'admin A sees only their own branch row (code for their link), not other admins or the owner');
select pg_temp.check((select count(*) from public.staff_permissions where user_id in ('00000000-0000-0000-0000-0000000f0005', '00000000-0000-0000-0000-0000000f0006')) = 0
  and (select count(*) from public.staff_permissions where user_id = '00000000-0000-0000-0000-0000000f0004') = 1, 'admin A sees their own team''s permissions only');
select pg_temp.check((select count(*) from public.profiles where id <> auth.uid()) = 0, 'admin A cannot list website accounts (profiles stay owner-only)');
select pg_temp.check((select count(*) from public.account_meta) = 0 and (select count(*) from public.login_events) = 0, 'admin A cannot read account marks or login events');
select pg_temp.check(not private.is_admin() and private.is_branch_admin() and private.staff_can('record_payments') and private.can_see_money(), 'admin A is not the owner, but has every flag inside the branch');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000f0004'); set role authenticated;
select pg_temp.check((select count(*) from public.enrollments where source_ref like 'br-%') = 0, 'staff still read no enrollments directly (they go through the function)');
select pg_temp.check((select count(*) from public.branches) = 0, 'staff see no branch rows (no codes)');
select pg_temp.check((select count(*) from public.staff_permissions) = 1, 'staff read only their own permission row');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000f0006'); set role authenticated;
select pg_temp.check((select count(*) from public.student_notes where branch_id in (9001, 9002)) = 0
  and (select count(*) from public.student_notes where branch_id = private.owner_branch()) > 0
  and (select count(*) from public.student_notes where branch_id = private.unassigned_branch()) > 0, 'owner''s staff see the owner''s students and the Unassigned queue, not other admins''');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000f0001'); set role authenticated;
select pg_temp.check((select count(*) from public.enrollments where source_ref like 'br-%') = 4 and (select count(*) from public.payments p where p.branch_id in (9001, 9002)) = 2
  and (select count(*) from public.branches) >= 4, 'owner sees every branch, student and payment');
select pg_temp.check((select count(*) from public.enrollments where source_ref like 'br-%' and branch_id = 9002) = 1, 'owner can filter by admin (branch_id)');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000f0007'); set role authenticated;
select pg_temp.check((select count(*) from public.student_notes) = 0 and (select count(*) from public.branches) = 0 and not private.is_branch_admin(), 'a plain website user sees nothing');
reset role;

-- 2) writes across branches are refused ------------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0002'); set role authenticated;
select pg_temp.check(pg_temp.n($q$with u as (update public.enrollments set notes = 'x' where source_ref = 'br-eb' returning 1) select count(*) from u$q$) = 0, 'admin A cannot update a branch B student');
select pg_temp.check(pg_temp.n($q$with u as (delete from public.enrollments where source_ref = 'br-eb' returning 1) select count(*) from u$q$) = 0, 'admin A cannot delete a branch B student');
select pg_temp.check(pg_temp.n($q$with u as (update public.enrollments set branch_id = 9002 where source_ref = 'br-ea' returning 1) select count(*) from u$q$) = 0, 'admin A cannot move their student to another admin (no browser updates at all)');
select pg_temp.check(pg_temp.fails($q$insert into public.student_notes (enrollment_id, body, created_by) select id, 'x', auth.uid() from public.enrollments where email = 'eb@test.local'$q$)
  or pg_temp.n($q$select count(*) from public.student_notes where body = 'x'$q$) = 0, 'admin A cannot add a note to a branch B student');
reset role;
select pg_temp.check(pg_temp.n($q$select count(*) from public.student_notes where body = 'x'$q$) = 0, '(no note row was written for branch B)');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0002'); set role authenticated;
select pg_temp.check(pg_temp.fails(format('insert into public.student_notes (enrollment_id, body, created_by) values (%s, %L, auth.uid())', (select id from public.enrollments where source_ref = 'br-ea'), 'TEST A note')) = false, 'admin A can add a note to their own student');
select pg_temp.check(pg_temp.fails($q$insert into public.batches (code, course_code, start_date, branch_id) values ('TBRX-1', 'a1-normal', '2026-12-01', 9002)$q$), 'admin A cannot create a batch for admin B');
select pg_temp.check(not pg_temp.fails($q$insert into public.batches (code, course_code, start_date) values ('TBRA-2', 'a1-normal', '2026-12-01')$q$), 'admin A creates a batch (it lands in branch A)');
reset role;
select pg_temp.check((select branch_id from public.batches where code = 'TBRA-2') = 9001, '(the new batch belongs to branch A)');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0002'); set role authenticated;
select pg_temp.check(pg_temp.n($q$with u as (update public.batches set notes = 'x' where id = 9102 returning 1) select count(*) from u$q$) = 0
  and pg_temp.n($q$with u as (delete from public.class_sessions where id = 9202 returning 1) select count(*) from u$q$) = 0
  and pg_temp.n($q$with u as (delete from public.attendance where session_id = 9202 returning 1) select count(*) from u$q$) = 0, 'admin A cannot change admin B''s batch, class or attendance');
select pg_temp.check(pg_temp.n($q$with u as (update public.student_meta set tags = '{hack}' where branch_id = 9002 returning 1) select count(*) from u$q$) = 0
  and pg_temp.n($q$with u as (update public.student_fee_pause set reminders_paused = false where branch_id = 9002 returning 1) select count(*) from u$q$) = 0
  and pg_temp.n($q$with u as (delete from public.student_notes where branch_id = 9002 returning 1) select count(*) from u$q$) = 0, 'admin A cannot change tags, pauses or notes of branch B');
select pg_temp.check(pg_temp.fails($q$select public.attendance_save(9102, '2026-12-03', null, 'held', '[]'::jsonb)$q$), 'attendance_save refuses admin B''s batch for admin A');
select pg_temp.check(not pg_temp.fails($q$select public.attendance_save(9101, '2026-12-03', null, 'held', '[]'::jsonb)$q$), 'attendance_save works on admin A''s own batch');
select pg_temp.check(pg_temp.fails($q$update public.staff_permissions set export = true where user_id = '00000000-0000-0000-0000-0000000f0004'$q$)
  or pg_temp.n($q$select count(*) from public.staff_permissions where export$q$) = 0, 'admin A cannot write permission rows from the browser (function only)');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000f0005'); set role authenticated;
select pg_temp.check(pg_temp.fails(format('insert into public.student_notes (enrollment_id, body, created_by) values (%s, %L, auth.uid())', (select id from public.enrollments where source_ref = 'br-ea'), 'B staff on A')), 'staff of B cannot add a note to a branch A student');
select pg_temp.check(pg_temp.fails(format('insert into public.student_meta (enrollment_id, tags) values (%s, %L) on conflict (enrollment_id) do update set tags = excluded.tags', (select id from public.enrollments where source_ref = 'br-ea'), '{x}')), 'staff of B cannot upsert tags on a branch A student');
reset role;

-- 3) service-role writes with the x-dfa-branches header (what the admission function sends for admins/staff) ---------------
select pg_temp.as_user(''); set role service_role;
select pg_temp.hdr('9001');
select pg_temp.check(pg_temp.fails(format('insert into public.payments (enrollment_id, amount, installment_no) values (%s, 5, 2)', (select id from public.enrollments where source_ref = 'br-eb'))), 'function as admin A: inserting a payment for a branch B student is refused');
select pg_temp.check(pg_temp.fails($q$update public.enrollments set notes = 'x' where source_ref = 'br-eb'$q$), 'function as admin A: updating a branch B student is refused');
select pg_temp.check(pg_temp.fails($q$delete from public.student_notes where branch_id = 9002$q$), 'function as admin A: deleting branch B notes is refused');
select pg_temp.check(pg_temp.fails(format('insert into public.student_fee_pause (enrollment_id, reminders_paused) values (%s, false) on conflict (enrollment_id) do update set reminders_paused = false', (select id from public.enrollments where source_ref = 'br-eb'))), 'function as admin A: upserting a branch B pause is refused');
select pg_temp.check(pg_temp.fails(format('select public.enrollment_reassign(array[%s]::bigint[], 9001, null, null)', (select id from public.enrollments where source_ref = 'br-eb'))), 'function as admin A: moving students is refused (owner only)');
select pg_temp.check(not pg_temp.fails(format('insert into public.student_notes (enrollment_id, body) values (%s, %L)', (select id from public.enrollments where source_ref = 'br-ea'), 'svc A note')), 'function as admin A: writing to their own student works');
select pg_temp.check(not pg_temp.fails($q$insert into public.enrollments (email, full_name, course_code, source_ref) values ('newa@test.local', 'TEST new A', 'a1-normal', 'br-newa')$q$), 'function as admin A: adding a student works');
-- B32-1: an update can't pull another team's row into mine (old branch is checked too)
select pg_temp.hdr(null);
insert into public.batches (id, code, course_code, start_date, branch_id) overriding system value values (9103, 'TBRB-EMPTY', 'a1-normal', '2026-12-01', 9002);
select pg_temp.hdr('9001');
select pg_temp.check(pg_temp.fails($q$update public.enrollments set branch_id = 9001 where source_ref = 'br-eb'$q$), 'function as admin A: pulling a branch B student into A is refused');
select pg_temp.check(pg_temp.fails($q$update public.batches set branch_id = 9001 where id = 9102$q$), 'function as admin A: pulling a branch B batch into A is refused');
select pg_temp.check((select count(*) from public.enrollments where batch_id = 9103) = 0, 'batch 9103 of branch B is empty');
select pg_temp.check(pg_temp.errstate($q$update public.batches set branch_id = 9001 where id = 9103$q$) = '42501', 'function as admin A: pulling an EMPTY branch B batch into A is refused by the old-team check (42501), not by the students-first rule');
select pg_temp.check(pg_temp.fails($q$update public.staff_permissions set branch_id = 9001 where user_id = '00000000-0000-0000-0000-0000000f0005'$q$), 'function as admin A: pulling a branch B staff member into A is refused');
select pg_temp.check(pg_temp.fails($q$insert into public.batches (id, code, course_code, start_date, branch_id) overriding system value values (9102, 'TBRB-1', 'a1-normal', '2026-12-01', 9001) on conflict (id) do update set branch_id = 9001$q$), 'function as admin A: an upsert naming branch A on a branch B batch is refused');
select pg_temp.check(pg_temp.fails($q$delete from public.enrollments where source_ref = 'br-newa'$q$), 'function as admin A: permanently deleting even their own student is refused (owner only)');
select pg_temp.hdr(null);
select pg_temp.check((select branch_id from public.enrollments where source_ref = 'br-eb') = 9002 and (select branch_id from public.batches where id = 9102) = 9002
  and (select branch_id from public.staff_permissions where user_id = '00000000-0000-0000-0000-0000000f0005') = 9002, '(nothing of branch B moved)');
select pg_temp.check((select branch_id from public.enrollments where source_ref = 'br-newa') = 9001, 'a student added by admin A belongs to branch A');
select pg_temp.check((select count(*) from public.payments where amount = 5) = 0, '(no out-of-scope payment was written)');
select pg_temp.hdr('not-a-list');
select pg_temp.check(pg_temp.fails(format('insert into public.student_notes (enrollment_id, body) values (%s, %L)', (select id from public.enrollments where source_ref = 'br-ea'), 'bad hdr')), 'a malformed scope header allows nothing (fail closed)');
select pg_temp.hdr('9001,' || :un);
select pg_temp.check(not pg_temp.fails(format('insert into public.student_notes (enrollment_id, body) values (%s, %L)', (select id from public.enrollments where source_ref = 'br-eu'), 'svc U note')), 'a multi-branch header (owner''s staff: owner + Unassigned) works');
select pg_temp.hdr(null);
reset role;
-- admins: no browser UPDATE/DELETE on students (fees, payments, status, delete go through the admission function)
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0002'); set role authenticated;
update public.enrollments set fee_total = 1, status = 'expired' where source_ref = 'br-ea';
delete from public.enrollments where source_ref = 'br-ea';
reset role;
select pg_temp.check((select fee_total from public.enrollments where source_ref = 'br-ea') = 25000 and (select status from public.enrollments where source_ref = 'br-ea') = 'active',
  'admin A cannot change fee or status of their own student from the browser, nor delete it');
select pg_temp.check(not has_table_privilege('authenticated', 'public.attendance_summary', 'truncate') and not has_table_privilege('anon', 'public.attendance_summary', 'truncate'),
  'nobody in the browser can TRUNCATE attendance_summary');

-- 4) owner moves a student: every row follows, one activity row, batch of the old admin is dropped ---------------------------
select pg_temp.as_user(''); set role service_role; select pg_temp.hdr(null);
select public.enrollment_reassign(array[(select id from public.enrollments where source_ref = 'br-ea')]::bigint[], 9002, '00000000-0000-0000-0000-0000000f0001', 'TEST move');
reset role;
select pg_temp.check((select branch_id from public.enrollments where source_ref = 'br-ea') = 9002 and (select batch_id from public.enrollments where source_ref = 'br-ea') is null, 'moved student is in branch B and out of the old admin''s batch');
select pg_temp.check((select bool_and(x.branch_id = 9002) from (
    select branch_id from public.payments where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea') union all
    select branch_id from public.fee_adjustments where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea') union all
    select branch_id from public.student_notes where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea') union all
    select branch_id from public.student_meta where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea') union all
    select branch_id from public.student_fee_pause where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea') union all
    select branch_id from public.attendance where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea') union all
    select branch_id from public.email_log where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea') union all
    select branch_id from public.enrollment_audit where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea') union all
    select branch_id from public.doc_jobs where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea')) x), 'every related row (academic and payment history) moved with the student');
select pg_temp.check((select count(*) from public.admin_activity where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea')) > 0
  and (select bool_and(branch_id is null) from public.admin_activity where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea')),
  'the activity log up to the move (incl. the move row) stays owner-only');
select pg_temp.check((select count(*) from public.admin_activity where action = 'branch_moved' and summary like 'Moved TEST eA%from TEST Branch A to TEST Branch B. Reason: TEST move') = 1, 'the move is in the activity log');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0002'); set role authenticated;
select pg_temp.check((select count(*) from public.enrollments where source_ref = 'br-ea') = 0 and (select count(*) from public.payments where branch_id = 9002) = 0, 'after the move admin A no longer sees the student or its payments');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0003'); set role authenticated;
select pg_temp.check((select count(*) from public.enrollments where source_ref = 'br-ea') = 1, 'admin B now sees the moved student');
select pg_temp.check((select count(*) from public.admin_activity where enrollment_id = (select id from public.enrollments where source_ref = 'br-ea')) = 0
  and (select count(*) from public.admin_activity where action = 'branch_moved') = 0, 'admin B sees neither the move reason nor team A''s earlier activity');
reset role;
-- new activity after the move is admin B's
select pg_temp.as_user(''); set role service_role; select pg_temp.hdr('9002');
insert into public.admin_activity (enrollment_id, action, summary) select id, 'note', 'TEST after move' from public.enrollments where source_ref = 'br-ea';
select pg_temp.hdr(null); reset role;
select pg_temp.check((select branch_id from public.admin_activity where summary = 'TEST after move') = 9002, 'activity after the move belongs to the new team');
select pg_temp.as_user(''); set role service_role;
select pg_temp.check(pg_temp.fails(format('select public.enrollment_reassign(array[%s]::bigint[], %s, null, null)', (select id from public.enrollments where source_ref = 'br-eo'), :un)), 'students cannot be moved into Unassigned');
reset role;
-- owner puts an Unassigned registration into admin A's batch: the registration goes to admin A
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0001'); set role authenticated;
update public.enrollments set batch_id = 9101 where source_ref = 'br-eu';
reset role;
select pg_temp.check((select branch_id from public.enrollments where source_ref = 'br-eu') = 9001 and (select bool_and(branch_id = 9001) from public.student_notes where enrollment_id = (select id from public.enrollments where source_ref = 'br-eu')),
  'an Unassigned student put into admin A''s batch is given to admin A (with all rows)');
select pg_temp.check(pg_temp.fails($q$update public.enrollments set batch_id = 9102 where source_ref = 'br-newa'$q$), 'a branch A student cannot be put into admin B''s batch');

-- 5) link codes -> branch ----------------------------------------------------------------------------------------------
select pg_temp.check(public.branch_for_code((select code from public.branches where id = 9001)) = 9001, 'a known link code routes to its admin');
select pg_temp.check(public.branch_for_code('  ' || upper((select code from public.branches where id = 9001)) || ' ') = 9001, 'the code is matched case-insensitively and trimmed');
select pg_temp.check(public.branch_for_code('zzzzzzzzzzzzzzzz') = private.unassigned_branch() and public.branch_for_code('') = private.unassigned_branch()
  and public.branch_for_code(null) = private.unassigned_branch() and public.branch_for_code('9001') = private.unassigned_branch(), 'unknown, empty, missing or id-like codes go to Unassigned');
select pg_temp.check(public.branch_for_code((select code from public.branches where kind = 'owner')) = private.owner_branch(), 'the owner''s own link routes to the owner');
select pg_temp.check(not has_function_privilege('anon', 'public.branch_for_code(text)', 'execute') and not has_function_privilege('authenticated', 'public.branch_for_code(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.enrollment_reassign(bigint[],bigint,uuid,text)', 'execute'), 'code lookup and moves are service-role only');
select pg_temp.check(not has_table_privilege('anon', 'public.branches', 'select') and not has_table_privilege('authenticated', 'public.branches', 'insert')
  and not has_table_privilege('authenticated', 'public.branches', 'update'), 'branches: no anon access, no browser writes');

-- 5b) website leads: the team is resolved on the server from the link code; leads/Google Form registrations inherit it
select pg_temp.as_user(''); set role service_role; select pg_temp.hdr(null);
insert into public.registration_leads (name, phone, email, branch_code) values ('TEST lead A', '+923001112233', 'leada@test.local', (select code from public.branches where id = 9001));
insert into public.registration_leads (name, phone, branch_code) values ('TEST lead bad', '+923001112244', 'zzzzzzzzzzzzzzzz');
insert into public.registration_leads (name, phone) values ('TEST lead none', '+923001112255');
insert into public.registration_leads (name, phone, branch_code, branch_id) values ('TEST lead forced', '+923001112266', null, null);
reset role;
select pg_temp.check((select branch_id from public.registration_leads where name = 'TEST lead A') = 9001, 'a website lead with admin A''s code belongs to A');
select pg_temp.check((select bool_and(branch_id = private.unassigned_branch()) from public.registration_leads where name in ('TEST lead bad', 'TEST lead none', 'TEST lead forced')), 'unknown or missing code: the lead goes to Unassigned');
select pg_temp.check((select assigned_at is null and assigned_by is null from public.registration_leads where name = 'TEST lead A'), 'a website lead that came in through admin A''s link is NOT "assigned by the owner"');
select pg_temp.check(public.branch_for_intake(null, 'LeadA@test.local', null) = private.unassigned_branch(), 'a Google Form registration with no code does NOT inherit a team from a website lead with the same email');
select pg_temp.check(public.branch_for_intake('', null, '0300 1112233') = private.unassigned_branch(), '... nor from the same phone number');
select pg_temp.check(public.branch_for_intake('zzzzzzzzzzzzzzzz', 'leada@test.local', '0300 1112233') = private.unassigned_branch(), '... nor with an unknown code');
select pg_temp.check(public.branch_for_intake((select code from public.branches where id = 9002), 'leada@test.local', null) = 9002, 'a working code on the form wins');
select pg_temp.check(public.branch_for_intake(null, 'nobody@test.local', '+923009999999') = private.unassigned_branch(), 'no code and no matching lead: Unassigned');
select pg_temp.check(not has_function_privilege('authenticated', 'public.branch_for_intake(text,text,text)', 'execute') and not has_function_privilege('anon', 'public.branch_for_intake(text,text,text)', 'execute'), 'intake routing is not callable from the browser');
select pg_temp.as_user(''); set role service_role; select pg_temp.hdr('9002');
select pg_temp.check(pg_temp.fails($q$update public.registration_leads set enrollment_id = null where name = 'TEST lead A'$q$), 'function as admin B: touching admin A''s lead is refused');
select pg_temp.hdr('9001');
select pg_temp.check(not pg_temp.fails($q$update public.registration_leads set enrollment_id = null where name = 'TEST lead A'$q$), 'function as admin A: their own lead can be updated');
update public.registration_leads set assigned_at = now(), assigned_by = '00000000-0000-0000-0000-0000000f0002' where name = 'TEST lead A';
select pg_temp.hdr(null); reset role;
select pg_temp.check((select assigned_at is null and assigned_by is null from public.registration_leads where name = 'TEST lead A'), 'a team''s own call cannot mark its lead as "assigned by the owner"');
select pg_temp.check(public.branch_for_intake(null, 'leada@test.local', null) = private.unassigned_branch(), '... so it still routes nothing');
select pg_temp.as_user(''); set role service_role; select pg_temp.hdr(null);
insert into public.registration_leads (name, phone, email, branch_code, assigned_at, assigned_by) values ('TEST lead insert-forged', '+923001112277', 'forged@test.local', (select code from public.branches where id = 9001), now(), '00000000-0000-0000-0000-0000000f0002');
reset role;
select pg_temp.check((select assigned_at is null and assigned_by is null from public.registration_leads where name = 'TEST lead insert-forged'), 'the marker cannot be set on insert');
select pg_temp.check(public.branch_for_intake(null, 'forged@test.local', null) = private.unassigned_branch(), '... so an inserted lead routes nothing');
-- the owner explicitly gives the lead to a team (pro_lead_assign, no header): only then does the same person inherit it
update public.registration_leads set branch_id = 9001, assigned_at = now(), assigned_by = '00000000-0000-0000-0000-0000000f0001' where name = 'TEST lead A';
reset role;
select pg_temp.check(public.branch_for_intake(null, 'LeadA@test.local', null) = 9001, 'a lead the OWNER assigned to a team: a registration with the same email and no code inherits it');
select pg_temp.check(public.branch_for_intake('', null, '0300 1112233') = 9001, '... or the same phone number');
select pg_temp.check(public.branch_for_intake('zzzzzzzzzzzzzzzz', 'leada@test.local', null) = 9001, '... or an unknown code');
select pg_temp.check(public.branch_for_intake(null, 'leadb@test.local', '+923001119999') = private.unassigned_branch(), 'someone else still goes to Unassigned');
select pg_temp.check(public.branch_for_intake((select code from public.branches where id = 9002), 'leada@test.local', null) = 9002, 'a working code still wins over an assignment');
update public.branches set disabled = true where id = 9001;
select pg_temp.check(public.branch_for_intake(null, 'leada@test.local', null) = private.unassigned_branch(), 'a switched-off admin''s assigned lead does not route Google Form registrations');
update public.branches set disabled = false where id = 9001;

-- 6) switching an admin off cuts them and their team off -------------------------------------------------------------------
update public.branches set disabled = true where id = 9001;
select pg_temp.check(public.branch_for_code((select code from public.branches where id = 9001)) = private.unassigned_branch(), 'a switched-off admin''s link routes to Unassigned');
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0002'); set role authenticated;
select pg_temp.check(not private.is_branch_admin() and not private.staff_can('view_students') and (select count(*) from public.enrollments where source_ref like 'br-%') = 0
  and (select count(*) from public.student_notes) = 0, 'switched-off admin reads nothing');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0004'); set role authenticated;
select pg_temp.check(not private.staff_can('notes_tags') and (select count(*) from public.student_notes) = 0, 'their staff read nothing either');
reset role;
update public.branches set disabled = false where id = 9001;
-- a removed admin (role back to user, branch kept) keeps nothing
update public.profiles set role = 'user' where id = '00000000-0000-0000-0000-0000000f0003';
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0003'); set role authenticated;
select pg_temp.check(not private.is_branch_admin() and (select count(*) from public.enrollments where source_ref like 'br-%') = 0, 'a removed admin reads nothing');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f0005'); set role authenticated;
select pg_temp.check((select count(*) from public.student_notes where branch_id = 9002) > 0, 'the removed admin''s staff keep working on that branch (the owner decides)');
reset role;

-- cleanup (this file only)
delete from public.registration_leads where name like 'TEST lead%';
delete from public.admin_activity where enrollment_id in (select id from public.enrollments where source_ref like 'br-%');
delete from public.attendance where session_id in (9201, 9202) or session_id in (select id from public.class_sessions where batch_id in (9101, 9102));
delete from public.class_sessions where batch_id in (9101, 9102) or id in (9201, 9202);
delete from public.enrollments where source_ref like 'br-%';
delete from public.batches where id in (9101, 9102, 9103) or code = 'TBRA-2';
delete from public.admin_activity where branch_id in (9001, 9002);
delete from public.email_log where branch_id in (9001, 9002);
delete from public.staff_permissions where user_id::text like '00000000-0000-0000-0000-0000000f%';
delete from public.branches where id in (9001, 9002);
delete from public.profiles where id::text like '00000000-0000-0000-0000-0000000f%';
delete from auth.users where id::text like '00000000-0000-0000-0000-0000000f%';
select pg_temp.check((select count(*) from public.branches where kind = 'admin') = 0, 'cleanup: no TEST branches left');
