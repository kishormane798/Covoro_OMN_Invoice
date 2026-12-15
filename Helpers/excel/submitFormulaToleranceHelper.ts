/**
 * Submit a 3-line Covoro invoice whose item amounts stay at two decimals,
 * then shift one invoice total by ±0.001, ±0.002, or ±0.003 and wait for delivery.
 *
 * Item gross prices 100.20, 50.40, and 25.60 at 5% VAT already calculate to
 * two-decimal item net, line net, line VAT, and line total. Those cells are
 * left as the generator wrote them.
 *
 * OMR covers the shared invoice totals. USD uses exchange rate 3.67 and also
 * covers Invoice total tax amount in tax accounting currency.
 * Total Amount Due (Profit Margin) is omitted; that column is only filled on
 * a Profit Margin invoice.
 */
import fs from "fs";
import type { Page } from "@playwright/test";
import { flowLog } from "../diagnosticLog";
import { omanBuyerElectronic, omanBuyerVat } from "./fieldValidationExcelPackHelper";
import {
  buildFormulaSubmitRow,
  CALCULATED_FIELD_MISMATCH_TARGETS,
  isInvoiceLevelCalculatedTarget,
  type CurrencyMode,
  type FormulaDataRow,
} from "./formulaValidationHelper";
import { isSimplifiedTemplateEnv } from "./simplifiedTemplateContext";
import { openUploadPage } from "./uploadHelper";
import { DashboardPage } from "../../pageObjects/OMN_DashboardPage";
import {
  generateInvoiceFromSubmitRows,
  INVOICE_TEMPLATE_DATA_ROW,
  patchInvoiceDataCellInFile,
  patchInvoiceTextCellInFile,
  readInvoiceTextCellFromFile,
} from "../../utils/excel/invoiceExcel";

const LINE_COUNT = 3;
const LINE_GROSS_PRICES = ["100.20", "50.40", "25.60"] as const;
const PROFIT_MARGIN_HEADER = "Total Amount Due (Profit Margin)";
const BUYER_VAT_FIELD = "Buyer VAT identifier";
const BUYER_ELECTRONIC_FIELD = "Buyer electronic address";

/** Both sides of 0.001, 0.002, and 0.003. */
export const SUBMIT_FORMULA_TOLERANCE_DELTAS = [
  0.001, -0.001, 0.002, -0.002, 0.003, -0.003,
] as const;

const SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS = (() => {
  const raw = process.env.SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS?.trim();
  if (raw) {
    const n = Number.parseInt(raw, 10);
    if (Number.isFinite(n) && n >= 60_000) return n;
  }
  return 2 * 60 * 1000;
})();

export type SubmitFormulaToleranceCase = {
  title: string;
  mode: CurrencyMode;
  shortName: string;
  excelHeader: string;
  delta: number;
};

function currencyLabel(mode: CurrencyMode): string {
  return mode === "omr" ? "OMR" : "USD";
}

function deltaPhrase(delta: number): string {
  const amount = Math.abs(delta).toFixed(3);
  return delta > 0 ? `${amount} above` : `${amount} below`;
}

function titleFor(shortName: string, mode: CurrencyMode, delta: number): string {
  return `${shortName} ${deltaPhrase(delta)} the calculated value on a 3-line ${currencyLabel(mode)} invoice should be delivered. (${shortName})`;
}

function invoiceTotalTargets(mode: CurrencyMode) {
  return CALCULATED_FIELD_MISMATCH_TARGETS.filter((target) => {
    if (!isInvoiceLevelCalculatedTarget(target)) return false;
    if (target.excelHeader === PROFIT_MARGIN_HEADER) return false;
    if (mode === "omr" && target.foreignOnly) return false;
    return true;
  });
}

export const SUBMIT_FORMULA_TOLERANCE_CASES: SubmitFormulaToleranceCase[] = (
  ["omr", "foreign"] as const
).flatMap((mode) =>
  invoiceTotalTargets(mode).flatMap((target) =>
    SUBMIT_FORMULA_TOLERANCE_DELTAS.map((delta) => ({
      title: titleFor(target.shortName, mode, delta),
      mode,
      shortName: target.shortName,
      excelHeader: target.excelHeader,
      delta,
    }))
  )
);

