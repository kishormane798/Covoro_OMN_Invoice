/**
 * Sanity-only invoice file download (one delivered row, or bulk Delivered card).
 * Full format matrix lives in the UAE suite; this helper covers one case per format.
 */
import { expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { test } from "../../Src/baseTest";
import {
  DashboardPage,
  INVOICE_DOWNLOAD_FORMAT_LABEL,
  type InvoiceDownloadFormatUi,
  type InvoiceFileDownloadResponse,
} from "../../pageObjects/OMN_DashboardPage";
import { invoiceData } from "../../testData/FieldValidations/SubmitInvoice";
import { generateBulkSingleItemSubmitInvoices } from "../../utils/excel/invoiceExcel";
import { flowLog } from "../diagnosticLog";
import { openUploadPage } from "../excel/uploadHelper";
import { applyParallelWorkerIdentityToSubmitRow } from "../worker/parallelWorkerSubmitIdentity";

export const OMN_UI_INVOICE_FILE_DOWNLOAD_TEST_TIMEOUT_MS = 3 * 60 * 1000;
export const OMN_UI_INVOICE_BULK_DOWNLOAD_TEST_TIMEOUT_MS = 4 * 60 * 1000;

const BULK_DOWNLOAD_RESPONSE_TIMEOUT_MS = 120_000;

type SanityDownloadCard = {
  card: string;
  status: "ready to submit" | "delivered" | "error";
  subFilters: readonly string[];
};

const SUCCESS_CARD: SanityDownloadCard = {
  card: "Ready to Submit",
  status: "ready to submit",
  subFilters: ["Submission Error"],
};

const ERROR_CARD: SanityDownloadCard = {
  card: "Error in Records",
  status: "error",
  subFilters: ["Duplicate"],
};

const DELIVERED_CARD: SanityDownloadCard = {
  card: "Delivered to (C5 & C4)",
  status: "delivered",
  // Card click also applies these. Remove only the delivery-status chips.
  // Leave Invoice Status: Delivered and the date range in place.
  subFilters: ["Delivered to C3", "Delivered to C5"],
};

export type OmnInvoiceDownloadFormat = InvoiceDownloadFormatUi;

const SINGLE_DOWNLOAD_FORMATS = ["excel", "json", "pdf", "xml"] as const;

export const OMN_SANITY_SINGLE_DOWNLOAD_FORMATS: readonly OmnInvoiceDownloadFormat[] =
  SINGLE_DOWNLOAD_FORMATS;

export const OMN_SANITY_BULK_DOWNLOAD_FORMATS: readonly OmnInvoiceDownloadFormat[] =
  SINGLE_DOWNLOAD_FORMATS;

function extensionForFormat(format: OmnInvoiceDownloadFormat): string {
  switch (format) {
    case "excel":
      return ".xlsx";
    case "json":
      return ".json";
    case "pdf":
      return ".pdf";
    case "xml":
      return ".xml";
  }
}

function isZipBuffer(buffer: Buffer): boolean {
  return buffer.length >= 2 && buffer.subarray(0, 2).toString("utf8") === "PK";
}

function writeDownloadBuffer(
  buffer: Buffer,
  format: OmnInvoiceDownloadFormat,
  fileLabel: string,
  allowZipArchive: boolean
): string {
  const safeLabel = fileLabel.replace(/[^\w.-]+/g, "_").slice(0, 48);
  const extension = allowZipArchive && isZipBuffer(buffer) ? ".zip" : extensionForFormat(format);
  const filePath = path.join(
    process.cwd(),
    "test-results",
    `invoice-download-${safeLabel}-${format}-${Date.now()}${extension}`
  );
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

function assertDownloadApiResponse(
  download: InvoiceFileDownloadResponse,
  format: OmnInvoiceDownloadFormat,
  allowZipArchive: boolean
): void {
  expect(download.status, "download API status").toBeGreaterThanOrEqual(200);
  expect(download.status, "download API status").toBeLessThan(300);
  expect(download.downloadUrl, "download API URL").toMatch(/download|export|file\/v1|blob:/i);
  expect(download.buffer.length, "download response body").toBeGreaterThan(0);

  const contentType = download.contentType.toLowerCase();
  if (allowZipArchive && isZipBuffer(download.buffer)) {
    expect(
      contentType.includes("zip") ||
        contentType.includes("octet-stream") ||
        contentType.includes("spreadsheet") ||
        contentType === "",
      "bulk zip archive content-type or zip bytes"
    ).toBe(true);
    return;
  }

  if (format === "excel") {
    const isExcelContentType =
      contentType.includes("spreadsheet") ||
      contentType.includes("excel") ||
      contentType.includes("octet-stream");
    expect(isExcelContentType || isZipBuffer(download.buffer), "excel content-type or xlsx bytes").toBe(
      true
    );
  } else if (format === "json") {
    let isJsonBytes = false;
    try {
      JSON.parse(download.buffer.toString("utf8"));
      isJsonBytes = true;
    } catch {
      isJsonBytes = false;
    }
    expect(
      contentType.includes("json") || contentType.includes("octet-stream") || isJsonBytes,
      "json content-type or json bytes"
    ).toBe(true);
  } else if (format === "pdf") {
    const isPdfBytes = download.buffer.subarray(0, 4).toString("utf8") === "%PDF";
    expect(
      contentType.includes("pdf") || contentType.includes("octet-stream") || isPdfBytes,
      "pdf content-type or pdf bytes"
    ).toBe(true);
  } else if (format === "xml") {
    const isXmlBytes = download.buffer.toString("utf8").trimStart().startsWith("<");
    expect(
      contentType.includes("xml") ||
        contentType.includes("text/plain") ||
        contentType.includes("octet-stream") ||
        isXmlBytes,
      "xml content-type or xml bytes"
    ).toBe(true);
  }
}

function assertDownloadedFileOnDisk(
  filePath: string,
  format: OmnInvoiceDownloadFormat,
  allowZipArchive: boolean
): void {
  expect(fs.existsSync(filePath), `download file missing: ${filePath}`).toBe(true);
  const bytes = fs.readFileSync(filePath);
  expect(bytes.length, `download file empty: ${filePath}`).toBeGreaterThan(0);

  if (allowZipArchive && isZipBuffer(bytes)) {
    expect(filePath.toLowerCase(), "bulk zip archive path").toMatch(/\.zip$/i);
    return;
  }

  expect(filePath.toLowerCase()).toMatch(
    new RegExp(`${extensionForFormat(format).replace(".", "\\.")}$`, "i")
  );

  if (format === "json") {
    expect(() => JSON.parse(bytes.toString("utf8"))).not.toThrow();
  } else if (format === "xml") {
    expect(bytes.toString("utf8").trimStart().startsWith("<")).toBe(true);
  } else if (format === "pdf") {
    expect(bytes.subarray(0, 4).toString("utf8")).toBe("%PDF");
  } else if (format === "excel") {
    expect(bytes.subarray(0, 2).toString("utf8")).toBe("PK");
  }
}

async function rethrowWithToast(
  dashboard: DashboardPage,
  label: string,
  error: unknown
): Promise<never> {
  const toastMessage = await dashboard.peekVisibleToastMessage({ timeoutMs: 2_000 });
  const base = error instanceof Error ? error.message : String(error);
  throw new Error(
    toastMessage ? `${label}: ${base} | UI toast: ${toastMessage}` : `${label}: ${base}`
  );
}

async function prepareDownloadCard(page: Page, target: SanityDownloadCard): Promise<DashboardPage> {
  const dashboard = new DashboardPage(page);
  await dashboard.openEinvoiceInvoiceList();
  await dashboard.clickStatisticsCard(target.card);
  for (const filterLabel of target.subFilters) {
    await dashboard.dismissSubFilterIfPresent(filterLabel);
  }
  return dashboard;
}

async function downloadOneRow(
  page: Page,
  target: SanityDownloadCard,
  format: OmnInvoiceDownloadFormat
): Promise<{ invoiceNumber: string; filePath: string }> {
  const dashboard = await prepareDownloadCard(page, target);
  const row = await dashboard.firstInvoiceRowForFileDownload(target.status);
  const formatLabel = INVOICE_DOWNLOAD_FORMAT_LABEL[format];
  flowLog("omnSanityDownload", `single ${target.card} ${format} | invoice=${row.invoiceNumber}`);

  let download: InvoiceFileDownloadResponse;
  try {
    const submenu = await dashboard.openInvoiceDownloadSubmenuOnRow(row.row);
    download = await dashboard.clickDownloadFormatInSubmenu(submenu, formatLabel);
  } catch (error) {
    await rethrowWithToast(dashboard, `single ${target.card} ${format}`, error);
    throw error;
  }

  assertDownloadApiResponse(download, format, false);
  const filePath = writeDownloadBuffer(download.buffer, format, row.invoiceNumber, false);
  assertDownloadedFileOnDisk(filePath, format, false);
  expect(fs.statSync(filePath).size).toBe(download.buffer.length);
  return { invoiceNumber: row.invoiceNumber, filePath };
}

/** Error in Records → Options → Download Excel. */
export function runOmnSanityErrorRecordDownload(page: Page) {
  return downloadOneRow(page, ERROR_CARD, "excel");
}

/** Ready to Submit (success) → Options → Download Excel. */
export function runOmnSanitySuccessRecordDownload(page: Page) {
  return downloadOneRow(page, SUCCESS_CARD, "excel");
}

/** Delivered → Options → Download one format (Excel, JSON, PDF, XML). */
export function runOmnSanityInvoiceFileDownloadCase(page: Page, format: OmnInvoiceDownloadFormat) {
  return downloadOneRow(page, DELIVERED_CARD, format);
}

const READY_TO_SUBMIT_SEED_COUNT = 5;
const READY_TO_SUBMIT_SEED_TIMEOUT_MS = 8 * 60 * 1000;
const READY_TO_SUBMIT_SEED_TEST_TIMEOUT_MS = 14 * 60 * 1000;

/** Calendar today at 12:00 UTC so the Excel issue date matches the dashboard From/To date chips. */
function issueDateMatchingDashboardToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0));
}

