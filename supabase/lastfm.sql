-- Last.fm copy for the Study (supabase/functions/lastfm). Run after notion.sql (it uses alfred_notion_config).
-- Add LASTFM_API_KEY under Supabase -> Edge Functions -> Secrets, put the username in app "music" key "settings"
-- ({ "user": "<name>" }), and deploy with verify_jwt off: supabase functions deploy lastfm --no-verify-jwt

create or replace function public.alfred_lastfm_pull() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/lastfm',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (public.alfred_notion_config()::json->>'cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000)
$$;
revoke all on function public.alfred_lastfm_pull() from public, anon, authenticated;

-- Hourly at :37. Each run brings the last two days up to date (once every 20 hours) and fills history a month at a
-- time until it reaches the account's first month; after that the extra runs do almost nothing.
select cron.unschedule(jobid) from cron.job where jobname = 'alfred-lastfm-pull';
select cron.schedule('alfred-lastfm-pull', '37 * * * *', $$ select public.alfred_lastfm_pull() $$);
