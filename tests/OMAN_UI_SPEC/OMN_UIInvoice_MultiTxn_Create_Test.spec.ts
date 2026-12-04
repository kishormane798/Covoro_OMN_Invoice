import { test } from "../../Src/baseTest";
import { runOmnUiMultiTxnSelectionCase } from "../../Helpers/ui/omnUiInvoiceHelper";
import { MULTI_TXN_SELECTION_SCENARIOS } from "../../testData/FieldValidations/multiTxnSelection";
import { OMN_UI_INVOICE_TEST_TIMEOUT_MS } from "../../testData/ui/omnUiInvoiceValidation";

test.describe("Create Invoice UI — multiple transaction types", () => {
  test.describe.configure({
    mode: "parallel",
    timeout: OMN_UI_INVOICE_TEST_TIMEOUT_MS,
  });

  for (const scenario of MULTI_TXN_SELECTION_SCENARIOS) {
    test(scenario.uiCreateTitle, async ({ page }) => {
      await runOmnUiMultiTxnSelectionCase(page, "create", scenario);
    });
  }
});
