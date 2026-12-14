/**
 * Oman submit rows (Excel header keys).
 * Single transaction: Full Tax Invoice and Simplified Tax Invoice only,
 * every invoice type except Self-billed invoice and Self billed credit note.
 * Other transaction types are allowed combinations, each crossed with every
 * invoice type except Self-billed invoice and Self billed credit note.
 * Transaction type Self-billed Invoice still runs. Single-line cases use one allowed tax
 * category. Multi-line cases put each allowed tax category on its own item.
 * Profit Margin Self-Invoice uses Not subject to VAT only.
 */
import {
  buildValidOmanFullTaxInvoiceRow,
  applyOmanDeliveryOverlay,
  applyPartyIdentifiersByTxnType,
  applySpecialZonePositiveCompanions,
  buildMultiTxnSelectionScenarioRow,
} from "../../Helpers/excel/conditionalValidationHelper";
import { MULTI_TXN_SELECTION_SCENARIOS } from "./multiTxnSelection";
import {
  applySelfBilledPartyIdentitySwap,
  getCounterpartyElectronicAddress,
  isSelfBilledInvoiceType,
} from "../../utils/envPartyIdentity";
import * as FV from "./ConditionalValidation";
import {
  invoiceTypeCodeValidTestData,
  invoiceTransactionTypeValidTestData,
} from "../Master/Master.omnCore";

export type MultiItemSubmitInvoiceCase = {
  name: string;
  rows: Array<Record<string, string>>;
};

function asStringRow(
  row: Record<string, string | null>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = value === null || value === undefined ? "" : String(value);
  }
  return out;
}

export function isCreditOrDebitInvoiceType(invoiceTypeCode: string): boolean {
  const n = invoiceTypeCode.trim().toLowerCase();
  return n.includes("credit note") || n.includes("debit note");
}

/** Skip invoice types Self-billed invoice and Self billed credit note only (keep Self-billed Invoice txn). */
export function shouldSkipSubmitSelfBilledCase(invoiceTypeCode: string): boolean {
  return isSelfBilledInvoiceType(invoiceTypeCode);
}

const SUBMIT_PARTY_IDENTIFIER_SAMPLE = "OM-PARTY-001";
const SUBMIT_PARTY_TEXTUAL_CODE = "Commercial Registration";

/** Fill seller/buyer identifier, textual code, and CL-13 subdivision on every submit row. */
function applySubmitDefaultPartyFields(
  row: Record<string, string | null>
): Record<string, string | null> {
  const next: Record<string, string | null> = { ...row };
  const mainland = FV.MAINLAND_OMAN_COUNTRY_SUBDIVISION_CL13;

  next[FV.SELLER_IDENTIFIER_FIELD] =
    next[FV.SELLER_IDENTIFIER_FIELD] || SUBMIT_PARTY_IDENTIFIER_SAMPLE;
  next[FV.BUYER_IDENTIFIER_FIELD] =
    next[FV.BUYER_IDENTIFIER_FIELD] || SUBMIT_PARTY_IDENTIFIER_SAMPLE;
  next[FV.SELLER_COUNTRY_SUBDIVISION_CODE_FIELD] =
    next[FV.SELLER_COUNTRY_SUBDIVISION_CODE_FIELD] || mainland;
  next[FV.BUYER_COUNTRY_SUBDIVISION_CODE_FIELD] =
    next[FV.BUYER_COUNTRY_SUBDIVISION_CODE_FIELD] || mainland;

  next[FV.SELLER_IDENTIFIER_TEXTUAL_CODE_FIELD] =
    next[FV.SELLER_IDENTIFIER_TEXTUAL_CODE_FIELD] || SUBMIT_PARTY_TEXTUAL_CODE;
  next[FV.BUYER_IDENTIFIER_TEXTUAL_CODE_FIELD] =
    next[FV.BUYER_IDENTIFIER_TEXTUAL_CODE_FIELD] || SUBMIT_PARTY_TEXTUAL_CODE;

  return next;
}

type LineDef = {
  lineId: string;
  itemType: string;
  taxCategory: string;
  taxRate: string;
  exemption: string;
  serviceTypeCode: string;
  hsCode: string;
};