function toleranceLineRow(lineNumber: number): FormulaDataRow {
  return {
    name: `Submit formula tolerance line ${lineNumber}`,
    itemPriceBaseQty: 1,
    itemGrossPrice: LINE_GROSS_PRICES[lineNumber - 1],
    itemPriceDiscount: 0,
    invoicedQty: 1,
    lineCharge: 0,
    lineAllowance: 0,
    taxRate: 5,
    docCharges: 0,
    docAllowances: 0,
    paidAmount: 0,
    roundingAmount: 0,
    invoiceLineIdentifier: String(lineNumber),
    itemName: `Goods line ${lineNumber}`,
  };
}

function applyToleranceDelta(base: number, delta: number): number {
  return Number((base + delta).toFixed(3));
}

function stampBuyerOnAllLines(filePath: string): void {
  for (let offset = 0; offset < LINE_COUNT; offset++) {
    const dataRow = INVOICE_TEMPLATE_DATA_ROW + offset;
    if (!isSimplifiedTemplateEnv()) {
      patchInvoiceTextCellInFile(filePath, BUYER_VAT_FIELD, omanBuyerVat(), dataRow);
    }
    patchInvoiceTextCellInFile(
      filePath,
      BUYER_ELECTRONIC_FIELD,
      omanBuyerElectronic(),
      dataRow
    );
  }
}

function patchInvoiceTotalOnAllLines(
  filePath: string,
  excelHeader: string,
  patched: number
): void {
  for (let offset = 0; offset < LINE_COUNT; offset++) {
    patchInvoiceDataCellInFile(
      filePath,
      excelHeader,
      patched,
      INVOICE_TEMPLATE_DATA_ROW + offset
    );
  }
}

async function generateThreeLineToleranceWorkbook(
  testCase: SubmitFormulaToleranceCase
): Promise<{ filePath: string; invoiceNumber: string; correct: number; patched: number }> {
  const rows = [1, 2, 3].map((lineNumber) =>
    buildFormulaSubmitRow(toleranceLineRow(lineNumber), testCase.mode)
  );
  const { filePath, invoiceNumber } = await generateInvoiceFromSubmitRows(rows);
  stampBuyerOnAllLines(filePath);

  const raw = readInvoiceTextCellFromFile(
    filePath,
    testCase.excelHeader,
    INVOICE_TEMPLATE_DATA_ROW
  ).value.trim();
  const correct = Number(raw);
  if (!Number.isFinite(correct)) {
    throw new Error(
      `No numeric ${testCase.shortName} on ${invoiceNumber} (cell "${raw}").`
    );
  }
  const patched = applyToleranceDelta(correct, testCase.delta);
  patchInvoiceTotalOnAllLines(filePath, testCase.excelHeader, patched);
  return { filePath, invoiceNumber, correct, patched };
}

/** Upload the patched 3-line workbook, submit it, and wait until it is delivered. */
export async function runSubmitFormulaToleranceCase(
  page: Page,
  testCase: SubmitFormulaToleranceCase
): Promise<void> {
  const { filePath, invoiceNumber, correct, patched } =
    await generateThreeLineToleranceWorkbook(testCase);

  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Formula tolerance workbook was not created for ${invoiceNumber} (expected ${filePath}).`
    );
  }

  flowLog(
    "SubmitFormulaTolerance",
    `${invoiceNumber} ${testCase.shortName} ${correct} → ${patched} (${currencyLabel(testCase.mode)}) → upload.`
  );

  const table = new DashboardPage(page);
  const uploadPage = await openUploadPage(page);
  await uploadPage.uploadFile(filePath);
  const uploadStatus = await uploadPage.waitForAnyStatus();

  if (uploadStatus === "error") {
    const errorHint = await page
      .locator(".content span.error, .content span.failed")
      .first()
      .innerText()
      .catch(() => "");
    const suffix = errorHint.trim() ? ` Parser/UI: ${errorHint.trim()}` : "";
    throw new Error(
      `Upload failed for ${invoiceNumber} (${testCase.shortName} ${correct} → ${patched}).${suffix} Uploaded file attached in report.`
    );
  }

  flowLog(
    "SubmitFormulaTolerance",
    `Upload completed for ${invoiceNumber} — submitting 3-line invoice.`
  );
  await table.submitMultiItemInvoiceFromTable(invoiceNumber);
  await table.waitForInvoiceDeliveryStatus(invoiceNumber, {
    timeoutMs: SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS,
  });
  flowLog("SubmitFormulaTolerance", `Delivery confirmed for ${invoiceNumber}.`);
}
