#!/usr/bin/env bash
# Rebuilds a scratch database and runs the SQL tests. Needs a local Postgres
# (PGHOST/PGPORT/PGUSER set).  Usage: bash supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${1:-csm_test}
dropdb --if-exists "$DB" && createdb "$DB"
psql -d "$DB" -q -v ON_ERROR_STOP=1 -f supabase/tests/00_mock_supabase.sql
for f in supabase/migrations/*.sql; do psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$f"; done
psql -d "$DB" -q -v ON_ERROR_STOP=1 -f supabase/tests/01_rules_and_rls.sql
psql -d "$DB" -q -v ON_ERROR_STOP=1 -f supabase/tests/02_qr_validity.sql
