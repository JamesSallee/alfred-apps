-- Listening history for the Study (supabase/functions/listening). Run after notion.sql (it uses alfred_notion_config).
-- Put the ListenBrainz username in app "music" key "settings" ({ "listenbrainz": "<name>" }) and deploy with
-- verify_jwt off: supabase functions deploy listening --no-verify-jwt

create or replace function public.alfred_listening_pull() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/listening',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (public.alfred_notion_config()::json->>'cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$$;
revoke all on function public.alfred_listening_pull() from public, anon, authenticated;

-- Nightly at 3:37 am New York in winter (08:37 UTC), after the day's listening is over.
select cron.unschedule(jobid) from cron.job where jobname in ('alfred-lastfm-pull', 'alfred-listening-pull');
select cron.schedule('alfred-listening-pull', '37 8 * * *', $$ select public.alfred_listening_pull() $$);
