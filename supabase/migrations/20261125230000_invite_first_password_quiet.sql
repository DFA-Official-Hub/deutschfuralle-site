-- R4: choosing a password from a staff invite is not a "password changed" event; plus the invite state and the resend limit live in the database.
-- Re-runnable. No existing grant changes.
--
-- 1. private.notify_password_change() + trigger dfa_pw_change existed on live only (never in a migration); this brings them into the repo.
--    GoTrue creates an invited login with encrypted_password = '' (NewUser). When the invite link is opened it stores a random TEMPORARY password
--    ('' -> hash, signupVerify) and the person then chooses their own ('temp hash' -> hash). Neither is a password *change* the person should be told about
--    (the invite email is the notice), so for an invited login (invited_at set):
--      '' (or null) -> hash           first change  : quiet, event 'pw_temp'
--      hash -> hash, and ALL of: a pw_temp younger than 60 minutes, last_sign_in_at within 120s of that pw_temp
--      (no sign-in since the invite was opened; a Forgot recovery sign-in moves last_sign_in_at), and no earlier pw_first
--      second change: quiet, event 'pw_first' (the password they chose)
--    Anything else (a later change, a Forgot reset after opening the link, a stolen session hours later, a student or any
--    non-invited login, an invitee who already had a password) sends the notice exactly as before. This does NOT depend on
--    login_events login_ok / code_ok: the security function writes login_ok before the password is set.
create or replace function private.notify_password_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    if new.invited_at is not null and coalesce(new.encrypted_password, '') <> '' then
      if coalesce(old.encrypted_password, '') = '' then
        insert into public.login_events (user_id, email, kind) values (new.id, lower(new.email), 'pw_temp');
        return new;
      end if;
      if exists (select 1 from public.login_events e where e.user_id = new.id and e.kind = 'pw_temp'
                   and e.created_at > now() - interval '60 minutes'
                   and new.last_sign_in_at is not null
                   and abs(extract(epoch from (new.last_sign_in_at - e.created_at))) < 120)
         and not exists (select 1 from public.login_events e where e.user_id = new.id and e.kind = 'pw_first') then
        insert into public.login_events (user_id, email, kind) values (new.id, lower(new.email), 'pw_first');
        return new;
      end if;
    end if;
    if old.encrypted_password is not null then
      perform net.http_post(url := 'https://owmsddezprhrjiinznmq.supabase.co/functions/v1/security',
        headers := jsonb_build_object('content-type','application/json','x-cron-token',(select value from public.site_settings where key='cron_token')),
        body := jsonb_build_object('action','pw_changed','user_id',new.id), timeout_milliseconds := 20000);
    end if;
  end if;
  return new;
end $function$;

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'encrypted_password')
     and not exists (select 1 from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'dfa_pw_change' and not tgisinternal) then
    create trigger dfa_pw_change after update of encrypted_password on auth.users for each row execute function private.notify_password_change();
  end if;
end $$;

-- 2. Invite state from the auth fields (not from login_events): a staff login that has never signed in and has no password yet.
--    SECURITY DEFINER in public because service_role has no USAGE on schema private and no access to auth.users from PostgREST.
create or replace function public.invite_is_pending(p_user uuid) returns boolean
language plpgsql stable security definer set search_path to '' as $$
begin
  return exists (select 1 from auth.users u join public.profiles p on p.id = u.id
                 where u.id = p_user and p.role = 'staff' and u.invited_at is not null and u.last_sign_in_at is null and coalesce(u.encrypted_password, '') = '');
end $$;

create or replace function public.invite_pending_ids() returns setof uuid
language plpgsql stable security definer set search_path to '' as $$
begin
  return query select u.id from auth.users u join public.profiles p on p.id = u.id
               where p.role = 'staff' and u.invited_at is not null and u.last_sign_in_at is null and coalesce(u.encrypted_password, '') = '';
end $$;

-- 3. At most one invite email per account per window, enforced by one conditional upsert (the row lock makes a concurrent second call wait,
--    re-check, and lose). Returns 0 when the caller may send now, otherwise the seconds to wait.
create table if not exists public.staff_invite_sends (user_id uuid primary key references auth.users(id) on delete cascade, sent_at timestamptz not null default now());
alter table public.staff_invite_sends enable row level security;
revoke all on table public.staff_invite_sends from public, anon, authenticated;
grant select, insert, update, delete on table public.staff_invite_sends to service_role;

create or replace function public.invite_send_claim(p_user uuid, p_window_seconds integer default 300) returns integer
language plpgsql security definer set search_path to '' as $$
declare got uuid; wait_s integer;
begin
  insert into public.staff_invite_sends as s (user_id, sent_at) values (p_user, now())
  on conflict (user_id) do update set sent_at = excluded.sent_at where s.sent_at <= now() - make_interval(secs => p_window_seconds)
  returning s.user_id into got;
  if got is not null then return 0; end if;
  select greatest(1, ceil(extract(epoch from (s.sent_at + make_interval(secs => p_window_seconds) - now())))::integer) into wait_s from public.staff_invite_sends s where s.user_id = p_user;
  return coalesce(wait_s, 1);
end $$;

-- the email could not be sent: give the claim back so the admin can try again
create or replace function public.invite_send_release(p_user uuid) returns void
language plpgsql security definer set search_path to '' as $$
begin
  delete from public.staff_invite_sends where user_id = p_user;
end $$;

revoke execute on function public.invite_is_pending(uuid), public.invite_pending_ids(), public.invite_send_claim(uuid, integer), public.invite_send_release(uuid) from public, anon, authenticated;
grant execute on function public.invite_is_pending(uuid), public.invite_pending_ids(), public.invite_send_claim(uuid, integer), public.invite_send_release(uuid) to service_role;
