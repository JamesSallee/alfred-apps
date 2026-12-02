-- The contact log (supabase/functions/people-log). Run after schema.sql and notion.sql (it reuses that vault config).
-- Stores names, route and counts per day only: app "people", key "days/<YYYY-MM-DD>". Never message text.

-- One atomic bump, so two notifications arriving together can't overwrite each other.
create or replace function public.people_bump(owner uuid, day text, who text, field text, secs int, at text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  k text := 'days/' || day;
begin
  if field not in ('whatsapp', 'sms', 'group', 'calls', 'missed', 'email', 'calendar', 'instagram', 'messenger') then
    raise exception 'unknown field %', field;
  end if;
  insert into public.app_data (user_id, app, key, value)
  values (owner, 'people', k, '{}'::jsonb)
  on conflict (user_id, app, key) do nothing;

  update public.app_data d
  set deleted = false,
      value = coalesce(d.value, '{}'::jsonb) || jsonb_build_object(who,
        coalesce(d.value -> who, '{}'::jsonb)
        || jsonb_build_object(field, coalesce((d.value -> who ->> field)::int, 0) + 1, 'last', at)
        || case when secs > 0
             then jsonb_build_object('callSecs', coalesce((d.value -> who ->> 'callSecs')::int, 0) + secs)
             else '{}'::jsonb end)
  where d.user_id = owner and d.app = 'people' and d.key = k;
end $$;
revoke all on function public.people_bump(uuid, text, text, text, int, text) from public, anon, authenticated;
grant execute on function public.people_bump(uuid, text, text, text, int, text) to service_role;
