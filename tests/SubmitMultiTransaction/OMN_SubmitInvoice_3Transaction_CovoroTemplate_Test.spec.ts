import { test } from "../../Src/baseTest";
import { combinationSingleItemSubmitCases } from "../../testData/FieldValidations/SubmitInvoiceMultiItem";
import { splitOmanTxnMasterLabels } from "../../testData/FieldValidations/ConditionalValidation";
import { runSubmitInvoiceCase } from "../../Helpers/excel/submitInvoiceCaseHelper";
import {
  SUBMIT_INVOICE_TEMPLATE as TEMPLATE,
  SUBMIT_INVOICE_TEST_TIMEOUT_MS,
} from "../../Helpers/excel/submitInvoiceSpecSupport";

const TRANSACTION_TYPE_COUNT = 3;

test.describe(`Submit invoice with ${TRANSACTION_TYPE_COUNT} transaction types, one line (${TEMPLATE})`, () => {
  test.describe.configure({ mode: "parallel", retries: 0 });

  for (const tc of combinationSingleItemSubmitCases) {
    const row = tc.rows[0] ?? {};
    const labels = splitOmanTxnMasterLabels(
      row["Invoice Transaction Type Code"] ?? ""
    );
    if (labels.length !== TRANSACTION_TYPE_COUNT) continue;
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
