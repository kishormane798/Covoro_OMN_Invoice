/**
 * Playwright worker index 0–4 maps to Oman VATIN slots (mod 5). Dashboard card selection must match Python row patch
 * in `invoice_excel_writer.py` (`_apply_parallel_worker_identity_to_row`).
 *
 * Seller slots come from `OMN_EINVOICE_SELLER_TIN_SLOTS`. TRN/TIN stays the OM-prefixed VATIN.
 * Peppol electronic address is lowercase (`om…`), except OM1108202600–OM1108202604, which stay `OM…`.
 */

import {
  getCounterpartyElectronicAddress,
  getCounterpartyVatIdentifier,
  isSelfBilledInvoiceType,
  requireSellerTinSlots,
} from "../../utils/envPartyIdentity";
import {
  isSimplifiedTemplateEnv,
  SIMPLIFIED_BUYER_NAME,
  SIMPLIFIED_ELECTRONIC_SCHEME,
  SIMPLIFIED_SELLER_NAMES,
} from "../excel/simplifiedTemplateContext";

/** Five dashboard TIN slots; indexes wrap when `PW_WORKERS` > 5. */
export const PARALLEL_WORKER_TIN_SLOT_COUNT = 5;

function sellerTinSlots(): string[] {
  return requireSellerTinSlots();
}

/**
 * Map Playwright `parallelIndex` (or any integer) to 0 … PARALLEL_WORKER_TIN_SLOT_COUNT - 1.
 */
export function parallelWorkerTinSlot(parallelIndex: number | undefined): number {
  if (parallelIndex == null || Number.isNaN(Number(parallelIndex))) {
    return 0;
  }
  const idx = Math.max(0, Math.floor(Number(parallelIndex)));
  return idx % PARALLEL_WORKER_TIN_SLOT_COUNT;
}

/**
 * Active TIN slot for this test (0–4). Set from `baseTest` via `UAE_EINVOICE_WORKER_INDEX`
 * (already slotted); re-normalized here if the env is set manually.
 *
 * If `UAE_EINVOICE_WORKER_INDEX` is unset (e.g. code before `beforeEach`), falls back to
 * Playwright's `TEST_PARALLEL_INDEX` (0 … workers−1), which matches the worker process.
 */
export function getParallelWorkerIndex(): number {
  const raw = process.env.UAE_EINVOICE_WORKER_INDEX;
  if (raw !== undefined && raw !== "") {
    const n = Number(raw);
    if (Number.isFinite(n)) {
      return parallelWorkerTinSlot(Math.max(0, Math.floor(n)));
    }
  }
  const tp = process.env.TEST_PARALLEL_INDEX;
  if (tp !== undefined && tp !== "") {
    const n = Number(tp);
    if (Number.isFinite(n)) {
      return parallelWorkerTinSlot(n);
    }
  }
  return 0;
}

export function isParallelWorkerIdentityEnabled(): boolean {
  return process.env.UAE_EINVOICE_DISABLE_WORKER_IDENTITY !== "1";
}

/**
 * Worker dashboard / VATIN for a Playwright worker index or slot (0–4).
 * Uses `OMN_EINVOICE_SELLER_TIN_SLOTS` from `.env`.
 * `getParallelWorkerIndex()` already returns a slot; passing it here is correct.
 */
export function electronicTinForParallelIndex(parallelIndex: number): string {
  const slot = parallelWorkerTinSlot(parallelIndex);
  const slots = sellerTinSlots();
  return slots[slot % slots.length];
}

/** These seller slots keep a capital `OM` Peppol ID. Other Oman VATINs stay lowercase. */
const OMAN_PEPPOL_KEEP_UPPERCASE_TINS = new Set([
  "OM1108202600",
  "OM1108202601",
  "OM1108202602",
  "OM1108202603",
  "OM1108202604",
]);

/** Peppol electronic address for an Oman worker VATIN (`OM…` → `om…`, except the slots above). */
export function omanElectronicAddressFromWorkerTin(vat: string): string {
  const s = vat.trim();
  if (!/^OM\d{10}$/i.test(s)) {
    return s;
  }
  const upper = `OM${s.slice(2)}`;
  return OMAN_PEPPOL_KEEP_UPPERCASE_TINS.has(upper) ? upper : s.toLowerCase();
}

/**
 * Business card TIN before upload: aligned with `electronicTinForParallelIndex` / Python row patch.
 *
 * - Slot 0: `null` — skip card click (default first card).
 * - Slots 1–4: click the matching `.business-detail` Oman VATIN from slots.
 */
export function dashboardCardTinForParallelUpload(slotOrParallelIndex: number): string | null {
  const s = parallelWorkerTinSlot(slotOrParallelIndex);
  if (s === 0) return null;
  return electronicTinForParallelIndex(slotOrParallelIndex);
}

