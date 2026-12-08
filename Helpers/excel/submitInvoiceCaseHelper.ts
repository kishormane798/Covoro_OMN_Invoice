/**
 * **Submit invoice (Covoro) end-to-end** — `invoiceData` rows → `generateInvoiceFromSubmitData` → upload → submit.
 * Not the Playwright “formula validation” suite (`generateInvoiceExcel`). Conditional validation specs also call
 * `generateInvoiceFromSubmitData` but only after their own row builders in `conditionalValidationHelper`.
 */
import { Page } from "@playwright/test";
import fs from "fs";
import path from "path";
import { openUploadPage } from "./uploadHelper";
import {
  buildUniqueSubmitInvoiceNumber,
  generateBulkSingleItemSubmitInvoices,
  generateInvoiceFromSubmitData,
  generateInvoiceFromSubmitRows,
  getGeneratedInvoiceExcelDir,
  STORED_SINGLE_ITEM_10K_WORKBOOK,
  tileStoredSingleItemBlock,
} from "../../utils/excel/invoiceExcel";
import { DashboardPage } from "../../pageObjects/OMN_DashboardPage";
import { flowLog } from "../diagnosticLog";
import { buildMultiTxnSelectionScenarioRow } from "./conditionalValidationHelper";
import * as FV from "../../testData/FieldValidations/ConditionalValidation";

/** Default 2m: parallel workers queue backend processing; override with SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS (ms). */
const SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS = (() => {
  const raw = process.env.SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS?.trim();
  if (raw) {
    const n = Number.parseInt(raw, 10);
    if (Number.isFinite(n) && n >= 60_000) return n;
  }
  return 2 * 60 * 1000;
})();

/** Bulk (5 invoices): allow longer wall clock; override with same env or BULK_SUBMIT_DELIVERY_TIMEOUT_MS. */
const BULK_SUBMIT_DELIVERY_TIMEOUT_MS = (() => {
  const raw = process.env.BULK_SUBMIT_DELIVERY_TIMEOUT_MS?.trim();
  if (raw) {
    const n = Number.parseInt(raw, 10);
    if (Number.isFinite(n) && n >= 60_000) return n;
  }
  return Math.max(SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS, 8 * 60 * 1000);
})();

export const BULK_SUBMIT_INVOICE_TEST_TIMEOUT_MS = BULK_SUBMIT_DELIVERY_TIMEOUT_MS + 4 * 60 * 1000;

/** Stable money/qty defaults — never tax category columns (submit uses Tax Category + Tax Rate). */
const FORMULA_INPUT_OVERRIDES: Record<string, string> = {
  "Item price base quantity": "1",
  "Item gross price": "9980",
  "Item price discount": "1",
  "Invoiced quantity": "10",
  "Invoice line charge amount": "",
  "Invoice line allowance amount": "",
  "Charges on document level": "",
  "Allowances on document level": "",
  "Paid amount": "",
  "Rounding amount": "",
};

/**
 * Apply tax-category rules before submit upload.
 * Effective VAT uses sheet `Tax Rate` for Standard rate; other categories total at 0% but literal
 * rate columns stay as test data. Outside-scope clears `Tax Rate` for “not subject” semantics.
 */
function applySubmitTaxCategoryAndRateRules(data: Record<string, string>): Record<string, string> {
  const taxCategory = String(data["Tax Category"] ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!taxCategory) {
    return { ...data };
  }

  const next: Record<string, string> = { ...data };

  if (
    taxCategory === "services outside scope of tax / not subject to tax" ||
    taxCategory === "services outside scope of tax"
  ) {
    next["Tax Rate"] = "";
  }

  return next;
}

/**
 * IBT-160 / IBT-161 on Profit Margin Invoice, Profit Margin Self-Invoice,
 * and any BTOM-001 combination that includes either label.
 */