const LINE_DEFS: readonly LineDef[] = [
  {
    lineId: "LINE-S-001",
    itemType: FV.ITEM_TYPE_GOODS,
    taxCategory: FV.STANDARD_TAX_CATEGORY_CODE,
    taxRate: FV.TAX_RATE_STANDARD_OMAN,
    exemption: "",
    serviceTypeCode: FV.SERVICE_TYPE_CODE_SAMPLE,
    hsCode: FV.OMAN_HS_CODE_12,
  },
  {
    lineId: "LINE-S-002",
    itemType: FV.ITEM_TYPE_GOODS,
    taxCategory: FV.ZERO_RATED_TAX_CATEGORY_CODE,
    taxRate: FV.TAX_RATE_ZERO,
    exemption: FV.TAX_EXEMPTION_REASON_ZERO_RATED_SAMPLE,
    serviceTypeCode: FV.SERVICE_TYPE_CODE_SAMPLE,
    hsCode: FV.OMAN_HS_CODE_12,
  },
  {
    lineId: "LINE-S-003",
    itemType: FV.ITEM_TYPE_SERVICES,
    taxCategory: FV.EXEMPT_FROM_TAX_TAX_CATEGORY_CODE,
    taxRate: "",
    exemption: FV.TAX_EXEMPTION_REASON_SAMPLE,
    serviceTypeCode: FV.SERVICE_TYPE_CODE_SAMPLE,
    hsCode: "",
  },
  {
    lineId: "LINE-S-004",
    itemType: FV.ITEM_TYPE_SERVICES,
    taxCategory: FV.NOT_SUBJECT_TO_VAT_TAX_CATEGORY_CODE,
    taxRate: "",
    exemption: "",
    serviceTypeCode: FV.SERVICE_TYPE_CODE_SAMPLE,
    hsCode: "",
  },
];

function applySubmitTxnExtras(
  row: Record<string, string | null>,
  txn: string
): Record<string, string | null> {
  let next: Record<string, string | null> = {
    ...row,
    [FV.INVOICE_TRANSACTION_TYPE_CODE_FIELD]: txn,
    [FV.INVOICE_CURRENCY_CODE_FIELD]: FV.OMAN_CURRENCY_OMR,
    [FV.SOURCE_CURRENCY_CODE_FIELD]: "",
    [FV.EXCHANGE_RATE_FIELD]: "",
  };

  if (txn === FV.TXN_IMPORT_OF_GOODS) {
    next["Import date"] = next["Import date"] || "2026-06-15";
    next["Customs Declaration number"] =
      next["Customs Declaration number"] || "CUST-OMN-001";
    next["Incoterms"] = next["Incoterms"] || "Cost, Insurance, and Freight";
    // IBR-084-OM: origin is mandatory on every line for Import of Goods.
    next[FV.ITEM_COUNTRY_OF_ORIGIN_FIELD] =
      next[FV.ITEM_COUNTRY_OF_ORIGIN_FIELD] || FV.UAE_COUNTRY_CODE;
  }

  if (txn === FV.TXN_IMPORT_OF_SERVICES_RCM) {
    // IBR-160-OM: seller country must not be OM.
    next[FV.SELLER_COUNTRY_CODE_FIELD] = FV.UAE_COUNTRY_CODE;
  }

  if (txn === FV.TXN_EXPORT_INVOICE) {
    next = applyOmanDeliveryOverlay(next, "export");
  }

  // IBR-040-OM: Deliver To address (line 1–3, city, post code, country code)
  // MUST be present when Invoice transaction type is E-commerce supplies.
  if (txn === FV.TXN_ECOMMERCE_TRANSACTION) {
    next = applyOmanDeliveryOverlay(next, "domestic");
  }

  if (txn === FV.TXN_THIRD_PARTY_INVOICE) {
    next["Third Party Name"] = next["Third Party Name"] || "Oman Third Party LLC";
    next["Third Party VATIN"] =
      next["Third Party VATIN"] || FV.IBR_003_VALID_THIRD_PARTY_VATIN;
    next["Third Party Address Line 1"] =
      next["Third Party Address Line 1"] || "TP Building 1";
    next["Third Party Address Line 2"] =
      next["Third Party Address Line 2"] || "TP Street";
    next["Third Party Address Line 3"] =
      next["Third Party Address Line 3"] || "TP Area";
    next["Third Party City"] = next["Third Party City"] || "Muscat";
    next["Third Party Postal Code - PO Box Number"] =
      next["Third Party Postal Code - PO Box Number"] || "100";
    next["Third Party Country Code"] =
      next["Third Party Country Code"] || FV.OMAN_COUNTRY_CODE;
  }

  if (txn === FV.TXN_PREPAYMENT_INVOICE) {
    next["Prepayment invoice number"] =
      next["Prepayment invoice number"] || "PRE-OMN-001";
    next["Prepayment invoice UUID"] =
      next["Prepayment invoice UUID"] || FV.PRECEDING_INVOICE_UUID_SAMPLE;
  }

  if (txn === FV.TXN_SUMMARY_INVOICE || txn === FV.TXN_CONTINUOUS_SUPPLY) {
    next["Invoicing period start date"] =
      next["Invoicing period start date"] || "2026-01-01";
    next["Invoicing period end date"] =
      next["Invoicing period end date"] || "2026-01-31";
  }

  if (txn === FV.TXN_SPECIAL_ZONE_SUPPLIES) {
    next["Seller country subdivision code"] =
      FV.SPECIAL_ZONE_COUNTRY_SUBDIVISION_CL13;
    next["Buyer country subdivision code"] =
      FV.SPECIAL_ZONE_COUNTRY_SUBDIVISION_CL13;
  }

  // IBR-175-OM: Profit Margin Invoice → IBT-025 + BTOM-031 MUST be present.
  // Item origin and attributes are required on the line for this transaction type.
  if (txn === FV.TXN_PROFIT_MARGIN_INVOICE) {
    next[FV.PRECEDING_INVOICE_REFERENCE_FIELD] =
      next[FV.PRECEDING_INVOICE_REFERENCE_FIELD] || "PREV-OMN-001";
    next[FV.PRECEDING_INVOICE_UUID_FIELD] =
      next[FV.PRECEDING_INVOICE_UUID_FIELD] || FV.PRECEDING_INVOICE_UUID_SAMPLE;
    next[FV.PRECEDING_INVOICE_ISSUE_DATE_FIELD] =
      next[FV.PRECEDING_INVOICE_ISSUE_DATE_FIELD] || "2026-06-01";
    next[FV.ITEM_COUNTRY_OF_ORIGIN_FIELD] =
      next[FV.ITEM_COUNTRY_OF_ORIGIN_FIELD] || FV.OMAN_COUNTRY_CODE;
    next[FV.ITEM_ATTRIBUTE_NAME_FIELD] =
      next[FV.ITEM_ATTRIBUTE_NAME_FIELD] || "Color";
    next[FV.ITEM_ATTRIBUTE_VALUE_FIELD] =
      next[FV.ITEM_ATTRIBUTE_VALUE_FIELD] || "Silver";
  }

  return applySubmitDefaultPartyFields(
    applySpecialZonePositiveCompanions(applyPartyIdentifiersByTxnType(next))
  );
}

