import { test } from "../Src/baseTest";
import { runSubmitInvoiceMultiItemCase } from "../Helpers/excel/submitInvoiceCaseHelper";
import { SUBMIT_MULTI_ITEM_TEST_TIMEOUT_MS } from "../Helpers/excel/submitInvoiceSpecSupport";
import { omitImportOfServicesRcmScenarios } from "../Helpers/excel/fieldValidationSpecSupport";
import {
  applySimplifiedTemplateEnv,
  clearSimplifiedTemplateEnv,
} from "../Helpers/excel/simplifiedTemplateContext";
import { filterSubmitInvoiceRowsByTemplateHeaders } from "../utils/excel/invoiceExcel";
import { SIMPLIFIED_TEMPLATE_HEADER_LABELS } from "../testData/invoiceTemplateHeaders/invoiceColumnMapping";
import { multiTxnMultiItemSubmitCases } from "../testData/FieldValidations/SubmitInvoiceMultiItem";

const TEMPLATE = "Simplified";

const casesOnSimplified = omitImportOfServicesRcmScenarios(
  multiTxnMultiItemSubmitCases.map((tc) => ({
    ...tc,
    rows: filterSubmitInvoiceRowsByTemplateHeaders(
      tc.rows,
      SIMPLIFIED_TEMPLATE_HEADER_LABELS
    ),
  }))
);

test.describe(`Submit valid transaction type combinations, multi-item (${TEMPLATE})`, () => {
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

  for (const tc of casesOnSimplified) {
    test(tc.name, async ({ page }) => {
      test.setTimeout(SUBMIT_MULTI_ITEM_TEST_TIMEOUT_MS);
      await runSubmitInvoiceMultiItemCase(page, tc.rows);
    });
  }
});
