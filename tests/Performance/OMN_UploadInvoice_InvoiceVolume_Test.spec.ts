/**
 * Upload one file of many single-item commercial invoices (1,000 through 50,000).
 *
 * Skipped during the normal suite. Each invoice is one line. The case stops when
 * the upload row is completed. It does not submit or wait for delivery.
 *
 * The upload wait is fixed when Playwright starts (`UPLOAD_STATUS_TIMEOUT_MS`
 * in OMN_UploadInvoicePage, default 20 minutes). Sizes that need longer skip.
 *
 * Workbooks are copy-pasted from testData/performance/single-item-10k.xlsx
 * (commercial invoice, OMR, standard VAT, quantity 1, price 1000).
 * 1,000–10,000 use the first rows of that file. Larger sizes repeat the block.
 * Each run stamps new invoice numbers and a recent issue date.
 *
 * PowerShell (all sizes, one worker). 50,000 invoices needs about 7 hours of upload wait:
 *   $env:UPLOAD_INVOICE_VOLUME = "1"
 *   $env:UPLOAD_STATUS_TIMEOUT_MS = "25200000"
 *   npx playwright test tests/Performance/OMN_UploadInvoice_InvoiceVolume_Test.spec.ts --project=chromium --workers=1
 *
 * One size (1,000 fits the default 20-minute upload wait):
 *   $env:UPLOAD_INVOICE_VOLUME = "1"
 *   npx playwright test tests/Performance/OMN_UploadInvoice_InvoiceVolume_Test.spec.ts --project=chromium --workers=1 --grep "1000 single-item"
 */
import { test } from "../../Src/baseTest";
import { runUploadInvoiceVolumeCase } from "../../Helpers/excel/submitInvoiceCaseHelper";

/** 1,000, 2,000, … 50,000 single-item invoices in one file. */
const INVOICE_COUNTS = Array.from({ length: 50 }, (_, index) => (index + 1) * 1000);

/** Same default as OMN_UploadInvoicePage when the env var is unset. */
const DEFAULT_UPLOAD_STATUS_TIMEOUT_MS = 20 * 60 * 1000;

function uploadTimeoutNeededMs(invoiceCount: number): number {
  // At least 20 minutes, or 0.5s per invoice (50,000 invoices → about 7 hours).
  return Math.max(DEFAULT_UPLOAD_STATUS_TIMEOUT_MS, invoiceCount * 500);
}

function configuredUploadTimeoutMs(): number {
  const raw = process.env.UPLOAD_STATUS_TIMEOUT_MS?.trim();
  if (!raw) return DEFAULT_UPLOAD_STATUS_TIMEOUT_MS;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 60_000 ? n : DEFAULT_UPLOAD_STATUS_TIMEOUT_MS;
}

/** Copy-paste of the stored 10k block, on top of the upload wait. */
function generateSlackMs(_invoiceCount: number): number {
  return 40 * 60 * 1000;
}

const volumeOptIn = process.env.UPLOAD_INVOICE_VOLUME?.trim() === "1";

test.describe("Upload invoice volume", () => {
  test.describe.configure({ mode: "serial", retries: 0 });
  test.skip(
    !volumeOptIn,
    "Set UPLOAD_INVOICE_VOLUME=1 in the shell before Playwright starts. These sizes are not part of the normal suite."
  );

  for (const invoiceCount of INVOICE_COUNTS) {
    const neededMs = uploadTimeoutNeededMs(invoiceCount);
    test(
      `Given ${invoiceCount} single-item commercial invoices in OMR at standard VAT — When they are uploaded in one file — Then the upload should be accepted.`,
      async ({ page }) => {
        const configuredMs = configuredUploadTimeoutMs();
        test.skip(
          configuredMs < neededMs,
          `Needs UPLOAD_STATUS_TIMEOUT_MS >= ${neededMs} in the shell before Playwright starts (50,000 invoices needs 25200000). Current is ${configuredMs}.`
        );
        test.setTimeout(configuredMs + generateSlackMs(invoiceCount));
        await runUploadInvoiceVolumeCase(page, {}, invoiceCount);
      }
    );
  }
});
