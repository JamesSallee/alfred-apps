-- Talking to Alfred from the watch (supabase/functions/alfred-heard). Run after notion.sql (it uses the vault's
-- alfred_notion_config). Deploy the function first, with verify_jwt off:
--   supabase functions deploy alfred-heard --no-verify-jwt
--
-- Alfred files a sentence (app 'alfred', key 'heard/<id>'), sets its status to 'filed', then runs
--   select public.alfred_heard_tap('heard/<id>');
-- which sends his short answer to each device that asked for it. No new tables.

create or replace function public.alfred_heard_tap(heard_key text) returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/alfred-heard',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (public.alfred_notion_config()::json->>'cron')),
    body := jsonb_build_object('action', 'tap', 'key', heard_key),
    timeout_milliseconds := 30000)
$$;
revoke all on function public.alfred_heard_tap(text) from public, anon, authenticated;
