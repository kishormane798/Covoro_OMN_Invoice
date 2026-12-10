import { test } from "../Src/baseTest";
import * as FV from "../testData/FieldValidations";
import {
  combinationMultiItemSubmitCases,
  multiItemInvoiceCases,
} from "../testData/FieldValidations/SubmitInvoiceMultiItem";
import { splitOmanTxnMasterLabels } from "../testData/FieldValidations/ConditionalValidation";
import { runSubmitInvoiceMultiItemCase } from "../Helpers/excel/submitInvoiceCaseHelper";
import {
  SUBMIT_INVOICE_TEMPLATE as TEMPLATE,
  SUBMIT_MULTI_ITEM_TEST_TIMEOUT_MS as SUBMIT_INVOICE_TEST_TIMEOUT_MS,
} from "../Helpers/excel/submitInvoiceSpecSupport";

/** Every transaction type on the submitted lines, in first-seen order. */
function submittedTransactionTypePhrase(
  rows: Array<Record<string, string>>
): string {
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const label of splitOmanTxnMasterLabels(
      row["Invoice Transaction Type Code"] ?? ""
    )) {
      if (seen.has(label)) continue;
      seen.add(label);
      labels.push(label);
    }
  }
  if (labels.length === 0) return "transaction type";
  if (labels.length === 1) return `transaction type ${labels[0]}`;
  if (labels.length === 2) {
    return `transaction types ${labels[0]} and ${labels[1]}`;
  }
  const head = labels.slice(0, -1).join(", ");
  return `transaction types ${head}, and ${labels[labels.length - 1]}`;
}

test.describe(`Submit invoice multi-item (${TEMPLATE})`, () => {
  test.describe.configure({ mode: "parallel", retries: 0 });

  for (const tc of multiItemInvoiceCases) {
    const invoiceTypeCode = tc.rows[0]?.["Invoice Type Code"] ?? "";
    // Do not run Self-billed invoice / Self billed credit note.
    if (
      (FV.SELF_BILLED_DOCUMENT_INVOICE_TYPES as readonly string[]).includes(
        invoiceTypeCode
      )
    ) {
      continue;
    }
    const first = tc.rows[0] ?? {};
    test(
      `Given invoice type ${first["Invoice Type Code"] ?? ""} and ${submittedTransactionTypePhrase(tc.rows)} (OMR, 4 lines) — When the invoice is uploaded — Then the invoice should be delivered.`,
      async ({ page }) => {
        test.setTimeout(SUBMIT_INVOICE_TEST_TIMEOUT_MS);
        await runSubmitInvoiceMultiItemCase(page, tc.rows);
      }
    );
  }
});

test.describe(`Submit invoice transaction combinations, multiple lines (${TEMPLATE})`, () => {
  test.describe.configure({ mode: "parallel", retries: 0 });

  for (const tc of combinationMultiItemSubmitCases) {
    const first = tc.rows[0] ?? {};
    test(
      `Given invoice type ${first["Invoice Type Code"] ?? ""} and ${submittedTransactionTypePhrase(tc.rows)} (OMR, ${tc.rows.length} lines) — When the invoice is uploaded — Then the invoice should be delivered.`,
      async ({ page }) => {
        test.setTimeout(SUBMIT_INVOICE_TEST_TIMEOUT_MS);
        await runSubmitInvoiceMultiItemCase(page, tc.rows);
      }
    );
  }
});
