-- The Withings scale (supabase/functions/withings). Run after gtasks.sql (it uses alfred_secret_set/get).
-- Add WITHINGS_CLIENT_ID and WITHINGS_CLIENT_SECRET under Supabase -> Edge Functions -> Secrets and deploy the
-- function with verify_jwt off: supabase functions deploy withings --no-verify-jwt
-- New weigh-ins normally arrive within a minute through Withings' notification; this pull is the backstop.

create or replace function public.alfred_withings_pull() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/withings',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (public.alfred_notion_config()::json->>'cron')),
    body := jsonb_build_object('a', 'pull'),
    timeout_milliseconds := 60000)
$$;
revoke all on function public.alfred_withings_pull() from public, anon, authenticated;

-- Twice a day (7:20 and 19:20 New York in winter). It does nothing useful until the scale is connected.
select cron.unschedule(jobid) from cron.job where jobname = 'alfred-withings-pull';
select cron.schedule('alfred-withings-pull', '20 0,12 * * *', $$ select public.alfred_withings_pull() $$);
