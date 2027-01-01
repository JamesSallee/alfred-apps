-- The nightly copy of the Study's data to the NAS (supabase/functions/data-backup, nas/data-backup.sh).
-- Run after schema.sql, notion.sql, larder.sql, allow-list.sql and wend.sql. Nothing to fill in.
--
-- Two read-only functions that only the service role may call, so the edge function can read every table the copy
-- takes (the island schema is closed to the API) without opening any of them to the browser keys.
-- The list of tables and their order must match TABLES in supabase/functions/data-backup/tables.js (a test checks).

create or replace function public.data_backup_order(t text) returns text
language sql immutable set search_path = '' as $$
  select case t
    when 'public.app_data' then 'user_id, app, key'
    when 'public.here_items' then 'user_id, kind, id'
    when 'public.household_members' then 'owner_id, member_id, app'
    when 'public.allowed_users' then 'user_id'
    when 'public.signup_passes' then 'email'
    when 'public.chore_board_people' then 'user_id'
    when 'public.chore_board_keys' then 'id'
    when 'public.ai_usage' then 'id'
    when 'island.world' then 'id'
    when 'island.chronicle' then 'id'
    when 'island.omens' then 'id'
  end
$$;

-- One page of a table, whole rows as JSON, in a fixed order.
create or replace function public.data_backup_page(t text, start int, size int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ord text := public.data_backup_order(t);
  out jsonb;
begin
  if ord is null then raise exception 'Not a table this copy takes: %', t; end if;
  if start < 0 or size < 1 or size > 1000 then raise exception 'Bad page.'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from (select * from %s order by %s offset %s limit %s) x',
    t, ord, start, size) into out;
  return out;
end $$;

-- How many rows each table has.
create or replace function public.data_backup_count(t text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare n bigint;
begin
  if public.data_backup_order(t) is null then raise exception 'Not a table this copy takes: %', t; end if;
  execute format('select count(*) from %s', t) into n;
  return n;
end $$;

revoke all on function public.data_backup_order(text) from public, anon, authenticated;
revoke all on function public.data_backup_page(text, int, int) from public, anon, authenticated;
revoke all on function public.data_backup_count(text) from public, anon, authenticated;
grant execute on function public.data_backup_order(text) to service_role;
grant execute on function public.data_backup_page(text, int, int) to service_role;
grant execute on function public.data_backup_count(text) to service_role;