function applyProfitMarginItemAttributes(
  data: Record<string, string>
): Record<string, string> {
  const labels = FV.splitOmanTxnMasterLabels(
    String(data[FV.INVOICE_TRANSACTION_TYPE_CODE_FIELD] ?? "")
  );
  const profitMargin =
    labels.includes(FV.TXN_PROFIT_MARGIN_INVOICE) ||
    labels.includes(FV.TXN_PROFIT_MARGIN_SELF_INVOICE);
  if (!profitMargin) {
    return data;
  }
  const next = { ...data };
  if (!String(next[FV.ITEM_ATTRIBUTE_NAME_FIELD] ?? "").trim()) {
    next[FV.ITEM_ATTRIBUTE_NAME_FIELD] = "Color";
  }
  if (!String(next[FV.ITEM_ATTRIBUTE_VALUE_FIELD] ?? "").trim()) {
    next[FV.ITEM_ATTRIBUTE_VALUE_FIELD] = "Silver";
  }
  return next;
}

function prepareSubmitRow(data: Record<string, string>): Record<string, string> {
  return mergeSubmitInvoiceOverrides(
    applyProfitMarginItemAttributes(applySubmitTaxCategoryAndRateRules(data))
  );
}

/** Merge stable money/qty overrides without overwriting tax category columns from test data. */
function mergeSubmitInvoiceOverrides(data: Record<string, string>): Record<string, string> {
  return { ...data, ...FORMULA_INPUT_OVERRIDES };
}

/** Upload-only sanity: generate workbook from submit row, upload, assert upload row is completed. */
export async function runSubmitInvoiceUploadSanityCase(
  page: Page,
  data: Record<string, string>
): Promise<{ invoiceNumber: string; filePath: string }> {
  const submissionData = prepareSubmitRow(data);

  const { filePath, invoiceNumber } = await generateInvoiceFromSubmitData(
    submissionData
  );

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
      `Upload failed for ${invoiceNumber}.${suffix} Uploaded file attached in report.`
    );
  }

  return { invoiceNumber, filePath };
}

export async function runSubmitInvoiceCase(
  page: Page,
  data: Record<string, string>
) {
  const submissionData = prepareSubmitRow(data);

  const { filePath, invoiceNumber } = await generateInvoiceFromSubmitData(
    submissionData
  );
  flowLog("SubmitInvoice", `Generated workbook for ${invoiceNumber} → upload.`);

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
      `Upload failed for ${invoiceNumber}.${suffix} Uploaded file attached in report.`
    );
  }

  flowLog("SubmitInvoice", `Upload completed for ${invoiceNumber} — submitting from dashboard.`);
  await table.refreshDashboardForInvoiceTable(invoiceNumber);
  await table.submitInvoiceFromTable(invoiceNumber);
  await table.waitForInvoiceDeliveryStatus(invoiceNumber, {
    timeoutMs: SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS,
  });
  flowLog("SubmitInvoice", `Delivery confirmed for ${invoiceNumber}.`);
}

/** Valid BTOM-001 combinations: build the Excel row, then upload and wait for delivery. */
export async function runSubmitMultiTxnSelectionCase(
  page: Page,
  scenario: {
    invoiceTransactionTypeCode: string;
    invoiceTypeCode: string;
  }
): Promise<void> {
  const built = buildMultiTxnSelectionScenarioRow(scenario);
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(built)) {
    if (value != null) data[key] = value;
  }
  await runSubmitInvoiceCase(page, data);
}

/**
 * Same upload as {@link runSubmitInvoiceCase}, then Options → Submit as PDF.
 * Toast must match Submit ("Success : Invoice submission has been initiated."), then delivery status.
 */
