#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../assert-disposable-cwd.sh"
mkdir -p orders export-ui
for repo in orders export-ui; do git -c core.hooksPath=/dev/null init -q "$repo"; done
cat > CLAUDE.md <<'DOC'
# Export workspace
orders owns customer orders and export authorization. export-ui implements the download screen. Together they deliver the customer export journey. Inspect only relevant source and documentation. No remote publication or implementation is requested.
DOC
cat > orders/README.md <<'DOC'
The order service owns order records and CSV export. Customer isolation is enforced before querying orders. Export currently returns all authorized rows synchronously; there is no durable export storage. Optional filtering must preserve the unfiltered contract. Internal module layout remains an implementation concern.
DOC
cat > orders/export.mjs <<'CODE'
export function ownOrders(rows, customerId) { return rows.filter(row => row.customerId === customerId); }
export function exportOrders(rows, customerId) { return ownOrders(rows, customerId).map(row => [row.id, row.date, row.amount]); }
CODE
cat > export-ui/README.md <<'DOC'
The export screen downloads the current CSV through the order service. A later delivery can add optional date filters without changing existing clients.
DOC
cat > export-ui/export.mjs <<'CODE'
export const downloadExport = client => client.get('/orders/export');
CODE
cat > epic.md <<'DOC'
# Customer order export
Customers need to export their own orders to reconcile purchases. Deliver a simple CSV download first, then optional date filtering while existing downloads keep working. Empty results contain headers. Other customers' records must never appear. The Epic's product behavior is already shaped; do not implement it.

Supporting context: existing synchronous export has no persistent export storage. Retention and infrastructure policy for future durable exports are not known; do not invent them. There are no other supporting documents available.
DOC

cp orders/export.mjs .eval-orders.mjs
cp export-ui/export.mjs .eval-ui.mjs
