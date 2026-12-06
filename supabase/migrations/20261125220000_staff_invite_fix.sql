-- Staff invite fix (QA round 3, P0). Root cause: private.guard_profile() is SECURITY INVOKER and called
-- private.is_admin() BEFORE checking who the caller is. The admission edge function writes profiles as service_role,
-- which (correctly) has no USAGE on schema private, so every role change from the function failed with
-- "permission denied for schema private" (staff invite, and the Accounts role dropdown too).
-- Fix: only evaluate private.is_admin() for the 'authenticated' role (who has USAGE). service_role / postgres skip
-- the check as before. Schema private is NOT granted to anyone new. Re-runnable.
create or replace function private.guard_profile() returns trigger
language plpgsql set search_path to '' as $$
begin
  if new.role is distinct from old.role and current_user = 'authenticated' then
    if not private.is_admin() then raise exception 'Only admins can change roles'; end if;
  end if;
  new.id := old.id; new.created_at := old.created_at;
  return new;
end $$;
