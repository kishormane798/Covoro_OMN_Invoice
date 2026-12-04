import { test } from "../Src/baseTest";
import { buildMultiTxnSelectionScenarioRow } from "../Helpers/excel/conditionalValidationHelper";
import { verifyConditionalScenario } from "../Helpers/excel/conditionalValidationSpecHelpers";
import { omitImportOfServicesRcmScenarios } from "../Helpers/excel/fieldValidationSpecSupport";
import {
  applySimplifiedTemplateEnv,
  clearSimplifiedTemplateEnv,
} from "../Helpers/excel/simplifiedTemplateContext";
import { MULTI_TXN_SELECTION_SCENARIOS } from "../testData/FieldValidations/multiTxnSelection";

const TEMPLATE = "Simplified";
const scenarios = omitImportOfServicesRcmScenarios(MULTI_TXN_SELECTION_SCENARIOS);

test.describe(`Multiple Invoice Transaction Type selection (${TEMPLATE})`, () => {
  test.describe.configure({ mode: "parallel" });

  test.beforeAll(() => {
    applySimplifiedTemplateEnv();
  });

  test.beforeEach(() => {
    applySimplifiedTemplateEnv();
  });

  test.afterAll(() => {
    clearSimplifiedTemplateEnv();
  });

  for (const scenario of scenarios) {
    test(scenario.title, async ({ page }) => {
      const rowData = buildMultiTxnSelectionScenarioRow(scenario);
      await verifyConditionalScenario(
        page,
        rowData,
        scenario.expectedErrorField,
        scenario.shouldError
      );
    });
  }
});
