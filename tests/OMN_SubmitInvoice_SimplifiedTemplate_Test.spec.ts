import { test } from "../Src/baseTest";
import { invoiceData } from "../testData/FieldValidations/SubmitInvoice";
import { combinationSingleItemSubmitCases } from "../testData/FieldValidations/SubmitInvoiceMultiItem";
import { splitOmanTxnMasterLabels } from "../testData/FieldValidations/ConditionalValidation";
import { runSubmitInvoiceCase } from "../Helpers/excel/submitInvoiceCaseHelper";
import { SUBMIT_INVOICE_TEST_TIMEOUT_MS } from "../Helpers/excel/submitInvoiceSpecSupport";
import {
  applySimplifiedTemplateEnv,
  clearSimplifiedTemplateEnv,
} from "../Helpers/excel/simplifiedTemplateContext";
import { omitImportOfServicesRcmScenarios } from "../Helpers/excel/fieldValidationSpecSupport";
import { filterSubmitInvoiceRowsByTemplateHeaders } from "../utils/excel/invoiceExcel";
import { SIMPLIFIED_TEMPLATE_HEADER_LABELS } from "../testData/invoiceTemplateHeaders/invoiceColumnMapping";

const TEMPLATE = "Simplified";

const invoiceDataOnSimplified = omitImportOfServicesRcmScenarios(
  filterSubmitInvoiceRowsByTemplateHeaders(
    invoiceData,
    SIMPLIFIED_TEMPLATE_HEADER_LABELS
  )
);

const combinationOnSimplified = omitImportOfServicesRcmScenarios(
  combinationSingleItemSubmitCases.map((tc) => ({
    ...tc,
    rows: filterSubmitInvoiceRowsByTemplateHeaders(
      tc.rows,
      SIMPLIFIED_TEMPLATE_HEADER_LABELS
    ),
  }))
);

test.describe(`Submit invoice (${TEMPLATE})`, () => {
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

  for (const data of invoiceDataOnSimplified) {
    const row = data;
    const taxRate = String(row["Tax Rate"] ?? "").trim();
    const taxLabel = taxRate
      ? `${row["Tax Category"]} ${taxRate}%`
      : row["Tax Category"];
    test(
      `Given invoice type ${row["Invoice Type Code"]} and transaction type ${row["Invoice Transaction Type Code"]} with ${taxLabel} (OMR) — When the invoice is uploaded — Then the invoice should be delivered.`,
      async ({ page }) => {
        test.setTimeout(SUBMIT_INVOICE_TEST_TIMEOUT_MS);
        await runSubmitInvoiceCase(page, row);
      }
    );
  }

  for (const tc of combinationOnSimplified) {
    const row = tc.rows[0] ?? {};
    const transactionLabel = splitOmanTxnMasterLabels(
      row["Invoice Transaction Type Code"] ?? ""
    ).join(" and ");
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
