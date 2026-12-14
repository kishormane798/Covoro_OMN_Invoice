#!/usr/bin/env bash
# Resolve the next Playwright suite for CI queue-next.
# Usage: ci_queue_next.sh <CURRENT> <WAVE> [SHARD_TOTAL]
# WAVE=true: cron / scheduled_wave —
# Covoro field → Covoro formula → Covoro conditional → Covoro multi-transaction selection → Covoro submit multi-item multi-transaction.
# Only that Covoro sequence is on the schedule. Other suites stay on their manual family.
# Full submit and UI submit are one job each and do not chain.
# Two manual cycles: submit 2 transaction parts (300 cases each) then submit 7 transaction, and the same sequence for ui submit. Counts 3, 4, 5, and 6 are not queued. The two cycles do not cross.
# Otherwise: family pair only (Create/Edit/Covoro/Simplified/Copy pair).
# Covoro conditional continues to multi-transaction selection, then Covoro submit multi-item multi-transaction.
# Unknown → empty next.
set -euo pipefail

CURRENT="${1:-}"
WAVE="${2:-false}"
SHARD_TOTAL="${3:-}"
NEXT=""
DISPATCH_WAVE="false"

cron_next() {
  case "$1" in
    covoro_field) echo "covoro_formula" ;;
    covoro_formula) echo "covoro_conditional" ;;
    covoro_conditional) echo "covoro_multi_txn" ;;
    covoro_multi_txn) echo "covoro_submit_multi_txn" ;;
    *) echo "" ;;
  esac
}

family_next() {
  case "$1" in
    covoro_ui_create) echo "covoro_ui_conditional_create" ;;
    covoro_ui_edit) echo "covoro_ui_conditional_edit" ;;
    covoro_field) echo "covoro_formula" ;;
    covoro_formula) echo "covoro_conditional" ;;
    covoro_conditional) echo "covoro_multi_txn" ;;
    covoro_multi_txn) echo "covoro_submit_multi_txn" ;;
    simplified_field) echo "simplified_formula" ;;
    simplified_formula) echo "simplified_conditional" ;;
    covoro_ui_copy) echo "covoro_ui_conditional_copy" ;;
    "submit 2 transaction") echo "submit 2 transaction part 2" ;;
    "submit 2 transaction part 2") echo "submit 2 transaction part 3" ;;
    "submit 2 transaction part 3") echo "submit 2 transaction part 4" ;;
    "submit 2 transaction part 4") echo "submit 2 transaction part 5" ;;
    "submit 2 transaction part 5") echo "submit 2 transaction part 6" ;;
    "submit 2 transaction part 6") echo "submit 7 transaction" ;;
    "ui submit 2 transaction") echo "ui submit 2 transaction part 2" ;;
    "ui submit 2 transaction part 2") echo "ui submit 2 transaction part 3" ;;
    "ui submit 2 transaction part 3") echo "ui submit 2 transaction part 4" ;;
    "ui submit 2 transaction part 4") echo "ui submit 2 transaction part 5" ;;
    "ui submit 2 transaction part 5") echo "ui submit 2 transaction part 6" ;;
    "ui submit 2 transaction part 6") echo "ui submit 7 transaction" ;;
    *) echo "" ;;
  esac
}

if [ "$WAVE" = "true" ]; then
  CRON="$(cron_next "$CURRENT")"
  if [ -n "$CRON" ]; then
    NEXT="$CRON"
    DISPATCH_WAVE="true"
  else
    NEXT="$(family_next "$CURRENT")"
    DISPATCH_WAVE="false"
  fi
else
  NEXT="$(family_next "$CURRENT")"
  DISPATCH_WAVE="false"
fi

echo "next=${NEXT}"
echo "dispatch_wave=${DISPATCH_WAVE}"
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  echo "next=${NEXT}" >> "$GITHUB_OUTPUT"
  echo "dispatch_wave=${DISPATCH_WAVE}" >> "$GITHUB_OUTPUT"
fi
