#!/bin/sh
# The Study's data, copied to the NAS every night (agreed 1 Jan 2027). Runs in the small container in
# nas/data-backup.compose.yml. Asks supabase/functions/data-backup for every table it takes, page by page, and keeps
# each night as one file: DEST/study-data-YYYY-MM-DD.tar.gz. The newest KEEP nights stay (default 30); older
# study-data-*.tar.gz files are removed, and nothing else in DEST is ever touched.
# Inside each file:
#   manifest.json        when, and each table's rows, key and columns (nas/data-restore.sh reads it)
#   <schema>.<table>.ndjson   one row per line, whole, deleted rows too
#   users.json           sign-in ids and addresses, to match old ids to new ones if the project is ever rebuilt
#   study-export.json    the rooms' data in the Study's own Export format: any room's account sheet → Restore backup
#   PHOTO-NOTE.txt       where the photos are (the weekly photo copy, not here)
# public.here_items is Pocket's: copied sealed, as it is, and never opened by Alfred.
#   DATA_BACKUP_URL    the function's address (https://<project>.supabase.co/functions/v1/data-backup)
#   DATA_BACKUP_TOKEN  the NAS data token (its SHA-256 is in the Study's data; the token itself lives only on the NAS)
#   DEST               where the nights live (default /backup)
#   KEEP               how many nights to keep (default 30)
set -eu
umask 077
DEST="${DEST:-/backup}"
KEEP="${KEEP:-30}"
mkdir -p "$DEST"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
call() {
  curl -fsS --retry 3 --max-time 120 -X POST "$DATA_BACKUP_URL" -H "Authorization: Bearer $DATA_BACKUP_TOKEN" \
    -H "Content-Type: application/json" --data-binary "$1"
}
report() {
  call "$(printf '{"action":"report","tables":%d,"rows":%d,"bytes":%d,"kept":%d,"problems":%d}' "$@")" > /dev/null || true
}

DAY=$(date +%Y-%m-%d)
OUT="$WORK/study-data-$DAY"
mkdir -p "$OUT"
tables=0; rows=0; problems=0

# 1. Which tables, and how many rows each had as the night began.
if ! call '{"action":"tables"}' > "$WORK/tables.json"; then
  echo "$(date -u +%FT%TZ) couldn't reach the Study"; report 0 0 0 0 1; exit 1
fi
PAGE=$(jq -r '.page' "$WORK/tables.json")
echo '{}' > "$WORK/counts.json"

# 2. Each table, page by page, until a page comes back short.
for table in $(jq -r '.tables[].table' "$WORK/tables.json"); do
  file="$OUT/$table.ndjson"; : > "$file"
  from=0; ok=1
  while :; do
    if ! call "$(jq -cn --arg t "$table" --argjson f "$from" '{action: "rows", table: $t, from: $f}')" > "$WORK/page.json"; then
      echo "Couldn't fetch $table from row $from"; ok=0; break
    fi
    jq -c '.rows[]' "$WORK/page.json" >> "$file"
    got=$(jq '.rows | length' "$WORK/page.json")
    [ "$got" -lt "$PAGE" ] && break
    from=$((from + PAGE))
  done
  n=$(wc -l < "$file" | tr -d ' ')
  if [ "$ok" = 1 ]; then tables=$((tables + 1)); rows=$((rows + n)); else problems=$((problems + 1)); fi
  jq --arg t "$table" --argjson n "$n" '. + {($t): $n}' "$WORK/counts.json" > "$WORK/c" && mv "$WORK/c" "$WORK/counts.json"
done

# 3. The manifest (the table list comes from the function, so the copy and a restore always agree on it).
call '{"action":"users"}' > "$OUT/users.json" || { echo "Couldn't fetch the sign-in list"; problems=$((problems + 1)); }
jq -cn --arg at "$(date -u +%FT%TZ)" --slurpfile c "$WORK/counts.json" --slurpfile t "$WORK/tables.json" \
  '{at: $at, format: 1, tables: [$t[0].tables[] | . + {atStart: .rows, rows: ($c[0][.table] // 0)}]}' > "$OUT/manifest.json"

# 4. The rooms in the Study's own Export format (rows not taken out, every app), for Restore in any room.
jq -s --arg at "$(date -u +%FT%TZ)" \
  'map(select(.deleted != true)) | reduce .[] as $r ({}; .[$r.app][$r.key] = $r.value) | {exported_at: $at, apps: .}' \
  "$OUT/public.app_data.ndjson" > "$OUT/study-export.json"
printf 'Photos, clips and manuals are not in this file: the weekly photo copy keeps them (Backups/Study photos).\n' > "$OUT/PHOTO-NOTE.txt"

# 5. Pack it, check the pack opens, then put it in place (a night already there is replaced: a second run that day).
tar -C "$WORK" -czf "$WORK/pack.tar.gz" "study-data-$DAY"
if ! tar -tzf "$WORK/pack.tar.gz" > /dev/null; then
  echo "The night's file didn't pack cleanly"; problems=$((problems + 1))
else
  mv "$WORK/pack.tar.gz" "$DEST/study-data-$DAY.tar.gz"
fi
bytes=$(stat -c %s "$DEST/study-data-$DAY.tar.gz" 2>/dev/null || echo 0)

# 6. Keep the newest KEEP nights; only ever remove older study-data-*.tar.gz (their names sort by date), and only
#    after a night with no problems, so a run of bad nights never pushes out the good ones.
[ "$problems" -eq 0 ] && ls "$DEST" | grep -E '^study-data-[0-9]{4}-[0-9]{2}-[0-9]{2}\.tar\.gz$' | sort -r | tail -n +$((KEEP + 1)) | while read -r old; do
  rm -f "$DEST/$old"
done
kept=$(ls "$DEST" | grep -cE '^study-data-[0-9]{4}-[0-9]{2}-[0-9]{2}\.tar\.gz$' || true)

report "$tables" "$rows" "$bytes" "$kept" "$problems"
echo "$(date -u +%FT%TZ) $tables tables, $rows rows, $bytes bytes packed; $kept nights kept; $problems problems"
[ "$problems" -eq 0 ]
