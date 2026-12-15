import { test } from "../Src/baseTest";
import { SUBMIT_MULTI_ITEM_TEST_TIMEOUT_MS } from "../Helpers/excel/submitInvoiceSpecSupport";
import {
  SUBMIT_FORMULA_TOLERANCE_CASES,
  runSubmitFormulaToleranceCase,
} from "../Helpers/excel/submitFormulaToleranceHelper";
import {
  getCachedInvoiceTemplateHeaders,
  hasHeaderLabel,
} from "../utils/excel/invoiceExcel";

test.describe("Submit invoice totals within 0.003 of the calculated value", () => {
  test.describe.configure({ mode: "parallel", retries: 0 });

  let headers: string[] = [];

  test.beforeAll(async () => {
    headers = await getCachedInvoiceTemplateHeaders();
  });

  for (const tc of SUBMIT_FORMULA_TOLERANCE_CASES) {
    test(tc.title, async ({ page }) => {
      test.setTimeout(SUBMIT_MULTI_ITEM_TEST_TIMEOUT_MS);
      test.skip(
        !hasHeaderLabel(headers, tc.excelHeader),
        `Template has no column: ${tc.excelHeader}`
      );
      await runSubmitFormulaToleranceCase(page, tc);
    });
  }
});