function isoDateUtc(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function openStatisticsBulkList(
  dashboard: DashboardPage,
  target: SanityDownloadCard
): Promise<void> {
  await dashboard.openEinvoiceInvoiceList();
  await dashboard.clickStatisticsCard(target.card);
  await dashboard.clearInvoiceTableSearchIfPresent();
  for (const filterLabel of target.subFilters) {
    await dashboard.dismissSubFilterIfPresent(filterLabel);
  }
}

async function revealSeededRowsOrThrow(
  dashboard: DashboardPage,
  emptyMessage: string
): Promise<number> {
  let visible = await dashboard.invoiceDataRowCount();
  if (visible === 0) {
    flowLog(
      "omnSanityDownload",
      "List still empty after upload — removing From Date and To Date filters."
    );
    await dashboard.dismissFilterChipByTitleIfPresent("From Date");
    await dashboard.dismissFilterChipByTitleIfPresent("To Date");
    const deadline = Date.now() + 60_000;
    while (visible === 0 && Date.now() < deadline) {
      await dashboard.clickInvoiceListRefresh();
      visible = await dashboard.invoiceDataRowCount();
    }
  }

  if (visible === 0) {
    throw new Error(emptyMessage);
  }
  return visible;
}

function extendTimeoutForInvoiceSeed(): void {
  if (test.info().timeout < READY_TO_SUBMIT_SEED_TEST_TIMEOUT_MS) {
    test.setTimeout(READY_TO_SUBMIT_SEED_TEST_TIMEOUT_MS);
  }
}

function seedSubmissionRow(): Record<string, string> {
  const issueDate = issueDateMatchingDashboardToday();
  const due = new Date(issueDate.getTime());
  due.setUTCDate(due.getUTCDate() + 7);
  const base = invoiceData[0];
  if (!base) {
    throw new Error("Bulk download seed: invoiceData[0] is missing.");
  }
  return applyParallelWorkerIdentityToSubmitRow({
    ...base,
    "Payment due date": isoDateUtc(due),
  });
}

/** Upload one invoice dated today, wait until Ready to Submit, then Options → Submit. */
async function uploadInvoiceAndClickSubmit(page: Page, dashboard: DashboardPage): Promise<string> {
  const issueDate = issueDateMatchingDashboardToday();
  const { filePath, invoiceNumbers, batchPrefix } = await generateBulkSingleItemSubmitInvoices(
    seedSubmissionRow(),
    1,
    undefined,
    issueDate
  );
  const invoiceNumber = invoiceNumbers[0];
  if (!invoiceNumber) {
    throw new Error("Seed workbook did not return an invoice number.");
  }
  if (!fs.existsSync(filePath)) {
    throw new Error(`Seed workbook was not created (expected ${filePath}).`);
  }

  flowLog("omnSanityDownload", `Uploading ${invoiceNumber} (${batchPrefix}), then Submit.`);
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
    throw new Error(`Seed upload failed for ${invoiceNumber}.${suffix}`);
  }

  await dashboard.refreshDashboardForInvoiceTable(invoiceNumber);
  await dashboard.waitForInvoiceReadyToSubmitStatus(invoiceNumber, {
    timeoutMs: READY_TO_SUBMIT_SEED_TIMEOUT_MS,
  });
  await dashboard.submitInvoiceFromTable(invoiceNumber);
  flowLog("omnSanityDownload", `Clicked Submit for ${invoiceNumber}.`);
  return invoiceNumber;
}

