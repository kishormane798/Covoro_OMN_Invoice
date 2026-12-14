import { test } from "../../Src/baseTest";
import {
  combinationSingleItemSubmitCasesForTransactionCount,
  combinationSingleItemSubmitCasesPart,
  SUBMIT_2_TRANSACTION_PART_SIZE,
} from "../../testData/FieldValidations/SubmitInvoiceMultiItem";
import { splitOmanTxnMasterLabels } from "../../testData/FieldValidations/ConditionalValidation";
import {
  runOmnUiSubmitInvoiceMultiItemCase,
  OMN_UI_SUBMIT_INVOICE_TEST_TIMEOUT_MS,
} from "../../Helpers/ui/omnUiSubmitInvoiceHelper";

const TRANSACTION_TYPE_COUNT = 2;
const PART = 3;
const partCases = combinationSingleItemSubmitCasesPart(
  TRANSACTION_TYPE_COUNT,
  PART
);
const total = combinationSingleItemSubmitCasesForTransactionCount(
  TRANSACTION_TYPE_COUNT
).length;
const partCount = Math.ceil(total / SUBMIT_2_TRANSACTION_PART_SIZE);
const rangeStart = (PART - 1) * SUBMIT_2_TRANSACTION_PART_SIZE + 1;
const rangeEnd = rangeStart + partCases.length - 1;

if (partCases.length === 0) {
  throw new Error(
    `2-transaction UI submit part ${PART} has no cases (${total} total).`
  );
}

test.describe(`Create Invoice via UI with ${TRANSACTION_TYPE_COUNT} transaction types, one line — part ${PART} of ${partCount} (cases ${rangeStart}–${rangeEnd})`, () => {
  test.describe.configure({ mode: "parallel", retries: 0 });

  for (const tc of partCases) {
    const row = tc.rows[0] ?? {};
    const transactionTypes = splitOmanTxnMasterLabels(
      row["Invoice Transaction Type Code"] ?? ""
    );
    const transactionLabel = transactionTypes.join(" and ");
    const currency = row["Invoice Currency Code"] ?? "OMR";
    const taxRate = String(row["Tax Rate"] ?? "").trim();
    const taxLabel = taxRate
      ? `${row["Tax Category"]} ${taxRate}%`
      : row["Tax Category"];
    test(
      `Given invoice type ${row["Invoice Type Code"] ?? ""} and transaction type ${transactionLabel} with ${taxLabel} (${currency}, 1 line) — When the invoice is created on the form and submitted — Then the invoice should be delivered.`,
      async ({ page }) => {
        test.setTimeout(OMN_UI_SUBMIT_INVOICE_TEST_TIMEOUT_MS);
        await runOmnUiSubmitInvoiceMultiItemCase(page, [row], {
          transactionTypes,
        });
      }
    );
  }
});
