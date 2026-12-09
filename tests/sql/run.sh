#!/usr/bin/env bash
# Applies the stub schema + admin migrations to a throwaway local database (twice, to prove they are re-runnable) and runs the SQL tests.
# owner-branches.test.sql runs after re-applying 20261207090000, because student-fee-pause.test.sql re-applies the older fee-pause migration (pre-branch policies).
# Usage: PGHOST=/tmp PGPORT=55432 PGUSER=postgres tests/sql/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=dfa_admin_test_$$
createdb "$DB"; trap 'dropdb --if-exists "$DB"' EXIT
P="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
$P -f tests/sql/stub-schema.sql >/dev/null 2>&1 || $P -f tests/sql/stub-schema.sql
for m in supabase/migrations/20261121120000_custom_installment_plan.sql supabase/migrations/20261125090000_student_info_payment_corrections.sql supabase/migrations/20261125120000_admin_portal_upgrade.sql supabase/migrations/20261125130000_admin_portal_hardening.sql supabase/migrations/20261125140000_payment_refund_guard.sql supabase/migrations/20261125150000_admin_portal_grants.sql supabase/migrations/20261125160000_admin_portal_grants_defaults.sql supabase/migrations/20261125170000_enrollment_delete_audit.sql supabase/migrations/20261125180000_revoke_dxtm_leftovers.sql supabase/migrations/20261125190000_revoke_dxtm_all_public.sql supabase/migrations/20261125200000_staff_permissions.sql supabase/migrations/20261125210000_admin_qa_round2.sql supabase/migrations/20261125220000_staff_invite_fix.sql supabase/migrations/20261125230000_invite_first_password_quiet.sql supabase/migrations/20261126090000_staff_money_gate.sql supabase/migrations/20261126100000_student_fee_pause.sql supabase/migrations/20261206120000_invite_resend_hardening.sql supabase/migrations/20261207090000_owner_admin_branches.sql; do
  $P -f "$m" >/dev/null 2>&1 || $P -f "$m"
  $P -f "$m" >/dev/null 2>&1 || { echo "not re-runnable: $m"; $P -f "$m"; exit 1; }
done
out=$($P -f tests/sql/admin-portal-upgrade.test.sql 2>&1 && $P -f tests/sql/staff-money-gate.test.sql 2>&1 && $P -f tests/sql/student-fee-pause.test.sql 2>&1 && $P -f tests/sql/staff-invite.test.sql 2>&1 && $P -f tests/sql/invite-first-password.test.sql 2>&1 && $P -f tests/sql/invite-resend.test.sql 2>&1 && $P -f supabase/migrations/20261207090000_owner_admin_branches.sql >/dev/null 2>&1 && $P -f tests/sql/owner-branches.test.sql 2>&1) || { echo "$out" | grep -v "^$" | sed "s/^psql:[^ ]* //"; exit 1; }
echo "$out" | sed -n 's/.*NOTICE:  //p'
DB=$DB bash tests/sql/race.sh || exit 1
echo "SQL tests passed"