/**
 * Ready to Submit bulk actions need at least one row.
 * When the filtered list is empty ("No matching records found"), upload 5 invoices dated today,
 * wait until they are Ready to Submit, then return to that list. Do not submit them.
 */
async function ensureReadyToSubmitInvoicesWhenListEmpty(
  page: Page,
  dashboard: DashboardPage,
  target: SanityDownloadCard
): Promise<void> {
  if ((await dashboard.invoiceDataRowCount()) > 0) {
    return;
  }

  flowLog(
    "omnSanityDownload",
    `No Ready to Submit invoices on the list — uploading ${READY_TO_SUBMIT_SEED_COUNT}.`
  );
  extendTimeoutForInvoiceSeed();

  const issueDate = issueDateMatchingDashboardToday();
  const { filePath, invoiceNumbers, batchPrefix } = await generateBulkSingleItemSubmitInvoices(
    seedSubmissionRow(),
    READY_TO_SUBMIT_SEED_COUNT,
    undefined,
    issueDate
  );
  if (!fs.existsSync(filePath)) {
    throw new Error(`Ready to Submit seed workbook was not created (expected ${filePath}).`);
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
      `Ready to Submit seed upload failed for ${batchPrefix} (${invoiceNumbers.join(", ")}).${suffix}`
    );
  }

  flowLog(
    "omnSanityDownload",
    `Upload completed for ${batchPrefix} — waiting Ready to Submit for ${invoiceNumbers.join(", ")}.`
  );

  const started = Date.now();
  for (const invoiceNumber of invoiceNumbers) {
    const remaining = READY_TO_SUBMIT_SEED_TIMEOUT_MS - (Date.now() - started);
    if (remaining < 20_000) {
      throw new Error(
        `Ready to Submit seed timed out before ${invoiceNumber} (${invoiceNumbers.join(", ")}).`
      );
    }
    await dashboard.refreshDashboardForInvoiceTable(invoiceNumber);
    await dashboard.waitForInvoiceReadyToSubmitStatus(invoiceNumber, { timeoutMs: remaining });
  }

  await openStatisticsBulkList(dashboard, target);
  const visible = await revealSeededRowsOrThrow(
    dashboard,
    `Uploaded ${invoiceNumbers.join(", ")} but the Ready to Submit list still has no rows.`
  );
  flowLog(
    "omnSanityDownload",
    `Ready to Submit list has ${visible} row(s) after seed ${batchPrefix}.`
  );
}