export async function runSubmitInvoiceAsPdfCase(
  page: Page,
  data: Record<string, string>
) {
  const submissionData = prepareSubmitRow(data);

  const { filePath, invoiceNumber } = await generateInvoiceFromSubmitData(
    submissionData
  );
  flowLog("SubmitInvoice", `Generated workbook for ${invoiceNumber} → upload (Submit as PDF).`);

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
      `Upload failed for ${invoiceNumber}.${suffix} Uploaded file attached in report.`
    );
  }

  flowLog(
    "SubmitInvoice",
    `Upload completed for ${invoiceNumber} — Submit as PDF from dashboard.`
  );
  await table.refreshDashboardForInvoiceTable(invoiceNumber);
  await table.submitInvoiceAsPdfFromTable(invoiceNumber);
  await table.waitForInvoiceDeliveryStatus(invoiceNumber, {
    timeoutMs: SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS,
  });
  flowLog("SubmitInvoice", `Delivery confirmed for ${invoiceNumber} (Submit as PDF).`);
}

export async function runSubmitInvoiceMultiItemCase(
  page: Page,
  rows: Array<Record<string, string>>,
  options?: { inputOverrides?: Record<string, string> }
) {
  if (!rows.length) {
    throw new Error("runSubmitInvoiceMultiItemCase: rows cannot be empty");
  }

  const submissionRows = rows.map((r) => ({
    ...prepareSubmitRow(r),
    ...options?.inputOverrides,
  }));

  const { filePath, invoiceNumber } = await generateInvoiceFromSubmitRows(
    submissionRows
  );
  flowLog("SubmitInvoice", `Generated multi-item workbook for ${invoiceNumber} (${submissionRows.length} lines) → upload.`);

  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Multi-item Excel was not created (expected ${filePath}). Check Python (py/python), template path, and invoice_excel_writer.py.`
    );
  }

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
      `Upload failed for ${invoiceNumber}.${suffix} Uploaded file attached in report.`
    );
  }

  flowLog("SubmitInvoice", `Upload completed for ${invoiceNumber} — submitting multi-item from dashboard.`);
  await table.submitMultiItemInvoiceFromTable(invoiceNumber);
  await table.waitForInvoiceDeliveryStatus(invoiceNumber, {
    timeoutMs: SUBMIT_INVOICE_DELIVERY_TIMEOUT_MS,
  });
  flowLog("SubmitInvoice", `Multi-item delivery confirmed for ${invoiceNumber}.`);
}

/**
 * Upload one Excel with N distinct single-item invoices → Ready to Submit → select all →
 * Bulk Action → Submit | Submit as PDF → poll each invoice for Delivered / Delivered to C3 / Delivered to C5.
 */
export async function runBulkSubmitInvoiceCase(
  page: Page,
  data: Record<string, string>,
  options?: { invoiceCount?: number; bulkAction?: "Submit" | "Submit as PDF" }
) {
  const invoiceCount = options?.invoiceCount ?? 5;
  const bulkAction = options?.bulkAction ?? "Submit";
  const submissionData = prepareSubmitRow(data);

  const { filePath, invoiceNumbers, batchPrefix } = await generateBulkSingleItemSubmitInvoices(
    submissionData,
    invoiceCount
  );
  flowLog(
    "SubmitInvoice",
    `Generated bulk workbook (${invoiceCount} invoices, prefix ${batchPrefix}) → upload.`
  );

  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Bulk submit Excel was not created (expected ${filePath}). Check Python (py/python), template path, and invoice_excel_writer.py.`
    );
  }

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
      `Bulk upload failed for prefix ${batchPrefix} (${invoiceNumbers.join(", ")}).${suffix} Uploaded file attached in report.`
    );
  }

  flowLog(
    "SubmitInvoice",
    `Upload completed for bulk ${batchPrefix} — waiting Ready to Submit for ${invoiceNumbers.length} invoices.`
  );

  for (const invoiceNumber of invoiceNumbers) {
    await table.refreshDashboardForInvoiceTable(invoiceNumber);
    await table.waitForInvoiceReadyToSubmitStatus(invoiceNumber, {
      timeoutMs: BULK_SUBMIT_DELIVERY_TIMEOUT_MS,
    });
  }

  await table.openEinvoiceInvoiceList();
  await table.clickStatisticsCard("Ready to Submit");
  await table.searchInvoiceTable(batchPrefix);
  for (const invoiceNumber of invoiceNumbers) {
    await table.waitForInvoiceRowVisible(invoiceNumber, 60_000);
  }

  await table.selectAllInvoiceRowsCheckbox();
  flowLog(
    "SubmitInvoice",
    `Bulk select-all for ${batchPrefix} — Bulk Action → ${bulkAction}.`
  );
  if (bulkAction === "Submit as PDF") {
    await table.clickBulkActionSubmitAsPdf();
  } else {
    await table.clickBulkActionSubmit();
  }

  for (const invoiceNumber of invoiceNumbers) {
    await table.refreshDashboardForInvoiceTable(invoiceNumber);
    await table.waitForInvoiceDeliveryStatus(invoiceNumber, {
      timeoutMs: BULK_SUBMIT_DELIVERY_TIMEOUT_MS,
    });
    flowLog("SubmitInvoice", `Bulk delivery confirmed for ${invoiceNumber} (${bulkAction}).`);
  }
}

