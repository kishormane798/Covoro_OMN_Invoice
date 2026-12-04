import { test } from "../Src/baseTest";
import { runSubmitMultiTxnSelectionCase } from "../Helpers/excel/submitInvoiceCaseHelper";
import { SUBMIT_INVOICE_TEST_TIMEOUT_MS } from "../Helpers/excel/submitInvoiceSpecSupport";
import { omitImportOfServicesRcmScenarios } from "../Helpers/excel/fieldValidationSpecSupport";
import {
  applySimplifiedTemplateEnv,
  clearSimplifiedTemplateEnv,
} from "../Helpers/excel/simplifiedTemplateContext";
import { MULTI_TXN_SELECTION_SCENARIOS } from "../testData/FieldValidations/multiTxnSelection";

const TEMPLATE = "Simplified";
const validScenarios = omitImportOfServicesRcmScenarios(
  MULTI_TXN_SELECTION_SCENARIOS.filter((scenario) => !scenario.shouldError)
);

test.describe(`Submit valid transaction type combinations (${TEMPLATE})`, () => {
  test.describe.configure({ mode: "parallel", retries: 0 });

  test.beforeAll(() => {
    applySimplifiedTemplateEnv();
  });

  test.beforeEach(() => {
    applySimplifiedTemplateEnv();
  });

  test.afterAll(() => {
    clearSimplifiedTemplateEnv();
  });

  for (const scenario of validScenarios) {
    test(
      scenario.title.replace(
        "Then the invoice should be accepted.",
        "Then the invoice should be delivered."
      ),
      async ({ page }) => {
        test.setTimeout(SUBMIT_INVOICE_TEST_TIMEOUT_MS);
        await runSubmitMultiTxnSelectionCase(page, scenario);
      }
    );
  }
});