/**
 * Delivered bulk actions need a submitted invoice.
 * When that list is empty: remove every filter, upload one valid invoice, click Submit,
 * open the Delivered card again, then remove Delivered to C3 and Delivered to C5.
 */
async function ensureDeliveredInvoicesWhenListEmpty(
  page: Page,
  dashboard: DashboardPage,
  target: SanityDownloadCard
): Promise<void> {
  if ((await dashboard.invoiceDataRowCount()) > 0) {
    return;
  }

  flowLog("omnSanityDownload", "No Delivered invoices — removing all filters.");
  extendTimeoutForInvoiceSeed();
  await dashboard.dismissAllFilterChips();

  flowLog("omnSanityDownload", "Uploading a valid invoice and clicking Submit.");
  const invoiceNumber = await uploadInvoiceAndClickSubmit(page, dashboard);
  await dashboard.waitForInvoiceDeliveryStatus(invoiceNumber, {
    timeoutMs: READY_TO_SUBMIT_SEED_TIMEOUT_MS,
  });

  flowLog(
    "omnSanityDownload",
    "Opening the Delivered card again and removing Delivered to C3 and Delivered to C5."
  );
  await openStatisticsBulkList(dashboard, target);
  const visible = await dashboard.invoiceDataRowCount();
  if (visible === 0) {
    throw new Error(
      `Submitted ${invoiceNumber} but the Delivered list still has no rows after removing Delivered to C3 and Delivered to C5.`
    );
  }
  flowLog(
    "omnSanityDownload",
    `Delivered list has ${visible} row(s) after submit of ${invoiceNumber}.`
  );
}

/**
 * Error bulk actions need an invoice whose submit ended in Error.
 * When the list is empty, upload one invoice, click Submit, and wait until status is Error.
 * Delivered, Delivered to C3, and Delivered to C5 fail the seed.
 */