/** `DashboardPage.openDashboard` opts — worker TIN card selection shared by Excel upload and UI flows. */
export function parallelWorkerDashboardOpenOpts(options?: {
  businessTin?: string;
}): { businessTin: string | null } {
  const tinFromOptions =
    options?.businessTin != null && String(options.businessTin).trim() !== ""
      ? String(options.businessTin).trim()
      : null;
  const tinResolved =
    tinFromOptions ??
    (isParallelWorkerIdentityEnabled()
      ? dashboardCardTinForParallelUpload(getParallelWorkerIndex())
      : null);
  return tinResolved != null ? { businessTin: tinResolved } : { businessTin: null };
}

/**
 * Worker TRN/TIN for Excel/UI rows. Oman VATIN stays the `.env` slot (dashboard card);
 * Peppol electronic address is lowercase (`om…`), except OM1108202600–OM1108202604.
 */
export function workerVatIdentifierForParallelIndex(parallelIndex?: number): string {
  return electronicTinForParallelIndex(parallelIndex ?? getParallelWorkerIndex());
}

function normalizeSubmitInvoiceType(value: unknown): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/-/g, " ");
}

/**
 * Mirror `invoice_excel_writer._apply_parallel_worker_identity_to_row` for UI submit rows.
 * Patches seller/buyer electronic address per worker slot; Full Tax also patches VAT/TIN.
 * Simplified template has no TRN — identity is electronic address + scheme only.
 * Party swap is Invoice Type Code only (Self-billed invoice / Self billed credit note).
 */
export function applyParallelWorkerIdentityToSubmitRow(
  data: Record<string, string>
): Record<string, string> {
  if (!isParallelWorkerIdentityEnabled()) {
    return { ...data };
  }

  const workerIndex = getParallelWorkerIndex();
  const workerVat = workerVatIdentifierForParallelIndex(workerIndex);
  const workerEl = omanElectronicAddressFromWorkerTin(workerVat);
  const simplified = isSimplifiedTemplateEnv();

  const txnType = normalizeSubmitInvoiceType(data["Invoice Transaction Type Code"]);
  const selfBilled = isSelfBilledInvoiceType(data["Invoice Type Code"]);
  const deemed = txnType === "deemed supply";
  const counterpartyEl = simplified
    ? omanElectronicAddressFromWorkerTin(
        getCounterpartyElectronicAddress(
          selfBilled ? undefined : data["Invoice Transaction Type Code"]
        )
      )
    : getCounterpartyElectronicAddress();

  const next: Record<string, string> = { ...data };

  if (selfBilled) {
    next["Seller electronic address"] = counterpartyEl;
    next["Buyer electronic address"] = workerEl;
    if (!simplified) {
      next["Seller VAT Identifier (TRN / TIN)"] = getCounterpartyVatIdentifier();
      next["Buyer VAT identifier"] = workerVat;
    }
  } else if (deemed) {
    next["Seller electronic address"] = workerEl;
    next["Buyer electronic address"] = counterpartyEl;
    if (!simplified) {
      next["Seller VAT Identifier (TRN / TIN)"] = workerVat;
      next["Principle ID"] = workerVat;
      next["Seller legal registration identifier"] = workerVat;
    }
  } else {
    next["Seller electronic address"] = workerEl;
    next["Buyer electronic address"] = counterpartyEl;
    if (!simplified) {
      next["Seller VAT Identifier (TRN / TIN)"] = workerVat;
      next["Buyer VAT identifier"] = getCounterpartyVatIdentifier();
    }
  }

  if (simplified) {
    delete next["Seller VAT Identifier (TRN / TIN)"];
    delete next["Buyer VAT identifier"];
    delete next["Principle ID"];
    delete next["Seller legal registration identifier"];

    const sellerName =
      SIMPLIFIED_SELLER_NAMES[workerIndex % SIMPLIFIED_SELLER_NAMES.length];
    if (selfBilled) {
      next["Seller Name"] = SIMPLIFIED_BUYER_NAME;
      next["Seller name"] = SIMPLIFIED_BUYER_NAME;
      next["Buyer Name"] = sellerName;
      next["Buyer name"] = sellerName;
    } else {
      next["Seller Name"] = sellerName;
      next["Seller name"] = sellerName;
      next["Buyer Name"] = SIMPLIFIED_BUYER_NAME;
      next["Buyer name"] = SIMPLIFIED_BUYER_NAME;
    }
    next["Seller Electronic Address Scheme"] = SIMPLIFIED_ELECTRONIC_SCHEME;
    next["Seller electronic address Scheme"] = SIMPLIFIED_ELECTRONIC_SCHEME;
    next["Buyer Electronic Address Scheme"] = SIMPLIFIED_ELECTRONIC_SCHEME;
    next["Buyer electronic address Scheme"] = SIMPLIFIED_ELECTRONIC_SCHEME;
    next["Seller Electronic Address"] = next["Seller electronic address"];
    next["Buyer Electronic Address"] = next["Buyer electronic address"];
  }

  return next;
}
