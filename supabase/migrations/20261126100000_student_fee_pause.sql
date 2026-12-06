-- Money gate F1: the fee-reminder pause (paused, until, reason) is money data, so it moves out of student_meta
-- (readable with view_students / notes_tags / reminders) into public.student_fee_pause.
-- Who can read it: admins, staff with record_payments, or staff with reminders who can also see money
-- (record_payments or discounts_refunds). Who can write it (F6): admins, or reminders AND money access.
-- A Teacher (view_students, batches, attendance, notes_tags) reads nothing.
-- Order: create table -> copy existing values -> repoint triggers -> drop the old columns (only after the copy).
-- Re-runnable: every step checks what is already there.

create or replace function private.can_see_money() returns boolean
language sql stable security definer set search_path to '' as $$
  select private.is_admin() or private.staff_can('record_payments') or private.staff_can('discounts_refunds')
$$;
revoke all on function private.can_see_money() from public, anon;
grant execute on function private.can_see_money() to authenticated, service_role;

create or replace function private.can_fee_pause() returns boolean
language sql stable security definer set search_path to '' as $$
  select private.is_admin() or private.staff_can('record_payments') or (private.staff_can('reminders') and private.can_see_money())
$$;
revoke all on function private.can_fee_pause() from public, anon;
grant execute on function private.can_fee_pause() to authenticated, service_role;

-- F6: writing a pause (insert/update) is narrower than reading it: admin, or reminders AND money access.
-- record_payments alone can read the pause but cannot pause or resume through REST.
create or replace function private.can_fee_pause_write() returns boolean
language sql stable security definer set search_path to '' as $$
  select private.is_admin() or (private.staff_can('reminders') and private.can_see_money())
$$;
revoke all on function private.can_fee_pause_write() from public, anon;
grant execute on function private.can_fee_pause_write() to authenticated, service_role;

create table if not exists public.student_fee_pause (
  enrollment_id bigint primary key references public.enrollments(id) on delete cascade,
  reminders_paused boolean not null default false,
  reminders_paused_until date,
  pause_reason text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint student_fee_pause_reason_len check (pause_reason is null or char_length(pause_reason) <= 300)
);
alter table public.student_fee_pause enable row level security;
revoke all on public.student_fee_pause from public, anon, authenticated;
grant select, insert, update on public.student_fee_pause to authenticated;
grant all on public.student_fee_pause to service_role;
drop policy if exists fee_pause_select on public.student_fee_pause;
create policy fee_pause_select on public.student_fee_pause for select to authenticated using ((select private.can_fee_pause()));
drop policy if exists fee_pause_ins on public.student_fee_pause;
create policy fee_pause_ins on public.student_fee_pause for insert to authenticated with check ((select private.can_fee_pause_write()));
drop policy if exists fee_pause_upd on public.student_fee_pause;
create policy fee_pause_upd on public.student_fee_pause for update to authenticated using ((select private.can_fee_pause_write())) with check ((select private.can_fee_pause_write()));

-- Guard: the same rules as RLS (belt and braces), resuming clears until/reason, stamps who/when.
create or replace function private.student_fee_pause_guard() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if (select auth.uid()) is not null and not private.can_fee_pause_write() then
    raise exception 'You cannot change reminder pauses.' using errcode = '42501';
  end if;
  if not new.reminders_paused then new.reminders_paused_until := null; new.pause_reason := null; end if;
  new.updated_at := now();
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end $$;
drop trigger if exists student_fee_pause_guard on public.student_fee_pause;
create trigger student_fee_pause_guard before insert or update on public.student_fee_pause for each row execute function private.student_fee_pause_guard();

