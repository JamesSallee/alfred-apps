-- Daily reminders (supabase/functions/alfred-remind): meditate 6:30 am, journal 10 pm, New York time.
-- Run after breather.sql (same vault config and push wiring). Deploy the function first, with verify_jwt off:
--   supabase functions deploy alfred-remind --no-verify-jwt
-- Every 5 minutes, all day: the function checks New York time itself, so the times can move (study
-- reminders/settings) without touching this file, and summer time needs nothing.

create or replace function public.alfred_remind_tick() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/alfred-remind',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (public.alfred_notion_config()::json->>'cron')),
    body := jsonb_build_object('a', 'tick'),
    timeout_milliseconds := 30000)
$$;
revoke all on function public.alfred_remind_tick() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'alfred-remind-tick';
select cron.schedule('alfred-remind-tick', '*/5 * * * *', $$ select public.alfred_remind_tick() $$);
