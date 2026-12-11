#!/usr/bin/env bash
# Resolve the next Playwright suite for CI queue-next.
# Usage: ci_queue_next.sh <CURRENT> <WAVE> [SHARD_TOTAL]
# WAVE=true: cron / scheduled_wave —
# Covoro field → Covoro formula → Covoro conditional → Covoro multi-transaction selection → Covoro submit multi-item multi-transaction.
# Only that Covoro sequence is on the schedule. Other suites stay on their manual family.
# Full submit and UI submit are one job each and do not chain.
# Two manual cycles: submit 2 transaction → 3 → 4 → 5 → 6 → 7, and the same sequence for ui submit. They do not cross.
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
    "submit 2 transaction") echo "submit 3 transaction" ;;
    "submit 3 transaction") echo "submit 4 transaction" ;;
    "submit 4 transaction") echo "submit 5 transaction" ;;
    "submit 5 transaction") echo "submit 6 transaction" ;;
    "submit 6 transaction") echo "submit 7 transaction" ;;
    "ui submit 2 transaction") echo "ui submit 3 transaction" ;;
    "ui submit 3 transaction") echo "ui submit 4 transaction" ;;
    "ui submit 4 transaction") echo "ui submit 5 transaction" ;;
    "ui submit 5 transaction") echo "ui submit 6 transaction" ;;
    "ui submit 6 transaction") echo "ui submit 7 transaction" ;;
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
