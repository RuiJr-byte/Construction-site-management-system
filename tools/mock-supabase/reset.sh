#!/usr/bin/env bash
# Recreate the local development database from the migration (LOCAL TEST ONLY).
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${1:-csm_dev}
dropdb --if-exists "$DB" && createdb "$DB"
psql -d "$DB" -q -v ON_ERROR_STOP=1 -f supabase/tests/00_mock_supabase.sql
for f in supabase/migrations/*.sql; do psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$f"; done
psql -d "$DB" -q -c "alter table storage.objects add constraint objects_bucket_name unique (bucket_id, name)"
rm -rf .mock-data/storage
