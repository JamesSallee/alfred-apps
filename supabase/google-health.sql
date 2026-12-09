-- The watch (supabase/functions/google-health). Run after gtasks.sql (it uses alfred_secret_set/get).
-- Uses the GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET secrets that alfred-gtasks already has. Deploy the function
-- with verify_jwt off: supabase functions deploy google-health --no-verify-jwt

create or replace function public.alfred_ghealth_pull() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/google-health',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (public.alfred_notion_config()::json->>'cron')),
    body := jsonb_build_object('a', 'pull', 'days', 3),
    timeout_milliseconds := 60000)
$$;
revoke all on function public.alfred_ghealth_pull() from public, anon, authenticated;

-- Last night arrives once the watch has synced after waking, so the morning gets three tries; the day's calories
-- and steps fill in through the afternoon and evening. New York winter times: 6:40, 7:40, 8:40 AM, 12:40, 5:40 and
-- 10:40 PM. Each pull re-reads the last three days, so a late sync is picked up. Does nothing until connected.
select cron.unschedule(jobid) from cron.job where jobname = 'alfred-ghealth-pull';
select cron.schedule('alfred-ghealth-pull', '40 3,11,12,13,17,22 * * *', $$ select public.alfred_ghealth_pull() $$);