async function ensureErrorInvoicesWhenListEmpty(
  page: Page,
  dashboard: DashboardPage,
  target: SanityDownloadCard
): Promise<void> {
  if ((await dashboard.invoiceDataRowCount()) > 0) {
    return;
  }

  flowLog("omnSanityDownload", "No Error invoices on the list — uploading 1 and clicking Submit.");
  extendTimeoutForInvoiceSeed();
  const invoiceNumber = await uploadInvoiceAndClickSubmit(page, dashboard);
  const status = await dashboard.waitForInvoiceDashboardStatus(invoiceNumber, ["error"], {
    timeoutMs: READY_TO_SUBMIT_SEED_TIMEOUT_MS,
    failStatuses: [
      "delivered",
      "delivered to c3",
      "delivered to c5",
      "delivered to (c5 & c4)",
    ],
  });
  flowLog("omnSanityDownload", `${invoiceNumber} reached dashboard status "${status}".`);

  await openStatisticsBulkList(dashboard, target);
  const visible = await revealSeededRowsOrThrow(
    dashboard,
    `Submitted ${invoiceNumber} but the Error in Records list still has no rows.`
  );
  flowLog("omnSanityDownload", `Error list has ${visible} row(s) after submit of ${invoiceNumber}.`);
}

async function prepareBulkDownloadList(
  page: Page,
  target: SanityDownloadCard
): Promise<DashboardPage> {
  const dashboard = await prepareDownloadCard(page, target);

  if (target.status === "ready to submit") {
    await ensureReadyToSubmitInvoicesWhenListEmpty(page, dashboard, target);
  } else if (target.status === "delivered") {
    await ensureDeliveredInvoicesWhenListEmpty(page, dashboard, target);
  } else if (target.status === "error") {
    await ensureErrorInvoicesWhenListEmpty(page, dashboard, target);
  }

  await dashboard.selectAllInvoiceRowsCheckbox();
  return dashboard;
}

async function downloadBulkRecords(
  page: Page,
  target: SanityDownloadCard,
  recordType: "Valid Records" | "Error Records"
): Promise<{ filePath: string }> {
  const dashboard = await prepareBulkDownloadList(page, target);
  flowLog("omnSanityDownload", `bulk records ${target.card} | ${recordType}`);

  let download: InvoiceFileDownloadResponse;
  try {
    await dashboard.openBulkActionDropdown();
    const submenu = await dashboard.openBulkDownloadRecordsSubmenu();
    download = await dashboard.clickBulkDownloadRecordsOption(submenu, recordType);
  } catch (error) {
    await rethrowWithToast(dashboard, `bulk ${recordType}`, error);
    throw error;
  }

  assertDownloadApiResponse(download, "excel", false);
  const filePath = writeDownloadBuffer(download.buffer, "excel", `bulk-${recordType}`, false);
  assertDownloadedFileOnDisk(filePath, "excel", false);
  expect(fs.statSync(filePath).size).toBe(download.buffer.length);
  return { filePath };
}

/** Error in Records → select all → Download Records → Error Records. */
export function runOmnSanityBulkErrorRecordsDownload(page: Page) {
  return downloadBulkRecords(page, ERROR_CARD, "Error Records");
}

/** Ready to Submit → select all → Download Records → Valid Records. */
export function runOmnSanityBulkSuccessRecordsDownload(page: Page) {
  return downloadBulkRecords(page, SUCCESS_CARD, "Valid Records");
}

/** Delivered card → select all → Bulk Action → Download → one format. */
export async function runOmnSanityBulkDownloadFormatCase(
  page: Page,
  format: OmnInvoiceDownloadFormat
): Promise<{ filePath: string }> {
  const dashboard = await prepareBulkDownloadList(page, DELIVERED_CARD);

  const formatLabel = INVOICE_DOWNLOAD_FORMAT_LABEL[format];
  flowLog("omnSanityDownload", `bulk delivered ${format}`);

  let download: InvoiceFileDownloadResponse;
  try {
    await dashboard.openBulkActionDropdown();
    const submenu = await dashboard.openBulkDownloadSubmenu();
    download = await dashboard.clickDownloadFormatInSubmenu(submenu, formatLabel, {
      timeoutMs: BULK_DOWNLOAD_RESPONSE_TIMEOUT_MS,
      waitForBulkExport: true,
    });
  } catch (error) {
    await rethrowWithToast(dashboard, `bulk delivered ${format}`, error);
    throw error;
  }

  const allowZip = format !== "excel";
  assertDownloadApiResponse(download, format, allowZip);
  const filePath = writeDownloadBuffer(download.buffer, format, "bulk-Delivered", allowZip);
  assertDownloadedFileOnDisk(filePath, format, allowZip);
  expect(fs.statSync(filePath).size).toBe(download.buffer.length);
  return { filePath };
}