/** Shared Oman document seed for submit matrices (OMR + type/txn extras). */
export function buildOmanSubmitDocumentRow(
  invoiceTypeCode: string,
  txn: string
): Record<string, string> {
  let common: Record<string, string | null> = {
    ...buildValidOmanFullTaxInvoiceRow(),
  };
  common = applySubmitTxnExtras(common, txn);
  common = applySubmitInvoiceTypeExtras(common, invoiceTypeCode);
  common["Buyer electronic address"] = getCounterpartyElectronicAddress(
    isSelfBilledInvoiceType(invoiceTypeCode) ? undefined : txn
  );
  let row = asStringRow(common);
  if (isSelfBilledInvoiceType(invoiceTypeCode)) {
    row = applySelfBilledPartyIdentitySwap(row);
  }
  return row;
}

function applySubmitInvoiceTypeExtras(
  row: Record<string, string | null>,
  invoiceTypeCode: string
): Record<string, string | null> {
  const next: Record<string, string | null> = {
    ...row,
    [FV.INVOICE_TYPE_CODE_FIELD]: invoiceTypeCode,
  };
  if (!isCreditOrDebitInvoiceType(invoiceTypeCode)) {
    next[FV.CREDIT_DEBIT_NOTE_REASON_CODE_FIELD] = "";
    const txn = String(
      next[FV.INVOICE_TRANSACTION_TYPE_CODE_FIELD] ?? ""
    ).trim();
    // Keep IBR-175-OM preceding fields for Profit Margin Invoice.
    if (txn !== FV.TXN_PROFIT_MARGIN_INVOICE) {
      next[FV.PRECEDING_INVOICE_REFERENCE_FIELD] = "";
      next[FV.PRECEDING_INVOICE_ISSUE_DATE_FIELD] = "";
      next[FV.PRECEDING_INVOICE_UUID_FIELD] = "";
    }
    return next;
  }
  next[FV.CREDIT_DEBIT_NOTE_REASON_CODE_FIELD] = FV.CREDIT_DEBIT_REASON_SAMPLE;
  next[FV.PRECEDING_INVOICE_REFERENCE_FIELD] = "PREV-OMN-001";
  next[FV.PRECEDING_INVOICE_ISSUE_DATE_FIELD] = "2026-06-01";
  next[FV.PRECEDING_INVOICE_UUID_FIELD] = FV.PRECEDING_INVOICE_UUID_SAMPLE;
  return next;
}

