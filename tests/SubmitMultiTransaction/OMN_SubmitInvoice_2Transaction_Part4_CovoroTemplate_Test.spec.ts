import { test } from "../../Src/baseTest";
import {
  combinationSingleItemSubmitCasesForTransactionCount,
  combinationSingleItemSubmitCasesPart,
  SUBMIT_2_TRANSACTION_PART_SIZE,
} from "../../testData/FieldValidations/SubmitInvoiceMultiItem";
import { splitOmanTxnMasterLabels } from "../../testData/FieldValidations/ConditionalValidation";
import { runSubmitInvoiceCase } from "../../Helpers/excel/submitInvoiceCaseHelper";
import {
  SUBMIT_INVOICE_TEMPLATE as TEMPLATE,
  SUBMIT_INVOICE_TEST_TIMEOUT_MS,
} from "../../Helpers/excel/submitInvoiceSpecSupport";

const TRANSACTION_TYPE_COUNT = 2;
const PART = 4;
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
    `2-transaction submit part ${PART} has no cases (${total} total).`
  );
}

test.describe(`Submit invoice with ${TRANSACTION_TYPE_COUNT} transaction types, one line (${TEMPLATE}) — part ${PART} of ${partCount} (cases ${rangeStart}–${rangeEnd})`, () => {
  test.describe.configure({ mode: "parallel", retries: 0 });

  for (const tc of partCases) {
    const row = tc.rows[0] ?? {};
    const labels = splitOmanTxnMasterLabels(
      row["Invoice Transaction Type Code"] ?? ""
    );
    const transactionLabel = labels.join(" and ");
    const taxRate = String(row["Tax Rate"] ?? "").trim();
    const taxLabel = taxRate
      ? `${row["Tax Category"]} ${taxRate}%`
      : row["Tax Category"];
    test(
      `Given invoice type ${row["Invoice Type Code"] ?? ""} and transaction type ${transactionLabel} with ${taxLabel} (OMR, 1 line) — When the invoice is uploaded — Then the invoice should be delivered.`,
      async ({ page }) => {
        test.setTimeout(SUBMIT_INVOICE_TEST_TIMEOUT_MS);
        await runSubmitInvoiceCase(page, row);
      }
    );
  }
});
