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

-- When James says "undo that" to his watch, Alfred runs
--   select public.alfred_heard_undo('heard/<id>');            everything that sentence filed
--   select public.alfred_heard_undo('heard/<id>', '{1}');     only its second item (they count from 0)
-- and the function takes it back by the steps in the row, as the Undo buttons do. It answers a moment later: the items
-- in the row then have `undone` and `said`.
create or replace function public.alfred_heard_undo(heard_key text, only_items int[] default null) returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/alfred-heard',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (public.alfred_notion_config()::json->>'cron')),
    body := jsonb_strip_nulls(jsonb_build_object('action', 'undo', 'key', heard_key, 'items', to_jsonb(only_items))),
    timeout_milliseconds := 30000)
$$;
revoke all on function public.alfred_heard_undo(text, int[]) from public, anon, authenticated;