function overlayLine(
  common: Record<string, string>,
  def: LineDef,
  txn: string
): Record<string, string> {
  const line: Record<string, string> = {
    ...common,
    "Invoice line identifier": def.lineId,
    [FV.ITEM_TYPE_FIELD]: def.itemType,
    [FV.TAX_CATEGORY_FIELD]: def.taxCategory,
    [FV.INVOICED_ITEM_TAX_RATE_FIELD]: def.taxRate,
    [FV.TAX_EXEMPTION_REASON_CODE_FIELD]: def.exemption,
    [FV.TAX_EXEMPTION_REASON_TEXT_FIELD]: def.exemption,
    [FV.SERVICE_TYPE_CODE_FIELD]: def.serviceTypeCode,
    [FV.ITEM_CLASSIFICATION_IDENTIFIER_FIELD]: def.hsCode,
    [FV.PROFIT_MARGIN_ITEM_TYPE_CODE_FIELD]: "",
  };
  // CL-11-OM: BTOM-025 required on every line for Profit Margin txn types
  // (goods and services).
  const labels = FV.splitOmanTxnMasterLabels(txn);
  if (
    labels.includes(FV.TXN_PROFIT_MARGIN_INVOICE) ||
    labels.includes(FV.TXN_PROFIT_MARGIN_SELF_INVOICE)
  ) {
    line[FV.PROFIT_MARGIN_ITEM_TYPE_CODE_FIELD] =
      FV.PROFIT_MARGIN_ITEM_TYPE_SAMPLE;
  }
  return line;
}

export function buildOmanMultiItemSubmitCases(): MultiItemSubmitInvoiceCase[] {
  const cases: MultiItemSubmitInvoiceCase[] = [];
  for (const typeEntry of invoiceTypeCodeValidTestData) {
    for (const txnEntry of invoiceTransactionTypeValidTestData) {
      const invoiceTypeCode = typeEntry.label;
      const txn = txnEntry.label;
      if (
        txn !== FV.TXN_FULL_TAX_INVOICE &&
        txn !== FV.TXN_SIMPLIFIED_TAX_INVOICE
      ) {
        continue;
      }
      if (shouldSkipSubmitSelfBilledCase(invoiceTypeCode)) {
        continue;
      }
      // IBR-086-OM: Profit Margin Self-Invoice MUST be tax category O on
      // every line — skip this txn from the mixed 4-category matrix.
      if (txn === FV.TXN_PROFIT_MARGIN_SELF_INVOICE) {
        continue;
      }
      // IBR-177-OM: 261/389 may only use Self-billed / RCM / Import of Goods.
      if (!FV.isIbr177CompatibleInvoiceTxnPair(invoiceTypeCode, txn)) {
        continue;
      }
      // IBR-138-OM: drop Self-billed ⊕ Third-party/Export/RCM/PM/Import bits.
      if (FV.txnViolatesIbr138Om(txn)) {
        continue;
      }
      // IBR-139-OM: drop Self-billed ⊕ Third-party bits.
      if (FV.txnViolatesIbr139Om(txn)) {
        continue;
      }
      // IBR-140-OM: drop Summary ⊕ Continuous/Export/PM/Import bits.
      if (FV.txnViolatesIbr140Om(txn)) {
        continue;
      }
      // IBR-141-OM: drop Continuous ⊕ Summary/Deemed/PM/Import descriptions.
      if (FV.txnViolatesIbr141Om(txn)) {
        continue;
      }
      // IBR-142-OM … IBR-149-OM: drop subject ⊕ named partner combinations.
      if (FV.txnViolatesIbr142Om(txn)) {
        continue;
      }
      if (FV.txnViolatesIbr143Om(txn)) {
        continue;
      }
      if (FV.txnViolatesIbr144Om(txn)) {
        continue;
      }
      if (FV.txnViolatesIbr145Om(txn)) {
        continue;
      }
      if (FV.txnViolatesIbr146Om(txn)) {
        continue;
      }
      if (FV.txnViolatesIbr147Om(txn)) {
        continue;
      }
      if (FV.txnViolatesIbr148Om(txn)) {
        continue;
      }
      if (FV.txnViolatesIbr149Om(txn)) {
        continue;
      }
      const commonStr = buildOmanSubmitDocumentRow(invoiceTypeCode, txn);
      const rows = LINE_DEFS.map((def) => overlayLine(commonStr, def, txn));
      cases.push({
        name: `${invoiceTypeCode} | ${txn} | OMR | 4 items`,
        rows,
      });
    }
  }
  return cases;
}

