#!/bin/sh
# Bring a night of the Study's data back (a file made by nas/data-backup.sh) into a Postgres database.
# Only ever with James's go when it's a real Supabase project. Needs sh, tar, sed and psql (the postgres image has all).
#
#   sh data-restore.sh study-data-YYYY-MM-DD.tar.gz
#   DATABASE_URL  where to put it. A throwaway database for a trial (nas/data-restore-trial.sh makes one), or a new
#                 Supabase project after supabase/*.sql has been run there.
#   MAP           optional "old-id=new-id,old-id=new-id": sign-in ids to swap, when people have signed up afresh in a
#                 new project (users.json in the file says which old id was whose).
#   INTO_FULL     leave unset. The restore refuses a database whose app_data already has rows, so it can never be
#                 pointed at the live Study by mistake. Set to 1 only to top up a new project on purpose.
#
# It only adds rows: a row whose key is already there is left as it is. Tables the database lacks are made from the
# manifest (plain columns and key, no policies: enough for a trial). Triggers are off while it loads, so the island's
# copy-to-Study trigger doesn't write over app_data. All in one transaction: any error and nothing is kept.
set -eu
FILE="$1"
: "${DATABASE_URL:?Set DATABASE_URL to the database to restore into.}"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
tar -C "$WORK" -xzf "$FILE"
DIR=$(find "$WORK" -mindepth 1 -maxdepth 1 -type d -name 'study-data-*' | head -n 1)
[ -n "$DIR" ] && [ -f "$DIR/manifest.json" ] || { echo "That isn't a Study data file."; exit 1; }

# Swap sign-in ids if asked (ids are uuids, so a plain swap can't touch anything else).
if [ -n "${MAP:-}" ]; then
  echo "$MAP" | tr ',' '\n' | while IFS='=' read -r old new; do
    echo "$old$new" | grep -qE '^[0-9a-f-]{72}$' || { echo "MAP wants old-id=new-id pairs."; exit 1; }
    for f in "$DIR"/*.ndjson; do sed -i "s/$old/$new/g" "$f"; done
  done
fi

COPY="with (format csv, quote e'\\x01', delimiter e'\\x02')"
{
  line() { printf '%s\n' "$1"; }  # never echo: sh's echo eats backslashes
  line "\\set ON_ERROR_STOP 1"
  echo "set client_min_messages = warning;"
  echo "set session_replication_role = replica;"
  if [ "${INTO_FULL:-}" = 1 ]; then echo "set restore.into_full = '1';"; fi
  echo "create temp table _manifest (j jsonb);"
  line "\\copy _manifest from '$DIR/manifest.json' $COPY"
  echo "create temp table _in (j jsonb);"
  cat <<SQL
do \$\$
declare t jsonb; cols text; keys text; found boolean := false;
begin
  if to_regclass('public.app_data') is not null and coalesce(current_setting('restore.into_full', true), '') <> '1' then
    execute 'select exists (select 1 from public.app_data)' into found;
  end if;
  if found then
    raise exception 'app_data already has rows here: this looks like a live database, so nothing was restored.';
  end if;
  for t in select jsonb_array_elements(j->'tables') from _manifest loop
    if to_regclass(t->>'table') is null then
      select string_agg(format('%I %s', c->>0, c->>1), ', ') into cols from jsonb_array_elements(t->'columns') c;
      select string_agg(format('%I', k), ', ') into keys from jsonb_array_elements_text(t->'key') k;
      execute format('create schema if not exists %I', split_part(t->>'table', '.', 1));
      execute format('create table %s (%s, primary key (%s))', t->>'table', cols, keys);
    end if;
  end loop;
end \$\$;
create function pg_temp.load(tbl text) returns void language plpgsql as \$\$
declare cols text;
begin
  select string_agg(format('%I', c->>0), ', ') into cols
    from _manifest, jsonb_array_elements(j->'tables') t, jsonb_array_elements(t->'columns') c where t->>'table' = tbl;
  execute format('insert into %s (%s) overriding system value select %s from _in, jsonb_populate_record(null::%s, _in.j) r on conflict do nothing',
    tbl, cols, (select string_agg('r.' || x, ', ') from unnest(string_to_array(cols, ', ')) x), tbl);
  truncate _in;
end \$\$;
SQL
  line "\\o /dev/null"
  for f in "$DIR"/*.ndjson; do
    t=$(basename "$f" .ndjson)
    echo "$t" | grep -qE '^[a-z_]+\.[a-z_]+$' || continue
    line "\\copy _in from '$f' $COPY"
    echo "select pg_temp.load('$t');"
  done
  cat <<SQL
\\o
-- Counters carry on after the highest id brought back.
do \$\$
declare t jsonb; s text;
begin
  for t in select jsonb_array_elements(j->'tables') from _manifest loop
    if t->'columns' @> '[["id","bigint"]]' or t->'columns' @> '[["id","integer"]]' then
      s := pg_get_serial_sequence(t->>'table', 'id');
      if s is not null then
        execute format('select setval(%L, greatest(coalesce((select max(id) from %s), 0), 1))', s, t->>'table');
      end if;
    end if;
  end loop;
end \$\$;
-- What came back, beside what the night held. Any table short of its rows stops the restore.
create temp table _check (tbl text, expected bigint, here bigint);
do \$\$
declare t jsonb; n bigint;
begin
  for t in select jsonb_array_elements(j->'tables') from _manifest loop
    execute format('select count(*) from %s', t->>'table') into n;
    insert into _check values (t->>'table', (t->>'rows')::bigint, n);
  end loop;
  if exists (select 1 from _check where here < expected) then
    raise exception 'Some tables came back short: %', (select string_agg(format('%s %s of %s', tbl, here, expected), '; ') from _check where here < expected);
  end if;
end \$\$;
select tbl as "table", expected as "in the file", here as "in the database" from _check order by tbl;
SQL
} > "$WORK/restore.sql"
psql "$DATABASE_URL" -X -q -1 -f "$WORK/restore.sql"
echo "Restored $(basename "$FILE")."
