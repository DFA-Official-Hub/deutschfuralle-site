-- R4: choosing a password from a staff invite is not a "password changed" event.
-- private.notify_password_change() and trigger dfa_pw_change existed on live only (never in a migration); this brings them into the repo
-- with one extra rule: an invited login that has never signed in with a password gets no "Your password was changed" email
-- (the invite email itself is the notice). The event is still written to login_events as 'pw_first'. Every other password change
-- (a reset, a change after the first sign-in, any non-invited login) still sends the notice exactly as before.
-- Re-runnable. No grants change.
create or replace function private.notify_password_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.encrypted_password is distinct from old.encrypted_password and old.encrypted_password is not null then
    if new.invited_at is not null
       and not exists (select 1 from public.login_events e where e.user_id = new.id and e.kind in ('login_ok', 'code_ok')) then
      insert into public.login_events (user_id, email, kind) values (new.id, lower(new.email), 'pw_first');
      return new;
    end if;
    perform net.http_post(url := 'https://owmsddezprhrjiinznmq.supabase.co/functions/v1/security',
      headers := jsonb_build_object('content-type','application/json','x-cron-token',(select value from public.site_settings where key='cron_token')),
      body := jsonb_build_object('action','pw_changed','user_id',new.id), timeout_milliseconds := 20000);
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