create or replace function private.student_fee_pause_activity() returns trigger
language plpgsql security definer set search_path to '' as $$
declare o_paused boolean := false; o_until date;
begin
  if (select auth.uid()) is null then return new; end if;  -- the admission function and this migration log their own changes
  if tg_op = 'UPDATE' then o_paused := old.reminders_paused; o_until := old.reminders_paused_until; end if;
  if new.reminders_paused is distinct from o_paused or new.reminders_paused_until is distinct from o_until then
    perform private.log_activity(new.enrollment_id, case when new.reminders_paused then 'reminders_paused' else 'reminders_resumed' end,
      case when new.reminders_paused then 'Fee reminders paused' || coalesce(' until ' || to_char(new.reminders_paused_until, 'DD Mon YYYY'), '') || coalesce(': ' || new.pause_reason, '') else 'Fee reminders resumed' end);
  end if;
  return new;
end $$;
drop trigger if exists student_fee_pause_activity on public.student_fee_pause;
create trigger student_fee_pause_activity after insert or update on public.student_fee_pause for each row execute function private.student_fee_pause_activity();

-- Copy the existing values (only while the old columns still exist). No activity rows: auth.uid() is null here.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'student_meta' and column_name = 'reminders_paused') then
    execute $q$
      insert into public.student_fee_pause (enrollment_id, reminders_paused, reminders_paused_until, pause_reason, updated_at, updated_by)
      select enrollment_id, reminders_paused, reminders_paused_until, pause_reason, updated_at, updated_by
        from public.student_meta
       where reminders_paused or reminders_paused_until is not null or pause_reason is not null
      on conflict (enrollment_id) do update
        set reminders_paused = excluded.reminders_paused, reminders_paused_until = excluded.reminders_paused_until, pause_reason = excluded.pause_reason
    $q$;
  end if;
end $$;

-- student_meta keeps tags + is_test only; its triggers no longer mention the pause.
create or replace function private.student_meta_guard() returns trigger
language plpgsql security definer set search_path to '' as $$
declare old_test boolean := case when tg_op = 'UPDATE' then old.is_test else false end;
begin
  new.tags := coalesce((select array_agg(distinct left(lower(trim(t)), 30)) from unnest(new.tags) t where trim(t) <> ''), '{}');
  if new.is_test is distinct from old_test and (select auth.uid()) is not null then
    raise exception 'DFA: TEST marks are changed only in the admin portal (type the Student ID to confirm)' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (select auth.uid()) is not null and not private.is_admin() then
    if new.tags is distinct from old.tags and not private.staff_can('notes_tags') then
      raise exception 'You cannot change tags.';
    end if;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end $$;

create or replace function private.student_meta_activity() returns trigger
language plpgsql security definer set search_path to '' as $$
declare o_tags text[] := '{}'; o_test boolean := false;
begin
  if (select auth.uid()) is null then return new; end if;  -- the admission function logs its own changes with the admin's name
  if tg_op = 'UPDATE' then o_tags := old.tags; o_test := old.is_test; end if;
  if new.tags is distinct from o_tags then perform private.log_activity(new.enrollment_id, 'tags', 'Tags: ' || coalesce(nullif(array_to_string(new.tags, ', '), ''), '(none)')); end if;
  if new.is_test is distinct from o_test then perform private.log_activity(new.enrollment_id, case when new.is_test then 'marked_test' else 'unmarked_test' end, case when new.is_test then 'Marked as TEST record' else 'TEST mark removed' end); end if;
  return new;
end $$;

-- F7: student_meta now holds tags + the TEST mark only, so writing it needs notes_tags (or admin); reminders no longer counts.
drop policy if exists meta_staff_ins on public.student_meta;
create policy meta_staff_ins on public.student_meta for insert to authenticated
  with check ((select private.is_admin()) or (select private.staff_can('notes_tags')));
drop policy if exists meta_staff_upd on public.student_meta;
create policy meta_staff_upd on public.student_meta for update to authenticated
  using ((select private.is_admin()) or (select private.staff_can('notes_tags')))
  with check ((select private.is_admin()) or (select private.staff_can('notes_tags')));

-- Only after the copy above: drop the old columns.
alter table public.student_meta drop column if exists reminders_paused, drop column if exists reminders_paused_until, drop column if exists pause_reason;
