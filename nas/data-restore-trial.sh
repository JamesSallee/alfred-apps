#!/bin/sh
# A trial restore on the NAS that touches nothing live: brings a night's file back into a throwaway Postgres in Docker,
# prints each table's rows beside what the night held, then throws the database away. Nothing leaves the NAS.
#   sh data-restore-trial.sh "/volume2/media/Backups/Study data/study-data-YYYY-MM-DD.tar.gz"
# (no file given: the newest night in that folder). Needs Docker; runs data-restore.sh from beside this file.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
FILE="${1:-$(ls -1 "/volume2/media/Backups/Study data"/study-data-*.tar.gz | sort | tail -n 1)}"
NAME="study-restore-trial-$$"
PASS=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD="$PASS" postgres:17-alpine > /dev/null
trap 'docker rm -f "$NAME" > /dev/null 2>&1 || true' EXIT
i=0; until docker exec "$NAME" pg_isready -q -U postgres 2>/dev/null; do i=$((i + 1)); [ $i -gt 60 ] && { echo "Postgres didn't start."; exit 1; }; sleep 1; done
sleep 2
docker run --rm --network "container:$NAME" -e DATABASE_URL="postgresql://postgres:$PASS@localhost/postgres" \
  -v "$HERE/data-restore.sh:/data-restore.sh:ro" -v "$FILE:/night.tar.gz:ro" postgres:17-alpine \
  sh /data-restore.sh /night.tar.gz
echo "Trial restore of $(basename "$FILE") passed; the throwaway database is gone."
