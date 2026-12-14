#!/usr/bin/env bash
# Expected CURRENT/WAVE → next/dispatch_wave for scripts/ci_queue_next.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SCRIPT="${ROOT}/scripts/ci_queue_next.sh"
fail=0

expect() {
  local current="$1" wave="$2" want_next="$3" want_wave="$4" shard_total="${5:-}"
  local out next dw
  out="$(bash "$SCRIPT" "$current" "$wave" "$shard_total")"
  next="$(printf '%s\n' "$out" | awk -F= '/^next=/{print substr($0,6)}')"
  dw="$(printf '%s\n' "$out" | awk -F= '/^dispatch_wave=/{print substr($0,15)}')"
  if [ "$next" != "$want_next" ] || [ "$dw" != "$want_wave" ]; then
    echo "FAIL ${current} wave=${wave}: got next=${next} dispatch_wave=${dw} want next=${want_next} dispatch_wave=${want_wave}"
    fail=1
  else
    echo "OK ${current} wave=${wave} → ${next:-<empty>} / ${dw}"
  fi
}

expect covoro_field true covoro_formula true
expect covoro_formula true covoro_conditional true
expect covoro_conditional true covoro_multi_txn true
expect covoro_multi_txn true covoro_submit_multi_txn true
expect covoro_submit_multi_txn true "" false
expect sanity true "" false
expect sanity false "" false
expect simplified_field true simplified_formula false
expect simplified_formula true simplified_conditional false
expect simplified_conditional true "" false
expect covoro_ui_create true covoro_ui_conditional_create false
expect covoro_ui_conditional_create true "" false
expect covoro_ui_attachment true "" false
expect covoro_ui_attachment false "" false
expect covoro_ui_copy true covoro_ui_conditional_copy false
expect covoro_ui_edit true covoro_ui_conditional_edit false
expect covoro_submit_single true "" false
expect covoro_ui_copy false covoro_ui_conditional_copy false
expect covoro_ui_conditional_copy false "" false
expect covoro_ui_create false covoro_ui_conditional_create false
expect covoro_ui_conditional_create false "" false
expect covoro_ui_edit false covoro_ui_conditional_edit false
expect covoro_field false covoro_formula false
expect covoro_formula false covoro_conditional false
expect covoro_conditional false covoro_multi_txn false
expect covoro_multi_txn false covoro_submit_multi_txn false
expect covoro_submit_multi_txn false "" false
expect simplified_field false simplified_formula false
expect simplified_formula false simplified_conditional false
expect covoro_submit_single false "" false
expect "submit" false "" false
expect "submit 1" false "" false 5
expect "submit 5" false "" false 5
expect "submit 2" true "" false 4
expect "ui submit" false "" false
expect "ui submit 1" false "" false 6
expect "ui submit 6" false "" false 6
expect "ui submit 2" true "" false 4
expect "ui submit multi" false "" false
expect "ui submit multi 1" false "" false
expect "ui submit multi 2" false "" false
expect "ui submit multi 1" true "" false
expect "submit 2 transaction" false "submit 2 transaction part 2" false
expect "submit 2 transaction part 2" false "submit 2 transaction part 3" false
expect "submit 2 transaction part 3" false "submit 2 transaction part 4" false
expect "submit 2 transaction part 4" false "submit 2 transaction part 5" false
expect "submit 2 transaction part 5" false "submit 2 transaction part 6" false
expect "submit 2 transaction part 6" false "submit 7 transaction" false
expect "submit 3 transaction" false "" false
expect "submit 4 transaction" false "" false
expect "submit 5 transaction" false "" false
expect "submit 6 transaction" false "" false
expect "submit 7 transaction" false "" false
expect "submit 2 transaction" true "submit 2 transaction part 2" false
expect "ui submit 2 transaction" false "ui submit 2 transaction part 2" false
expect "ui submit 2 transaction part 2" false "ui submit 2 transaction part 3" false
expect "ui submit 2 transaction part 3" false "ui submit 2 transaction part 4" false
expect "ui submit 2 transaction part 4" false "ui submit 2 transaction part 5" false
expect "ui submit 2 transaction part 5" false "ui submit 2 transaction part 6" false
expect "ui submit 2 transaction part 6" false "ui submit 7 transaction" false
expect "ui submit 3 transaction" false "" false
expect "ui submit 4 transaction" false "" false
expect "ui submit 5 transaction" false "" false
expect "ui submit 6 transaction" false "" false
expect "ui submit 7 transaction" false "" false
expect "ui submit 2 transaction" true "ui submit 2 transaction part 2" false
expect covoro_submit_multi true "" false
expect unknown_suite true "" false

if [ "$fail" -ne 0 ]; then
  echo "ci_queue_next_test.sh failed"
  exit 1
fi
echo "ci_queue_next_test.sh passed"
