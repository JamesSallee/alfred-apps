-- The Breather's taps (supabase/functions/breather). Run after gtasks.sql (it uses alfred_secret_get/set and the
-- vault's alfred_notion_config). Deploy the function first, with verify_jwt off:
--   supabase functions deploy breather --no-verify-jwt
-- Every 5 minutes, weekdays, 15:00 to 21:59 UTC: that covers 11:00 to 16:00 New York time in winter and summer.
-- The function checks New York time itself and does nothing outside the windows.

create or replace function public.alfred_breather_tick() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/breather',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (public.alfred_notion_config()::json->>'cron')),
    body := jsonb_build_object('a', 'tick'),
    timeout_milliseconds := 30000)
$$;
revoke all on function public.alfred_breather_tick() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'alfred-breather-tick';
select cron.schedule('alfred-breather-tick', '*/5 15-21 * * 1-5', $$ select public.alfred_breather_tick() $$);
