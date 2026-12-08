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
      `Given invoice type ${first["Invoice Type Code"] ?? ""} and transaction type ${first["Invoice Transaction Type Code"] ?? ""} (OMR, 4 lines) — When the invoice is uploaded — Then the invoice should be delivered.`,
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
    const transactionLabel = splitOmanTxnMasterLabels(
      first["Invoice Transaction Type Code"] ?? ""
    ).join(" and ");
    test(
      `Given invoice type ${first["Invoice Type Code"] ?? ""} and transaction type ${transactionLabel} (OMR, ${tc.rows.length} lines) — When the invoice is uploaded — Then the invoice should be delivered.`,
      async ({ page }) => {
        test.setTimeout(SUBMIT_INVOICE_TEST_TIMEOUT_MS);
        await runSubmitInvoiceMultiItemCase(page, tc.rows);
      }
    );
  }
});
