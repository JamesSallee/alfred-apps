#!/bin/sh
# The Study's photos, copied to the NAS once a week (agreed 21 Dec 2026). Runs in the small container in
# nas/photo-backup.compose.yml. Asks supabase/functions/photo-backup for the list of files in the journal, wardrobe,
# booth and garage buckets, re-checks every copy already here against it, and fetches only what's new, changed or
# damaged. It never deletes: a copy that's about to be replaced moves to .replaced/<date>/ first, and a file that has
# gone from the Study stays here. Journal photos arrive (and stay) sealed: only the Journal's passphrase opens them.
#   PHOTO_BACKUP_URL    the function's address (https://<project>.supabase.co/functions/v1/photo-backup)
#   PHOTO_BACKUP_TOKEN  the NAS photo token (its SHA-256 is in the Study's data; the token itself lives only on the NAS)
#   DEST                where the copies live (default /backup): DEST/<bucket>/<path>, plus manifest.tsv
set -eu
DEST="${DEST:-/backup}"
TAB=$(printf '\t')
mkdir -p "$DEST"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
call() {
  curl -fsS --retry 3 -X POST "$PHOTO_BACKUP_URL" -H "Authorization: Bearer $PHOTO_BACKUP_TOKEN" \
    -H "Content-Type: application/json" --data-binary "$1"
}

# 1. What the Study holds: bucket, path, size, md5 (md5 may be empty when Storage doesn't give one).
call '{"action":"list"}' > "$WORK/list.json"
jq -r '.files[] | [.bucket, .path, (.size|tostring), .md5] | @tsv' "$WORK/list.json" | sort > "$WORK/list.tsv"

# 2. Re-check every copy already here; anything missing, a different size or failing its md5 is fetched again.
files=0; bytes=0; problems=0; copied=0
: > "$WORK/want.tsv"
while IFS="$TAB" read -r bucket path size md5; do
  files=$((files + 1)); bytes=$((bytes + size))
  f="$DEST/$bucket/$path"
  if [ -f "$f" ] && [ "$(stat -c %s "$f")" = "$size" ] && { [ -z "$md5" ] || [ "$(md5sum "$f" | cut -d' ' -f1)" = "$md5" ]; }; then
    continue
  fi
  printf '%s\t%s\t%s\t%s\n' "$bucket" "$path" "$size" "$md5" >> "$WORK/want.tsv"
done < "$WORK/list.tsv"

# 3. Fetch them, 50 at a time, through short-lived links. Each download is checked before it takes the old copy's place.
mkdir -p "$WORK/batches"
split -l 50 "$WORK/want.tsv" "$WORK/batches/b."
STAMP=$(date +%Y-%m-%d)
for part in "$WORK"/batches/b.*; do
  [ -s "$part" ] || continue
  body=$(jq -Rn '{action: "urls", files: [inputs | split("\t") | {bucket: .[0], path: .[1]}]}' < "$part")
  call "$body" | jq -r '.files[] | [.bucket, .path, .url] | @tsv' > "$WORK/urls.tsv"
  while IFS="$TAB" read -r bucket path size md5; do
    url=$(awk -F "$TAB" -v b="$bucket" -v p="$path" '$1 == b && $2 == p { print $3; exit }' "$WORK/urls.tsv")
    if [ -z "$url" ] || ! curl -fsS --retry 3 -o "$WORK/dl" "$url"; then
      echo "Couldn't fetch $bucket/$path"; problems=$((problems + 1)); continue
    fi
    if [ "$(stat -c %s "$WORK/dl")" != "$size" ] || { [ -n "$md5" ] && [ "$(md5sum "$WORK/dl" | cut -d' ' -f1)" != "$md5" ]; }; then
      echo "Fetched $bucket/$path but it didn't match the list"; problems=$((problems + 1)); continue
    fi
    f="$DEST/$bucket/$path"
    if [ -e "$f" ]; then
      old="$DEST/.replaced/$STAMP/$bucket/$path"
      mkdir -p "$(dirname "$old")"; mv "$f" "$old"
    fi
    mkdir -p "$(dirname "$f")"; mv "$WORK/dl" "$f"
    copied=$((copied + 1))
  done < "$part"
done

# 4. Files here that the Study no longer has (taken out of an entry, a piece let go): kept, only counted.
( cd "$DEST" && for b in journal wardrobe booth garage; do [ -d "$b" ] && find "$b" -type f; done ) | sort > "$WORK/have.txt"
cut -f1,2 "$WORK/list.tsv" | tr '\t' '/' | sort > "$WORK/listed.txt"
kept=$(comm -23 "$WORK/have.txt" "$WORK/listed.txt" | wc -l | tr -d ' ')

# 5. The list as it stood, beside the copies, then tell the Study how it went.
{ printf 'bucket\tpath\tsize\tmd5\n'; cat "$WORK/list.tsv"; } > "$DEST/manifest.tsv"
call "$(printf '{"action":"report","files":%d,"bytes":%d,"copied":%d,"kept":%d,"problems":%d}' \
  "$files" "$bytes" "$copied" "$kept" "$problems")" > /dev/null
echo "$(date -u +%FT%TZ) $files files ($bytes bytes): $copied copied, $kept kept after leaving the Study, $problems problems"
[ "$problems" -eq 0 ]
