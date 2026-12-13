#!/usr/bin/env bash
# Runs the migration, seed and RLS tests against a throwaway database on a
# plain Postgres with PostGIS. PGHOST/PGPORT/PGUSER select the server.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${TEST_DB:-gotos_test}
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists $DB" -c "create database $DB"
$P -d "$DB" -f supabase/tests/supabase_stub.sql
for f in supabase/migrations/*.sql; do $P -d "$DB" -f "$f"; done
$P -d "$DB" -f supabase/seed.sql
psql -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/rls_test.sql