export const multiItemInvoiceCases: MultiItemSubmitInvoiceCase[] =
  buildOmanMultiItemSubmitCases();

const NOT_SUBJECT_LINE_DEFS: readonly LineDef[] = [
  {
    lineId: "LINE-O-001",
    itemType: FV.ITEM_TYPE_GOODS,
    taxCategory: FV.NOT_SUBJECT_TO_VAT_TAX_CATEGORY_CODE,
    taxRate: "",
    exemption: "",
    serviceTypeCode: FV.SERVICE_TYPE_CODE_SAMPLE,
    hsCode: FV.OMAN_HS_CODE_12,
  },
  {
    lineId: "LINE-O-002",
    itemType: FV.ITEM_TYPE_SERVICES,
    taxCategory: FV.NOT_SUBJECT_TO_VAT_TAX_CATEGORY_CODE,
    taxRate: "",
    exemption: "",
    serviceTypeCode: FV.SERVICE_TYPE_CODE_SAMPLE,
    hsCode: "",
  },
];

function txnLabels(cell: string): string[] {
  return cell
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function overlayCombinationLine(
  common: Record<string, string>,
  def: LineDef,
  labels: readonly string[]
): Record<string, string> {
  const line = overlayLine(common, def, "");
  if (
    labels.includes(FV.TXN_PROFIT_MARGIN_INVOICE) ||
    labels.includes(FV.TXN_PROFIT_MARGIN_SELF_INVOICE)
  ) {
    line[FV.PROFIT_MARGIN_ITEM_TYPE_CODE_FIELD] =
      FV.PROFIT_MARGIN_ITEM_TYPE_SAMPLE;
  }
  return line;
}

/**
 * One multi-item submit per valid BTOM-001 combination.
 * Profit Margin Self-Invoice (IBR-086-OM) uses Not subject to VAT on every line.
 * Every other combination uses the four Oman tax categories.
 */
export function buildMultiTxnMultiItemSubmitCases(): MultiItemSubmitInvoiceCase[] {
  return MULTI_TXN_SELECTION_SCENARIOS.filter((scenario) => !scenario.shouldError).map(
    (scenario) => {
      const labels = txnLabels(scenario.invoiceTransactionTypeCode);
      const profitMarginSelf = labels.includes(FV.TXN_PROFIT_MARGIN_SELF_INVOICE);
      const lineDefs = profitMarginSelf ? NOT_SUBJECT_LINE_DEFS : LINE_DEFS;
      const common = asStringRow(buildMultiTxnSelectionScenarioRow(scenario));
      const taxPhrase = profitMarginSelf
        ? "Not subject to VAT on every line"
        : "Standard rate, Zero rated, Exempt, and Not subject lines";
      const given = scenario.title.split(" — ")[0] ?? scenario.invoiceTransactionTypeCode;
      return {
        name: `${given} — When the invoice has ${taxPhrase} — Then the invoice should be delivered. (${scenario.ruleId})`,
        rows: lineDefs.map((def) => overlayCombinationLine(common, def, labels)),
      };
    }
  );
}

export const multiTxnMultiItemSubmitCases: MultiItemSubmitInvoiceCase[] =
  buildMultiTxnMultiItemSubmitCases();

function txnCellIsIllegal(txnCell: string): boolean {
  return (
    FV.txnViolatesIbr138Om(txnCell) ||
    FV.txnViolatesIbr139Om(txnCell) ||
    FV.txnViolatesIbr140Om(txnCell) ||
    FV.txnViolatesIbr141Om(txnCell) ||
    FV.txnViolatesIbr142Om(txnCell) ||
    FV.txnViolatesIbr143Om(txnCell) ||
    FV.txnViolatesIbr144Om(txnCell) ||
    FV.txnViolatesIbr145Om(txnCell) ||
    FV.txnViolatesIbr146Om(txnCell) ||
    FV.txnViolatesIbr147Om(txnCell) ||
    FV.txnViolatesIbr148Om(txnCell) ||
    FV.txnViolatesIbr149Om(txnCell)
  );
}

/** Allowed multi-transaction cells (more than one type). Full Tax and Simplified alone stay in the single-transaction matrix. */
export function validCombinationTxnCells(): string[] {
  const seen = new Set<string>();
  const cells: string[] = [];
  for (const scenario of MULTI_TXN_SELECTION_SCENARIOS) {
    if (scenario.shouldError) continue;
    const cell = scenario.invoiceTransactionTypeCode.trim();
    if (FV.splitOmanTxnMasterLabels(cell).length < 2) continue;
    if (txnCellIsIllegal(cell) || seen.has(cell)) continue;
    seen.add(cell);
    cells.push(cell);
  }
  return cells;
}

function combinationCommonRow(
  invoiceTypeCode: string,
  txnCell: string
): Record<string, string> {
  let row = asStringRow(
    buildMultiTxnSelectionScenarioRow({
      invoiceTransactionTypeCode: txnCell,
      invoiceTypeCode,
    })
  );
  if (isSelfBilledInvoiceType(invoiceTypeCode)) {
    row = applySelfBilledPartyIdentitySwap(row);
  }
  return row;
}

/** One line per allowed tax category. Profit Margin Self-Invoice is Not subject to VAT only. */
function allowedSingleLineDefs(txnCell: string): readonly LineDef[] {
  const labels = FV.splitOmanTxnMasterLabels(txnCell);
  if (labels.includes(FV.TXN_PROFIT_MARGIN_SELF_INVOICE)) {
    return [NOT_SUBJECT_LINE_DEFS[0]!];
  }
  return LINE_DEFS;
}

/** One item per allowed tax. Profit Margin Self-Invoice uses Not subject to VAT on every item. */
function allowedMultiLineDefs(txnCell: string): readonly LineDef[] {
  const labels = FV.splitOmanTxnMasterLabels(txnCell);
  if (labels.includes(FV.TXN_PROFIT_MARGIN_SELF_INVOICE)) {
    return NOT_SUBJECT_LINE_DEFS;
  }
  return LINE_DEFS;
}

/**
 * Each allowed transaction combination × every invoice type IBR-177 accepts.
 * Invoice types Self-billed invoice and Self billed credit note are omitted.
 * Transaction type Self-billed Invoice still runs on the other invoice types.
 * Single line: one case per allowed tax category.
 */
export function buildCombinationSingleItemSubmitCases(): MultiItemSubmitInvoiceCase[] {
  const cases: MultiItemSubmitInvoiceCase[] = [];
  for (const txnCell of validCombinationTxnCells()) {
    for (const invoiceTypeCode of FV.OMAN_INVOICE_TYPES) {
      if (shouldSkipSubmitSelfBilledCase(invoiceTypeCode)) {
        continue;
      }
      if (!FV.isIbr177CompatibleInvoiceTxnPair(invoiceTypeCode, txnCell)) {
        continue;
      }
      const common = combinationCommonRow(invoiceTypeCode, txnCell);
      for (const def of allowedSingleLineDefs(txnCell)) {
        cases.push({
          name: `${invoiceTypeCode} | ${txnCell} | ${def.taxCategory}`,
          rows: [overlayLine(common, def, txnCell)],
        });
      }
    }
  }
  return cases;
}

/**
 * Each allowed transaction combination × every invoice type IBR-177 accepts.
 * Invoice types Self-billed invoice and Self billed credit note are omitted.
 * Transaction type Self-billed Invoice still runs on the other invoice types.
 * Multiple lines: every allowed tax category is on its own item.
 */
export function buildCombinationMultiItemSubmitCases(): MultiItemSubmitInvoiceCase[] {
  const cases: MultiItemSubmitInvoiceCase[] = [];
  for (const txnCell of validCombinationTxnCells()) {
    const lineDefs = allowedMultiLineDefs(txnCell);
    for (const invoiceTypeCode of FV.OMAN_INVOICE_TYPES) {
      if (shouldSkipSubmitSelfBilledCase(invoiceTypeCode)) {
        continue;
      }
      if (!FV.isIbr177CompatibleInvoiceTxnPair(invoiceTypeCode, txnCell)) {
        continue;
      }
      const common = combinationCommonRow(invoiceTypeCode, txnCell);
      cases.push({
        name: `${invoiceTypeCode} | ${txnCell} | ${lineDefs.length} lines`,
        rows: lineDefs.map((def) => overlayLine(common, def, txnCell)),
      });
    }
  }
  return cases;
}

export const combinationSingleItemSubmitCases: MultiItemSubmitInvoiceCase[] =
  buildCombinationSingleItemSubmitCases();

/** Excel and UI 2-transaction specs each run this many cases. The last part is shorter. */
export const SUBMIT_2_TRANSACTION_PART_SIZE = 300;

export function combinationSingleItemSubmitCasesForTransactionCount(
  transactionTypeCount: number
): MultiItemSubmitInvoiceCase[] {
  return combinationSingleItemSubmitCases.filter((tc) => {
    const row = tc.rows[0] ?? {};
    return (
      FV.splitOmanTxnMasterLabels(
        String(row["Invoice Transaction Type Code"] ?? "")
      ).length === transactionTypeCount
    );
  });
}

/** 1-based part of the single-line submit list for one transaction-type count. */
export function combinationSingleItemSubmitCasesPart(
  transactionTypeCount: number,
  part: number,
  partSize = SUBMIT_2_TRANSACTION_PART_SIZE
): MultiItemSubmitInvoiceCase[] {
  const all = combinationSingleItemSubmitCasesForTransactionCount(
    transactionTypeCount
  );
  const start = (part - 1) * partSize;
  return all.slice(start, start + partSize);
}

export const combinationMultiItemSubmitCases: MultiItemSubmitInvoiceCase[] =
  buildCombinationMultiItemSubmitCases();

export const MULTI_ITEM_SUBMIT_CASE_COUNT = multiItemInvoiceCases.length;

/** IBR-004-OM: exchange rate required when invoice currency is not OMR. */
const NON_OMR_EXCHANGE_RATE = "0.385";

function nonOmrMultiItemSeedRows(): Record<string, string>[] {
  const found = multiItemInvoiceCases.find(
    (tc) =>
      tc.rows[0]?.[FV.INVOICE_TYPE_CODE_FIELD] === FV.INVOICE_TYPE_TAX_INVOICE &&
      tc.rows[0]?.[FV.INVOICE_TRANSACTION_TYPE_CODE_FIELD] ===
        FV.TXN_FULL_TAX_INVOICE
  );
  if (found) return found.rows;
  const common = buildOmanSubmitDocumentRow(
    FV.INVOICE_TYPE_TAX_INVOICE,
    FV.TXN_FULL_TAX_INVOICE
  );
  return LINE_DEFS.map((def) =>
    overlayLine(common, def, FV.TXN_FULL_TAX_INVOICE)
  );
}

/**
 * Same 4-line Tax invoice × Full Tax Invoice as the OMR matrix, once per
 * ISO currency except OMR. Source currency stays OMR; FX is 0.385.
 */
export function buildOmanMultiItemNonOmrSubmitCases(): MultiItemSubmitInvoiceCase[] {
  const seed = nonOmrMultiItemSeedRows();
  return FV.INVOICE_CURRENCY_DROPDOWN_CODES.filter(
    (code) => code !== FV.OMAN_CURRENCY_OMR
  ).map((currencyCode) => ({
    name: `${FV.INVOICE_TYPE_TAX_INVOICE} | ${FV.TXN_FULL_TAX_INVOICE} | ${currencyCode} | 4 items`,
    rows: seed.map((row) => ({
      ...row,
      [FV.INVOICE_CURRENCY_CODE_FIELD]: currencyCode,
      [FV.SOURCE_CURRENCY_CODE_FIELD]: FV.OMAN_CURRENCY_OMR,
      [FV.EXCHANGE_RATE_FIELD]: NON_OMR_EXCHANGE_RATE,
    })),
  }));
}

export const multiItemInvoiceCasesNonOmr: MultiItemSubmitInvoiceCase[] =
  buildOmanMultiItemNonOmrSubmitCases();
