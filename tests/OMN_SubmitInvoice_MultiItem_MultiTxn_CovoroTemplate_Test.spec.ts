import { test } from "../Src/baseTest";
import { runSubmitInvoiceMultiItemCase } from "../Helpers/excel/submitInvoiceCaseHelper";
import {
  SUBMIT_INVOICE_TEMPLATE as TEMPLATE,
  SUBMIT_MULTI_ITEM_TEST_TIMEOUT_MS,
} from "../Helpers/excel/submitInvoiceSpecSupport";
import { multiTxnMultiItemSubmitCases } from "../testData/FieldValidations/SubmitInvoiceMultiItem";

test.describe(`Submit valid transaction type combinations, multi-item (${TEMPLATE})`, () => {
  test.describe.configure({ mode: "parallel", retries: 0 });

  for (const tc of multiTxnMultiItemSubmitCases) {
    test(tc.name, async ({ page }) => {
      test.setTimeout(SUBMIT_MULTI_ITEM_TEST_TIMEOUT_MS);
      await runSubmitInvoiceMultiItemCase(page, tc.rows);
    });
  }
});