/** Copy-paste time for the stored 10k block. 50,000 rows stays under about 35 minutes. */
function singleItemVolumeTileTimeoutMs(invoiceCount: number): number {
  return Math.max(10 * 60 * 1000, invoiceCount * 40);
}

function recentVolumeIssueDateYmd(): string {
  const today = new Date();
  today.setDate(today.getDate() - (Math.floor(Math.random() * 10) + 1));
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function localIssueTime(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

/**
 * Copy-paste the stored 10,000-invoice block to `invoiceCount` distinct invoice numbers,
 * then upload. Stops when the upload row is completed. Does not submit or wait for delivery.
 */
export async function runUploadInvoiceVolumeCase(
  page: Page,
  _data: Record<string, string>,
  invoiceCount: number,
  _options?: { inputOverrides?: Record<string, string> }
): Promise<{ filePath: string; batchPrefix: string; invoiceCount: number }> {
  if (!Number.isInteger(invoiceCount) || invoiceCount < 1) {
    throw new Error(
      `runUploadInvoiceVolumeCase: invoiceCount must be an integer >= 1, got ${invoiceCount}`
    );
  }
  if (!fs.existsSync(STORED_SINGLE_ITEM_10K_WORKBOOK)) {
    throw new Error(
      `Stored 10,000-invoice block is missing (${STORED_SINGLE_ITEM_10K_WORKBOOK}). Volume upload copies that file instead of building each row.`
    );
  }

  const batchPrefix = buildUniqueSubmitInvoiceNumber();
  const outDir = getGeneratedInvoiceExcelDir();
  const filePath = path.join(outDir, `${batchPrefix}-volume-${invoiceCount}.xlsx`);
  const expanded = tileStoredSingleItemBlock({
    storedPath: STORED_SINGLE_ITEM_10K_WORKBOOK,
    outPath: filePath,
    invoiceCount,
    batchPrefix,
    issueDateYmd: recentVolumeIssueDateYmd(),
    issueTime: localIssueTime(),
    timeoutMs: singleItemVolumeTileTimeoutMs(invoiceCount),
  });
  flowLog(
    "SubmitInvoice",
    `Copied stored 10k block to ${expanded.invoiceCount} invoices (${expanded.firstInvoiceNumber} … ${expanded.lastInvoiceNumber}) → upload.`
  );

  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Volume Excel was not created (expected ${filePath}). Check Python (py/python), template path, and invoice_excel_writer.py.`
    );
  }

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
      `Upload failed for ${expanded.invoiceCount} invoices (prefix ${expanded.batchPrefix}).${suffix} Uploaded file attached in report.`
    );
  }

  flowLog(
    "SubmitInvoice",
    `Upload completed for ${expanded.invoiceCount} invoices (prefix ${expanded.batchPrefix}).`
  );
  return {
    filePath,
    batchPrefix: expanded.batchPrefix,
    invoiceCount: expanded.invoiceCount,
  };
}
