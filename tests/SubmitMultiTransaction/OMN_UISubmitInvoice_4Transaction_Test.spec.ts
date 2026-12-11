import { test } from "../../Src/baseTest";
import { combinationSingleItemSubmitCases } from "../../testData/FieldValidations/SubmitInvoiceMultiItem";
import { splitOmanTxnMasterLabels } from "../../testData/FieldValidations/ConditionalValidation";
import {
  runOmnUiSubmitInvoiceMultiItemCase,
  OMN_UI_SUBMIT_INVOICE_TEST_TIMEOUT_MS,
} from "../../Helpers/ui/omnUiSubmitInvoiceHelper";

const TRANSACTION_TYPE_COUNT = 4;

test.describe(`Create Invoice via UI with ${TRANSACTION_TYPE_COUNT} transaction types, one line`, () => {
  test.describe.configure({ mode: "parallel", retries: 0 });

  for (const tc of combinationSingleItemSubmitCases) {
    const row = tc.rows[0] ?? {};
    const transactionTypes = splitOmanTxnMasterLabels(
      row["Invoice Transaction Type Code"] ?? ""
    );
    if (transactionTypes.length !== TRANSACTION_TYPE_COUNT) continue;
    const transactionLabel = transactionTypes.join(" and ");
    const currency = row["Invoice Currency Code"] ?? "OMR";
    const taxRate = String(row["Tax Rate"] ?? "").trim();
    const taxLabel = taxRate
      ? `${row["Tax Category"]} ${taxRate}%`
      : row["Tax Category"];
    test(
      `Given invoice type ${row["Invoice Type Code"] ?? ""} and transaction type ${transactionLabel} with ${taxLabel} (${currency}, 1 line) — When the invoice is created on the form and submitted — Then the invoice should be delivered.`,
      async ({ page }) => {
        test.setTimeout(OMN_UI_SUBMIT_INVOICE_TEST_TIMEOUT_MS);
        await runOmnUiSubmitInvoiceMultiItemCase(page, [row], {
          transactionTypes,
        });
      }
    );
  }
});
