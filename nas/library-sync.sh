#!/bin/sh
# The Library's NAS bookcase: once a night, send the Calibre-Web library's titles, authors, ISBNs, years, series, tags and date added (never the
# files) to the Reading Room's library-nas function. Runs in the small container in nas/docker-compose.yml.
#   LIBRARY_NAS_URL    the function's address (https://<project>.supabase.co/functions/v1/library-nas)
#   LIBRARY_NAS_TOKEN  the NAS token (its SHA-256 is in the room's data; the token itself lives only on the NAS)
#   LIBRARY_BASE       optional: Calibre-Web's address on the tailnet, so each book can link to its page there
#   METADATA_DB        Calibre's metadata.db, mounted read-only (default /calibre/metadata.db)
set -eu
DB="${METADATA_DB:-/calibre/metadata.db}"
# A copy, so a library being written to mid-import is never locked by this read. Calibre keeps its newest changes in
# metadata.db-wal until they're merged in, so that comes too (or the list runs a change behind).
rm -f /tmp/metadata.db /tmp/metadata.db-wal /tmp/metadata.db-shm
cp "$DB" /tmp/metadata.db
[ -f "$DB-wal" ] && cp "$DB-wal" /tmp/metadata.db-wal
ROWS=$(sqlite3 -json /tmp/metadata.db "
  SELECT b.id AS cid, b.title AS title, strftime('%Y', b.pubdate) AS year,
    (SELECT group_concat(a.name, '|') FROM books_authors_link l JOIN authors a ON a.id = l.author WHERE l.book = b.id) AS authors,
    (SELECT val FROM identifiers i WHERE i.book = b.id AND i.type = 'isbn' LIMIT 1) AS isbn,
    (SELECT s.name FROM books_series_link sl JOIN series s ON s.id = sl.series WHERE sl.book = b.id LIMIT 1) AS series,
    b.series_index AS seriesIndex,
    (SELECT group_concat(t.name, '|') FROM books_tags_link tl JOIN tags t ON t.id = tl.tag WHERE tl.book = b.id) AS tags,
    date(b.timestamp) AS added
  FROM books b ORDER BY b.id;")
rm -f /tmp/metadata.db /tmp/metadata.db-wal /tmp/metadata.db-shm
[ -n "$ROWS" ] || ROWS="[]"
printf '{"base":"%s","books":%s}' "${LIBRARY_BASE:-}" "$ROWS" > /tmp/books.json
curl -fsS -X POST "$LIBRARY_NAS_URL" -H "Authorization: Bearer $LIBRARY_NAS_TOKEN" -H "Content-Type: application/json" \
  --data-binary @/tmp/books.json
echo " $(date -u +%FT%TZ)"
