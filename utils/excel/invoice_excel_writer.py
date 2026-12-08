"""
Small Python writer for invoice template updates.
Used to avoid intermittent ExcelJS hangs while reading/writing template.xlsx.
"""

from __future__ import annotations

import json
import os
import random
import re
import string
import sys
import time
import base64
import zipfile
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

_EXCEL_DIR = os.path.dirname(os.path.abspath(__file__))
_UTILS_DIR = os.path.dirname(_EXCEL_DIR)
for _p in (_UTILS_DIR, _EXCEL_DIR):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from app_config import resolve_base_url

# Keep in sync with `utils/excel/invoiceExcel.ts` `INVOICE_TEMPLATE_DATA_ROW`.
INVOICE_TEMPLATE_DATA_ROW = 6
# Submit `clear_row`: wipe this many columns on the data row (A through column letter for 120).
INVOICE_SUBMIT_CLEAR_LAST_COL = 120
# Covoro data validations span A:XFD so openpyxl reports max_column=16384. Never walk that width.
HEADER_SCAN_HARD_CAP = 256

# Exact template headers (matches testData FieldValidations / Playwright FV constants).
FIELD_TYPE_OF_GOODS_OR_SERVICES_SUBJECT_TO_RCM = "Type of goods or services subject to RCM"
FIELD_ITEM_TYPE = "Item Type"
FIELD_CHARGES_ON_DOCUMENT_LEVEL = "Charges on document level"
FIELD_ALLOWANCES_ON_DOCUMENT_LEVEL = "Allowances on document level"
FIELD_VAT_CATEGORY_CHARGES = "Vat category - charges"
FIELD_VAT_CATEGORY_ALLOWANCES = "Vat category - allowances"
FIELD_TAX_EXEMPTION_REASON_CHARGES = "Tax exemption reason - charges"
FIELD_TAX_EXEMPTION_REASON_ALLOWANCES = "Tax exemption reason - allowances"
FIELD_TAX_EXEMPTION_REASON_CODE = "Tax exemption reason code"
FIELD_TAX_EXEMPTION_REASON_TEXT = "Tax exemption reason text"
STANDARD_TAX_CATEGORY = "Standard rate"
ZERO_RATED_TAX_CATEGORY = "Zero rated"
EXEMPT_FROM_TAX_TAX_CATEGORY = "Exempt from tax"
NOT_SUBJECT_TO_VAT_TAX_CATEGORY = "Services outside scope of tax / Not subject to tax"
DOCUMENT_CHARGES_SAMPLE_AMOUNT = "100"
DOCUMENT_ALLOWANCES_SAMPLE_AMOUNT = "50"
# Oman Masters (Master.omnCore) — keep in sync with TAX_EXEMPTION_REASON_SAMPLE / ZERO_RATED_SAMPLE.
EXEMPTION_REASON_QUALIFYING_FINANCIAL_SERVICES = "Exemption- Qualifying Financial Services"
EXEMPTION_REASON_ZERO_RATED_QUALIFYING_FOOD = "Zero-rated - Qualifying Food Items"
EXEMPTION_REASON_TEXT_EXEMPT_OMAN = "Exempt supply under Oman VAT"
FIELD_INVOICE_TYPE_CODE = "Invoice Type Code"
FIELD_PAYMENT_MEANS_TYPE_CODE = "Payment means type code"
FIELD_TAX_CATEGORY = "Tax Category"
FIELD_TAX_RATE = "Tax Rate"
FIELD_LINE_ITEM_VAT_AMOUNT = "Line Item VAT Amount"
FIELD_TOTAL_AMOUNT_INCLUDING_VAT = "Total Amount Including VAT"
FIELD_TOTAL_AMOUNT_DUE_PROFIT_MARGIN = "Total Amount Due (Profit Margin)"
OMAN_HOME_CURRENCY = "OMR"
# ISO code or Covoro Masters display name (IBR-172-OM: FX must be absent).
_OMAN_HOME_CURRENCY_KEYS = frozenset({"omr", "rial omani"})


def is_oman_home_currency(value: object) -> bool:
    return normalize(value) in _OMAN_HOME_CURRENCY_KEYS


# Covoro / PINT-OM labels that require BTOM-020 (IBR-082-OM). Keep in sync with
# utils/excel/invoiceExcel.ts `isProfitMarginTransactionType`.
_PROFIT_MARGIN_TRANSACTION_TYPE_LABELS = frozenset(
    {
        "profit margin invoice",
        "profit margin self-invoice",
    }
)
FIELD_SELLER_NAME = "Seller name"
FIELD_CREDIT_NOTE_REASON_CODE = "Credit note reason code"
FIELD_PRECEDING_INVOICE_REFERENCE = "Preceding Invoice reference"
FIELD_PRECEDING_INVOICE_ISSUE_DATE = "Preceding Invoice issue date"
# Oman Standard rate VAT (5%). `effective_tax_rate` ignores % unless category is Standard rate.
TAX_RATE_SHEET_DISPLAY_VALUE = "5"
CREDIT_NOTE_REASON_CODE_VOLUME_DISCOUNT = "Volume Discount."
INVOICE_TYPE_CODE_CREDIT_NOTE = "Credit note"
INVOICE_TYPE_CODE_CREDIT_NOTE_RELATED = "Credit note related to goods or services"
# Commercial invoice / credit note cannot contain only Exempt / Not subject line tax categories (dropdown batches).
INVOICE_TYPE_CODE_OUT_OF_SCOPE_OF_TAX = "Invoice out of scope of tax"
PAYMENT_MEANS_TYPE_CODE_INSTRUMENT_NOT_DEFINED = "Instrument not defined"

# Document-level charge/allowance columns (keep in sync with `invoiceExcel.ts`).
# Cleared on credit-note dropdown batches so leftover template values do not fail.
DOCUMENT_LEVEL_CLEARED_FOR_VAT_REVERSE_CHARGE = (
    "Charges on document level",
    "Vat category - charges",
    "Tax exemption reason - charges",
    "Allowances on document level",
    "Vat category - allowances",
    "Tax exemption reason - allowances",
)
PAYMENT_FIELDS_CLEARED_FOR_CREDIT_NOTE_DROPDOWN = (
    "Payment means type code",
    "Scheme Identifier",
    "Payment account identifier",
    "Payment account name",
    "Payment service provider identifier",
    "Payment card primary account number",
)


def fail(message: str) -> None:
    print(message, file=sys.stderr)
    sys.exit(1)


def normalize(text: object) -> str:
    return str(text or "").strip().lower()


def _header_lookup(
    ws, header_row: int
) -> tuple[dict[str, list[int]], dict[str, list[int]], int]:
    """Exact / case-insensitive header columns and last used col, capped off XFD width."""
    cached = getattr(ws, "_omn_header_lookup", None)
    if cached is not None and cached[0] == header_row:
        return cached[1]

    exact: dict[str, list[int]] = {}
    lower: dict[str, list[int]] = {}
    last_nonempty = 0
    scan_to = min(max(int(ws.max_column or 1), INVOICE_SUBMIT_CLEAR_LAST_COL), HEADER_SCAN_HARD_CAP)
    for col in range(1, scan_to + 1):
        val = ws.cell(row=header_row, column=col).value
        raw = str(val).strip() if val is not None else ""
        if not raw:
            continue
        last_nonempty = col
        exact.setdefault(raw, []).append(col)
        lower.setdefault(raw.lower(), []).append(col)
    last_col = max(last_nonempty, INVOICE_SUBMIT_CLEAR_LAST_COL)
    payload = (exact, lower, last_col)
    try:
        setattr(ws, "_omn_header_lookup", (header_row, payload))
    except Exception:
        pass
    return payload


def _header_exists(ws, header_row: int, key: str) -> bool:
    exact, lower, _last = _header_lookup(ws, header_row)
    k = str(key).strip()
    if k in exact or k.lower() in lower:
        return True
    want = normalize(k)
    return any(normalize(raw) == want for raw in exact)


def _clone_data_row_used_columns(ws, header_row: int, src_row: int, dst_row: int) -> None:
    _exact, _lower, last_col = _header_lookup(ws, header_row)
    for col in range(1, last_col + 1):
        src = ws.cell(row=src_row, column=col)
        dst = ws.cell(row=dst_row, column=col)
        dst.value = src.value
        dst.number_format = src.number_format


def is_profit_margin_transaction_type(value: object) -> bool:
    """True when any BTOM-001 label requires Total Amount Due (Profit Margin)."""
    normalized = " ".join(str(value or "").split()).strip().lower()
    if not normalized:
        return False
    parts = [part.strip() for part in normalized.replace(";", ",").replace("|", ",").split(",")]
    return any(part in _PROFIT_MARGIN_TRANSACTION_TYPE_LABELS for part in parts)


def normalize_invoice_header_label(name: str) -> str:
    """Match TS `normalizeInvoiceHeader`: collapse whitespace, trim; case preserved for first/last disambiguation."""
    return " ".join(str(name or "").split()).strip()


def _pick_duplicate_header_column(field_name: str, cols: list[int]) -> int:
    """
    Oman Title Case template duplicates `Scheme Identifier` and `Custom 1`/`Custom 2`.
    Legacy request-key casing selects the column: sentence/lower → first, Title Case → last.
    """
    if len(cols) == 1:
        return cols[0]
    wanted = str(field_name or "").strip()
    # Python str.title() lowercases letters after the first in each word (VAT→Vat), so
    # equality with title() is a good proxy for "request already looks Title Case".
    if wanted == wanted.title():
        return cols[-1]
    return cols[0]


def resolve_header_column(ws, header_row: int, field_name: str) -> int:
    """
    Resolve a row-4 column by header text.
    Prefer exact match; fall back to case-insensitive. When duplicates exist (Oman Title Case
    template), pick first vs last from the request key casing (see `_pick_duplicate_header_column`).
    """
    wanted = str(field_name).strip()
    if not wanted:
        fail("Empty field name for column resolution")
    exact, lower, _last = _header_lookup(ws, header_row)
    exact_cols = exact.get(wanted, [])
    ci_cols = lower.get(wanted.lower(), [])
    if exact_cols:
        return _pick_duplicate_header_column(wanted, exact_cols)
    if ci_cols:
        return _pick_duplicate_header_column(wanted, ci_cols)
    fail(
        f"Column not found: {field_name!r}. "
        f"Use the exact row-{header_row} title from the template (matching case and spelling)."
    )


def read_header_row_cells(ws, header_row: int) -> list[str]:
    """Row 4-style headers; strip trailing empty cells (same spirit as ExcelJS reader)."""
    _exact, _lower, last_col = _header_lookup(ws, header_row)
    headers: list[str] = []
    for col in range(1, last_col + 1):
        val = ws.cell(row=header_row, column=col).value
        text = "" if val is None else str(val).strip()
        headers.append(text)
    while headers and headers[-1] == "":
        headers.pop()
    return headers


def resolve_write_row_output_dir() -> str:
    """Default `testData/generated/excel` (uploads/ keeps template .xlsx only). Override with `INVOICE_EXCEL_OUTPUT_DIR`.

    With Playwright parallel workers, `TEST_PARALLEL_INDEX` is set per process; append `pw-<n>` so one worker's
    cleanup does not unlink another worker's generated .xlsx (matches `getGeneratedInvoiceExcelDir` in TS).
    """
    override = os.environ.get("INVOICE_EXCEL_OUTPUT_DIR", "").strip()
    if not override:
        base = os.path.join(os.getcwd(), "testData", "generated", "excel")
    elif os.path.isabs(override):
        base = override
    else:
        base = os.path.abspath(os.path.join(os.getcwd(), override))
    raw = os.environ.get("TEST_PARALLEL_INDEX", "").strip()
    if raw != "":
        try:
            n = int(raw)
            if n >= 0:
                return os.path.join(base, f"pw-{n}")
        except ValueError:
            pass
    return base


def random_string(length: int) -> str:
    chars = string.ascii_uppercase + string.digits
    return "".join(random.choice(chars) for _ in range(length))


def get_header_map(sheet, header_row: int) -> dict[str, int]:
    mapping: dict[str, int] = {}
    _exact, _lower, last_col = _header_lookup(sheet, header_row)
    for col in range(1, last_col + 1):
        key = normalize(sheet.cell(row=header_row, column=col).value)
        if key:
            mapping[key] = col
    return mapping


def get_col(header_map: dict[str, int], header_name: str) -> int:
    col = header_map.get(normalize(header_name))
    if not col:
        fail(f"Column not found: {header_name}")
    return col


def today_offset_date() -> datetime:
    days = random.randint(1, 10)
    dt = datetime.now() - timedelta(days=days)
    return datetime(dt.year, dt.month, dt.day)


def write_common(sheet, data_row: int, date_col: int, invoice_col: int) -> str:
    invoice_number = datetime.now().strftime("INV-OM-%Y%m%d%H%M%S")
    sheet.cell(row=data_row, column=date_col).value = today_offset_date()
    sheet.cell(row=data_row, column=date_col).number_format = "yyyy-mm-dd"
    sheet.cell(row=data_row, column=invoice_col).value = invoice_number
    return invoice_number


def current_invoice_issue_time() -> str:
    """Local clock as hh:mm:ss (00–23), the Invoice Issue Time shape submit accepts."""
    return datetime.now().strftime("%H:%M:%S")


def _stamp_invoice_issue_time(ws, header_row: int, row_number: int, issue_time: str) -> None:
    _set_by_header_name(ws, header_row, row_number, "Invoice Issue Time", issue_time)


def _safe_invoice_workbook_filename(invoice_number: str) -> str:
    """
    Disk name for the saved clone. Empty invoice # must not become ``.xlsx`` (invalid / breaks openpyxl on Windows).
    Row cell still uses the real value (including empty string).
    """
    stem = str(invoice_number).strip()
    if stem:
        return f"{stem}.xlsx"
    return f"INV-EMPTY-{int(time.time() * 1000)}.xlsx"


def to_number(value: object, fallback: float = 0.0) -> float:
    if value is None:
        return fallback
    s = str(value).strip()
    if s == "":
        return fallback
    try:
        return float(s)
    except ValueError:
        return fallback


def fix6(num: float) -> float:
    """Intermediate calculation precision (6 decimal places)."""
    return round(float(num), 6)


def ceil3(num: float) -> float:
    """Monetary outputs: round up to 3 decimal places."""
    import math

    x = float(num)
    if not math.isfinite(x):
        return 0.0
    return math.ceil(x * 1000.0 - 1e-12) / 1000.0


def normalize_category(value: object) -> str:
    return " ".join(str(value or "").split()).strip().lower()


def is_exempt_from_tax_tax_category(tax_category: object) -> bool:
    return normalize_category(tax_category) == normalize_category(EXEMPT_FROM_TAX_TAX_CATEGORY)


EXEMPT_BLANK_TAX_FIELD_HEADERS = (
    FIELD_TAX_RATE,
    "Standard Tax Rate",
)


def _payload_preserves_exempt_tax_rate(values: dict | None) -> bool:
    """
    True when the submit payload intentionally sets Tax Rate (including whitespace-only).
    Empty string / null → omit (blank). Used so ALIGNED-IBRP-E-05-OM negatives keep IBT-152.
    """
    if not isinstance(values, dict):
        return False
    for key in EXEMPT_BLANK_TAX_FIELD_HEADERS:
        if key not in values:
            continue
        raw = values[key]
        if raw is None:
            continue
        # Preserve "5", "0", and whitespace-only (8 spaces). Do not preserve "".
        if str(raw) != "":
            return True
    return False


def _apply_exempt_from_tax_blank_tax_fields(
    ws,
    header_row: int,
    data_row: int,
    header_map: dict[str, int],
    *,
    preserve_tax_rate: bool = False,
) -> None:
    """IBG-30: exempt lines keep tax-rate unset. Line item VAT amount stays 0 (IBR-038 / IBR-039)."""
    if not is_exempt_from_tax_tax_category(
        cell_value(ws, data_row, header_map, FIELD_TAX_CATEGORY)
    ):
        return
    if preserve_tax_rate:
        return
    for header in EXEMPT_BLANK_TAX_FIELD_HEADERS:
        clear_cell_optional(ws, data_row, header_map, header)


def effective_tax_rate(tax_category: object, raw_rate: float) -> float:
    """
    VAT % applies only when Tax Category is Standard rate (with or without trailing period).
    Any other value (including empty) treats the sheet Tax Rate as null/0 for calculation.
    """
    cat = normalize_category(tax_category)
    if cat in ("standard rate", "standard rate."):
        return raw_rate
    return 0.0


def doc_level_effective_tax_rate(
    doc_tax_category: object,
    *,
    line_effective_rate: float,
    raw_sheet_rate: float,
) -> float:
    """
    Document charge/allowance VAT follows Vat category - charges / - allowances.
    Exempt / Zero rated / Not subject / other non-Standard → 0 (same as line items).
    Empty category → fall back to the line effective rate (legacy single-rate behaviour).
    Standard → sheet Tax Rate when > 0, else line effective rate.
    """
    cat = normalize_category(doc_tax_category)
    if not cat:
        return line_effective_rate
    if cat in ("standard rate", "standard rate."):
        if raw_sheet_rate > 0:
            return raw_sheet_rate
        return line_effective_rate
    return 0.0


def cell_value(ws, data_row: int, header_map: dict[str, int], *header_names: str) -> object:
    for name in header_names:
        col = header_map.get(normalize(name))
        if col is None:
            continue
        return ws.cell(row=data_row, column=col).value
    return None


def read_number(
    ws, data_row: int, header_map: dict[str, int], *header_names: str, default: float = 0.0
) -> float:
    return to_number(cell_value(ws, data_row, header_map, *header_names), default)


def set_cell_optional(
    ws, data_row: int, header_map: dict[str, int], header: str, value: object
) -> None:
    col = header_map.get(normalize(header))
    if not col:
        return
    ws.cell(row=data_row, column=col).value = value


def clear_cell_optional(
    ws, data_row: int, header_map: dict[str, int], header: str
) -> None:
    """
    Unset the cell value (no stored empty string). Unlike set_text_value / force_text_cell,
    we never write '' — backend/validation can treat that differently from a missing value.
    """
    col = header_map.get(normalize(header))
    if not col:
        return
    cell = ws.cell(row=data_row, column=col)
    cell.value = None
    if getattr(cell, "hyperlink", None) is not None:
        cell.hyperlink = None


def apply_invoice_calculations_to_data_row(ws, header_row: int, data_row: int) -> None:
    """
    Mirror utils/excel/invoiceExcel.ts calculateInvoiceValues for one data row; no save.
    Used by apply_calculations CLI and write_dropdown_batch (single save after all rows).
    """
    header_map = get_header_map(ws, header_row)

    invoice_currency = str(
        cell_value(ws, data_row, header_map, "Invoice Currency Code") or OMAN_HOME_CURRENCY
    ).strip() or OMAN_HOME_CURRENCY
    currency_rate = read_number(ws, data_row, header_map, "Currency Exchange Rate", default=1.0)
    if currency_rate <= 0:
        currency_rate = 1.0

    item_price_base_qty = read_number(ws, data_row, header_map, "Item price base quantity", default=1.0)
    item_gross_price = read_number(ws, data_row, header_map, "Item gross price", default=0.0)
    item_price_discount = read_number(ws, data_row, header_map, "Item price discount", default=0.0)
    invoiced_qty = read_number(ws, data_row, header_map, "Invoiced quantity", default=0.0)
    line_charge = read_number(ws, data_row, header_map, "Invoice line charge amount", default=0.0)
    line_allowance = read_number(ws, data_row, header_map, "Invoice line allowance amount", default=0.0)
    doc_charges = read_number(ws, data_row, header_map, "Charges on document level", default=0.0)
    doc_allowances = read_number(ws, data_row, header_map, "Allowances on document level", default=0.0)
    paid_amount = read_number(ws, data_row, header_map, "Paid amount", default=0.0)
    rounding_amount = read_number(ws, data_row, header_map, "Rounding amount", default=0.0)

    tax_cat = cell_value(ws, data_row, header_map, "Tax Category")
    raw_tax = read_number(ws, data_row, header_map, "Tax Rate", "Standard Tax Rate", default=0.0)
    tax_rate = effective_tax_rate(tax_cat, raw_tax)
    charge_cat = cell_value(ws, data_row, header_map, FIELD_VAT_CATEGORY_CHARGES)
    allowance_cat = cell_value(ws, data_row, header_map, FIELD_VAT_CATEGORY_ALLOWANCES)
    doc_charge_rate = doc_level_effective_tax_rate(
        charge_cat, line_effective_rate=tax_rate, raw_sheet_rate=raw_tax
    )
    doc_allowance_rate = doc_level_effective_tax_rate(
        allowance_cat, line_effective_rate=tax_rate, raw_sheet_rate=raw_tax
    )

    item_net_price_raw = fix6(item_gross_price - item_price_discount)
    # Base quantity <= 0 is invalid for per-unit scaling; avoid ZeroDivisionError (negative formula tests).
    if item_price_base_qty > 0:
        line_net_raw = fix6(
            (item_net_price_raw * invoiced_qty) / item_price_base_qty + line_charge - line_allowance
        )
    else:
        line_net_raw = fix6(line_charge - line_allowance)

    vat_base_raw = fix6(line_net_raw * (tax_rate / 100.0))
    doc_charge_tax = fix6(doc_charges * (doc_charge_rate / 100.0))
    doc_allowance_tax = fix6(doc_allowances * (doc_allowance_rate / 100.0))
    invoice_total_tax_raw = fix6(vat_base_raw + doc_charge_tax - doc_allowance_tax)

    line_plus_vat_raw = fix6(line_net_raw + vat_base_raw)

    item_net_price = ceil3(item_net_price_raw)
    invoice_line_net_amount = ceil3(line_net_raw)
    line_item_vat_amount = ceil3(vat_base_raw)
    total_amount_including_vat = ceil3(line_plus_vat_raw)
    sum_invoice_line_net = ceil3(line_net_raw)

    total_without_raw = fix6(line_net_raw + doc_charges - doc_allowances)
    invoice_total_without_tax = ceil3(total_without_raw)
    invoice_total_tax = ceil3(invoice_total_tax_raw)
    if is_oman_home_currency(invoice_currency):
        invoice_total_tax_accounting = None
    else:
        invoice_total_tax_accounting = ceil3(fix6(invoice_total_tax * currency_rate))

    total_with_raw = fix6(total_without_raw + invoice_total_tax_raw)
    invoice_total_with_tax = ceil3(total_with_raw)
    amount_due = ceil3(fix6(total_with_raw - paid_amount + rounding_amount))
    txn_type = cell_value(ws, data_row, header_map, "Invoice Transaction Type Code")
    # IBR-082-OM: fill only for Profit Margin Invoice / Profit Margin Self-Invoice.
    if is_profit_margin_transaction_type(txn_type):
        total_amount_due_profit_margin = total_amount_including_vat
    else:
        total_amount_due_profit_margin = None

    set_cell_optional(ws, data_row, header_map, "Item net price", item_net_price)
    set_cell_optional(ws, data_row, header_map, "Invoice line net amount", invoice_line_net_amount)
    if is_exempt_from_tax_tax_category(tax_cat):
        # Keep intentional IBT-152 on Exempt (ALIGNED-IBRP-E-05-OM) when already on the sheet.
        existing_rate = cell_value(ws, data_row, header_map, FIELD_TAX_RATE)
        # Formula cells for whitespace-only (`="        "`) must also be preserved.
        existing_s = "" if existing_rate is None else str(existing_rate)
        preserve = existing_s != ""
        _apply_exempt_from_tax_blank_tax_fields(
            ws, header_row, data_row, header_map, preserve_tax_rate=preserve
        )
    set_cell_optional(
        ws, data_row, header_map, FIELD_LINE_ITEM_VAT_AMOUNT, line_item_vat_amount
    )
    set_cell_optional(
        ws, data_row, header_map, "Line item VAT amount", line_item_vat_amount
    )
    set_cell_optional(
        ws, data_row, header_map, FIELD_TOTAL_AMOUNT_INCLUDING_VAT, total_amount_including_vat
    )
    set_cell_optional(
        ws, data_row, header_map, "Total amount including VAT", total_amount_including_vat
    )
    set_cell_optional(ws, data_row, header_map, "Sum of Invoice line net amount", sum_invoice_line_net)
    set_cell_optional(ws, data_row, header_map, "Invoice total amount without tax", invoice_total_without_tax)
    set_cell_optional(ws, data_row, header_map, "Invoice total tax amount", invoice_total_tax)
    set_cell_optional(ws, data_row, header_map, "Invoice total amount with tax", invoice_total_with_tax)
    set_cell_optional(ws, data_row, header_map, "Amount due for payment", amount_due)
    if total_amount_due_profit_margin is None:
        clear_cell_optional(ws, data_row, header_map, FIELD_TOTAL_AMOUNT_DUE_PROFIT_MARGIN)
        clear_cell_optional(ws, data_row, header_map, "Total amount due (profit margin)")
    else:
        set_cell_optional(
            ws, data_row, header_map, FIELD_TOTAL_AMOUNT_DUE_PROFIT_MARGIN, total_amount_due_profit_margin
        )
        set_cell_optional(
            ws, data_row, header_map, "Total amount due (profit margin)", total_amount_due_profit_margin
        )
    if invoice_total_tax_accounting is None:
        set_cell_optional(ws, data_row, header_map, "Invoice total tax amount in tax accounting currency", None)
    else:
        set_cell_optional(
            ws,
            data_row,
            header_map,
            "Invoice total tax amount in tax accounting currency",
            invoice_total_tax_accounting,
        )


def cmd_apply_calculations(args: list[str]) -> None:
    """
    Read numeric inputs from data row, mirror utils/excel/invoiceExcel.ts (calculateInvoiceValues), write calculated columns.
    """
    if len(args) < 4:
        fail("Usage: apply_calculations <filePath> <sheetName> <headerRow> <dataRow> [rowCount]")
    file_path, sheet_name, header_row_s, data_row_s = args[:4]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    row_count = int(args[4]) if len(args) > 4 else 1
    row_count = max(1, min(row_count, 500))

    if not os.path.exists(file_path):
        fail(f"File not found: {file_path}")

    wb = load_workbook(file_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    for i in range(row_count):
        apply_invoice_calculations_to_data_row(ws, header_row, data_row + i)

    wb.save(file_path)
    print(json.dumps({"ok": True, "filePath": os.path.abspath(file_path), "dataRow": data_row, "rowCount": row_count}))


# Document-level amounts stay on line 1 only (same as generateInvoiceFromSubmitRows).
_EXPAND_DOC_LEVEL_ONCE_HEADERS = (
    "Charges on document level",
    "Vat category - charges",
    "Tax exemption reason - charges",
    "Allowances on document level",
    "Vat category - allowances",
    "Tax exemption reason - allowances",
    "Paid amount",
    "Rounding amount",
)
_EXCEL_MAX_ROW = 1_048_576


def _strip_line_hash_suffix(text: str) -> str:
    raw = str(text or "").strip()
    if " #" not in raw:
        return raw
    head, tail = raw.rsplit(" #", 1)
    if tail.isdigit():
        return head
    return raw


def cmd_expand_invoice_lines(args: list[str]) -> None:
    """
    Clone data row 1 into N line-item rows of the same invoice.

    Unique: Invoice line identifier / Item name / Item description.
    Invoice-level totals are scaled across all N lines (doc charges once on line 1).
    Does not call apply_calculations (capped at 500 rows and would undo invoice totals).
    """
    if len(args) < 5:
        fail(
            "Usage: expand_invoice_lines <filePath> <sheetName> <headerRow> "
            "<dataRow> <lineCount>"
        )
    file_path, sheet_name, header_row_s, data_row_s, line_count_s = args[:5]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    line_count = int(line_count_s)
    if line_count < 1:
        fail(f"lineCount must be >= 1, got {line_count}")
    last_row = data_row + line_count - 1
    if last_row > _EXCEL_MAX_ROW:
        fail(
            f"{line_count} lines from row {data_row} exceeds Excel max row "
            f"{_EXCEL_MAX_ROW}"
        )
    if not os.path.exists(file_path):
        fail(f"File not found: {file_path}")

    wb = load_workbook(file_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)

    line_net = read_number(ws, data_row, header_map, "Invoice line net amount")
    line_vat = read_number(
        ws, data_row, header_map, FIELD_LINE_ITEM_VAT_AMOUNT, "Line item VAT amount"
    )
    doc_charges = read_number(ws, data_row, header_map, "Charges on document level")
    doc_allowances = read_number(
        ws, data_row, header_map, "Allowances on document level"
    )
    paid_amount = read_number(ws, data_row, header_map, "Paid amount")
    rounding_amount = read_number(ws, data_row, header_map, "Rounding amount")
    tax_cat = cell_value(ws, data_row, header_map, "Tax Category")
    raw_tax = read_number(
        ws, data_row, header_map, "Tax Rate", "Standard Tax Rate", default=0.0
    )
    tax_rate = effective_tax_rate(tax_cat, raw_tax)
    charge_cat = cell_value(ws, data_row, header_map, FIELD_VAT_CATEGORY_CHARGES)
    allowance_cat = cell_value(ws, data_row, header_map, FIELD_VAT_CATEGORY_ALLOWANCES)
    doc_charge_rate = doc_level_effective_tax_rate(
        charge_cat, line_effective_rate=tax_rate, raw_sheet_rate=raw_tax
    )
    doc_allowance_rate = doc_level_effective_tax_rate(
        allowance_cat, line_effective_rate=tax_rate, raw_sheet_rate=raw_tax
    )
    doc_charge_tax = fix6(doc_charges * (doc_charge_rate / 100.0))
    doc_allowance_tax = fix6(doc_allowances * (doc_allowance_rate / 100.0))
    raw_sum_net = fix6(line_net * line_count)
    raw_sum_vat = fix6(line_vat * line_count)
    raw_without = fix6(raw_sum_net + doc_charges - doc_allowances)
    raw_tax_total = fix6(raw_sum_vat + doc_charge_tax - doc_allowance_tax)
    raw_with = fix6(raw_without + raw_tax_total)
    invoice_totals = {
        "Sum of Invoice line net amount": ceil3(raw_sum_net),
        "Invoice total amount without tax": ceil3(raw_without),
        "Invoice total tax amount": ceil3(raw_tax_total),
        "Invoice total amount with tax": ceil3(raw_with),
        "Amount due for payment": ceil3(fix6(raw_with - paid_amount + rounding_amount)),
    }

    base_name = _strip_line_hash_suffix(
        str(cell_value(ws, data_row, header_map, "Item name") or "Item")
    )
    desc_raw = cell_value(ws, data_row, header_map, "Item description")
    base_desc = (
        _strip_line_hash_suffix(str(desc_raw))
        if desc_raw is not None and str(desc_raw).strip() != ""
        else ""
    )

    for i in range(line_count):
        row_number = data_row + i
        if i > 0:
            _clone_data_row_used_columns(ws, header_row, data_row, row_number)
            for header in _EXPAND_DOC_LEVEL_ONCE_HEADERS:
                clear_cell_optional(ws, row_number, header_map, header)
        line_no = i + 1
        set_cell_optional(
            ws, row_number, header_map, "Invoice line identifier", f"LINE-{line_no:05d}"
        )
        set_cell_optional(
            ws, row_number, header_map, "Item name", f"{base_name} #{line_no}"
        )
        if base_desc:
            set_cell_optional(
                ws,
                row_number,
                header_map,
                "Item description",
                f"{base_desc} #{line_no}",
            )
        for header, value in invoice_totals.items():
            set_cell_optional(ws, row_number, header_map, header, value)
        if (i + 1) % 2_000 == 0 or (i + 1) == line_count:
            print(
                f"  expand_invoice_lines: {i + 1}/{line_count}...",
                file=sys.stderr,
                flush=True,
            )

    print(f"  expand_invoice_lines: saving {file_path}...", file=sys.stderr, flush=True)
    wb.save(file_path)
    wb.close()
    print(
        json.dumps(
            {
                "ok": True,
                "filePath": os.path.abspath(file_path),
                "lineCount": line_count,
                "sumOfInvoiceLineNetAmount": invoice_totals[
                    "Sum of Invoice line net amount"
                ],
                "invoiceTotalAmountWithTax": invoice_totals[
                    "Invoice total amount with tax"
                ],
            }
        )
    )


def cmd_expand_single_item_invoices(args: list[str]) -> None:
    """
    Clone data row 1 into N distinct single-item invoices (unique Invoice Number).
    Line data and 1-line totals stay as on the seed row. No apply_calculations.
    """
    if len(args) < 5:
        fail(
            "Usage: expand_single_item_invoices <filePath> <sheetName> <headerRow> "
            "<dataRow> <invoiceCount>"
        )
    file_path, sheet_name, header_row_s, data_row_s, invoice_count_s = args[:5]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    invoice_count = int(invoice_count_s)
    if invoice_count < 1:
        fail(f"invoiceCount must be >= 1, got {invoice_count}")
    last_row = data_row + invoice_count - 1
    if last_row > _EXCEL_MAX_ROW:
        fail(
            f"{invoice_count} invoices from row {data_row} exceeds Excel max row "
            f"{_EXCEL_MAX_ROW}"
        )
    if not os.path.exists(file_path):
        fail(f"File not found: {file_path}")

    wb = load_workbook(file_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    prefix = str(
        cell_value(ws, data_row, header_map, "Invoice Number") or "INV"
    ).strip() or "INV"
    first_invoice = f"{prefix}-1"
    last_invoice = f"{prefix}-{invoice_count}"

    for i in range(invoice_count):
        row_number = data_row + i
        if i > 0:
            _clone_data_row_used_columns(ws, header_row, data_row, row_number)
        set_cell_optional(
            ws, row_number, header_map, "Invoice Number", f"{prefix}-{i + 1}"
        )
        if (i + 1) % 2_000 == 0 or (i + 1) == invoice_count:
            print(
                f"  expand_single_item_invoices: {i + 1}/{invoice_count}...",
                file=sys.stderr,
                flush=True,
            )

    print(
        f"  expand_single_item_invoices: saving {file_path}...",
        file=sys.stderr,
        flush=True,
    )
    wb.save(file_path)
    wb.close()
    print(
        json.dumps(
            {
                "ok": True,
                "filePath": os.path.abspath(file_path),
                "invoiceCount": invoice_count,
                "firstInvoiceNumber": first_invoice,
                "lastInvoiceNumber": last_invoice,
                "batchPrefix": prefix,
            }
        )
    )


_SS_NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
_REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
_PKG_NS = "{http://schemas.openxmlformats.org/package/2006/relationships}"
_ROW_RE = re.compile(r'<row\b[^>]*\br="(\d+)"[^>]*>.*?</row>', re.DOTALL)
_CELL_RE = re.compile(
    r'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(.*?)</c>)',
    re.DOTALL,
)


def _xml_escape(text: str) -> str:
    return (
        str(text)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def _excel_date_serial(ymd: str) -> int:
    year_s, month_s, day_s = ymd.split("-")
    return (date(int(year_s), int(month_s), int(day_s)) - date(1899, 12, 30)).days


def _col_rank(letters: str) -> int:
    rank = 0
    for ch in letters:
        rank = rank * 26 + (ord(ch) - 64)
    return rank


def _worksheet_part(zf: zipfile.ZipFile, sheet_name: str) -> str:
    workbook = ET.fromstring(zf.read("xl/workbook.xml"))
    rels = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
    rel_id = None
    for sheet in workbook.findall(f"{_SS_NS}sheets/{_SS_NS}sheet"):
        if sheet.get("name") == sheet_name:
            rel_id = sheet.get(f"{_REL_NS}id")
            break
    if not rel_id:
        fail(f"Sheet '{sheet_name}' not found in workbook.xml")
    target = None
    for rel in rels.findall(f"{_PKG_NS}Relationship"):
        if rel.get("Id") == rel_id:
            target = rel.get("Target")
            break
    if not target:
        fail(f"No worksheet target for {sheet_name} ({rel_id})")
    target = target.lstrip("/")
    if not target.startswith("xl/"):
        target = "xl/" + target.lstrip("./")
    return target.replace("\\", "/")


def _shared_string_list(zf: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in zf.namelist():
        return []
    root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
    values: list[str] = []
    for si in root.findall(f"{_SS_NS}si"):
        parts = [node.text or "" for node in si.iter(f"{_SS_NS}t")]
        values.append("".join(parts))
    return values


def _header_column_letters(header_row_xml: str, strings: list[str]) -> dict[str, str]:
    found: dict[str, str] = {}
    for match in _CELL_RE.finditer(header_row_xml):
        col, attrs, inner = match.group(1), match.group(2) or "", match.group(3)
        if inner is None:
            continue
        label = ""
        if 't="s"' in attrs:
            value_match = re.search(r"<v>(\d+)</v>", inner)
            if not value_match:
                continue
            index = int(value_match.group(1))
            if index < len(strings):
                label = strings[index]
        elif "t=\"inlineStr\"" in attrs or "t='inlineStr'" in attrs:
            text_match = re.search(r"<t[^>]*>(.*?)</t>", inner, re.DOTALL)
            label = text_match.group(1) if text_match else ""
        else:
            continue
        key = normalize(label)
        if key and key not in found:
            found[key] = col
    return found


def _shift_row_xml(row_xml: str, src: int, dst: int) -> str:
    if src == dst:
        return row_xml
    row_xml = re.sub(
        rf'(<row\b[^>]*\br="){src}(")',
        rf"\g<1>{dst}\2",
        row_xml,
        count=1,
    )
    return re.sub(
        rf'(\br="[A-Z]+){src}(")',
        rf"\g<1>{dst}\2",
        row_xml,
    )


def _upsert_cell(row_xml: str, col: str, row_num: int, attrs: str, body: str) -> str:
    ref = f"{col}{row_num}"
    pattern = re.compile(
        rf'<c r="{re.escape(ref)}"([^>]*?)(?:/>|>.*?</c>)',
        re.DOTALL,
    )
    match = pattern.search(row_xml)
    style = ""
    if match:
        style_match = re.search(r'\ss="(\d+)"', match.group(1))
        if style_match:
            style = f' s="{style_match.group(1)}"'
    cell = f'<c r="{ref}"{style}{attrs}>{body}</c>'
    if match:
        return row_xml[: match.start()] + cell + row_xml[match.end() :]
    return row_xml.replace("</row>", cell + "</row>", 1)


def _row_has_invoice_value(row_xml: str, invoice_col: str, row_number: int) -> bool:
    """Template placeholder rows have a styled Invoice Number cell and no value."""
    ref = f"{invoice_col}{row_number}"
    match = re.search(
        rf'<c r="{re.escape(ref)}"([^>]*?)(?:/>|>(.*?)</c>)',
        row_xml,
        re.DOTALL,
    )
    if not match or match.group(2) is None:
        return False
    inner = match.group(2)
    return "<v>" in inner or "<t" in inner


def _max_col_letter(row_xml: str) -> str:
    letters = re.findall(r'\br="([A-Z]+)\d+"', row_xml)
    if not letters:
        return "A"
    return max(letters, key=_col_rank)


def _write_sheet_into_xlsx(src_path: str, sheet_part: str, sheet_xml: str, out_path: str) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with zipfile.ZipFile(src_path, "r") as source, zipfile.ZipFile(
        out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=1
    ) as target:
        for info in source.infolist():
            payload = sheet_xml.encode("utf-8") if info.filename == sheet_part else source.read(info.filename)
            target.writestr(info.filename, payload)


def cmd_tile_stored_single_item_block(args: list[str]) -> None:
    """
    Copy-paste data rows from a stored single-item block (usually 10,000).

    Counts below the block use the first rows. Larger counts repeat the block.
    Invoice numbers become {prefix}-1 … {prefix}-N. Issue date and time are
    restamped unless keepDates=1 (used when building the stored block itself).
    """
    if len(args) < 4:
        fail(
            "Usage: tile_stored_single_item_block <storedPath> <outPath> <invoiceCount> "
            "<batchPrefix> [issueDateYmd] [issueTime] [keepDates 0|1]"
        )
    stored_path, out_path, count_s, batch_prefix = args[:4]
    issue_date = args[4].strip() if len(args) > 4 else ""
    issue_time = args[5].strip() if len(args) > 5 else ""
    keep_dates = len(args) > 6 and args[6].strip() == "1"
    invoice_count = int(count_s)
    if invoice_count < 1:
        fail(f"invoiceCount must be >= 1, got {invoice_count}")
    if not os.path.isfile(stored_path):
        fail(f"Stored block not found: {stored_path}")
    data_row = 6
    header_row = 4
    last_row = data_row + invoice_count - 1
    if last_row > _EXCEL_MAX_ROW:
        fail(
            f"{invoice_count} invoices from row {data_row} exceeds Excel max row "
            f"{_EXCEL_MAX_ROW}"
        )

    with zipfile.ZipFile(stored_path, "r") as zf:
        sheet_part = _worksheet_part(zf, "E Invoice")
        strings = _shared_string_list(zf)
        sheet_xml = zf.read(sheet_part).decode("utf-8")

    sheet_data = re.search(r"(<sheetData[^>]*>)(.*?)(</sheetData>)", sheet_xml, re.DOTALL)
    if not sheet_data:
        fail(f"{sheet_part} has no sheetData")

    header_xml = None
    block: list[tuple[int, str]] = []
    prefix_rows: list[str] = []
    for match in _ROW_RE.finditer(sheet_data.group(2)):
        row_number = int(match.group(1))
        row_xml = match.group(0)
        if row_number == header_row:
            header_xml = row_xml
        if row_number < data_row:
            prefix_rows.append(row_xml)
        else:
            block.append((row_number, row_xml))
    if header_xml is None:
        fail(f"Header row {header_row} not found in {sheet_part}")
    if not block:
        fail(f"No data rows at or below row {data_row} in {stored_path}")

    columns = _header_column_letters(header_xml, strings)
    invoice_col = columns.get(normalize("Invoice Number"))
    date_col = columns.get(normalize("Invoice Issue Date"))
    time_col = columns.get(normalize("Invoice Issue Time"))
    if not invoice_col:
        fail("Invoice Number column not found on the stored block")
    if not keep_dates and not date_col:
        fail("Invoice Issue Date column not found on the stored block")
    block = [
        pair
        for pair in block
        if _row_has_invoice_value(pair[1], invoice_col, pair[0])
    ]
    if not block:
        fail(f"No invoice rows found in {stored_path}")

    date_serial = None if keep_dates else str(_excel_date_serial(issue_date))
    escaped_time = None if keep_dates or not issue_time or not time_col else _xml_escape(issue_time)
    block_len = len(block)
    emitted: list[str] = []
    for index in range(invoice_count):
        src_row, src_xml = block[index % block_len]
        dst_row = data_row + index
        row_xml = _shift_row_xml(src_xml, src_row, dst_row)
        row_xml = _upsert_cell(
            row_xml,
            invoice_col,
            dst_row,
            ' t="inlineStr"',
            f'<is><t xml:space="preserve">{_xml_escape(f"{batch_prefix}-{index + 1}")}</t></is>',
        )
        if date_serial is not None and date_col:
            row_xml = _upsert_cell(row_xml, date_col, dst_row, "", f"<v>{date_serial}</v>")
        if escaped_time is not None and time_col:
            row_xml = _upsert_cell(
                row_xml,
                time_col,
                dst_row,
                ' t="inlineStr"',
                f'<is><t xml:space="preserve">{escaped_time}</t></is>',
            )
        emitted.append(row_xml)
        done = index + 1
        if done % 5_000 == 0 or done == invoice_count:
            print(
                f"  tile_stored_single_item_block: {done}/{invoice_count}...",
                file=sys.stderr,
                flush=True,
            )

    new_inner = "".join(prefix_rows) + "".join(emitted)
    new_sheet = sheet_xml[: sheet_data.start(2)] + new_inner + sheet_xml[sheet_data.end(2) :]
    last_col = _max_col_letter(emitted[-1])
    dimension_ref = f"A1:{last_col}{last_row}"
    if re.search(r"<dimension\b[^>]*/>", new_sheet):
        new_sheet = re.sub(
            r"<dimension\b[^>]*/>",
            f'<dimension ref="{dimension_ref}"/>',
            new_sheet,
            count=1,
        )
    elif re.search(r"<dimension\b[^>]*>.*?</dimension>", new_sheet, re.DOTALL):
        new_sheet = re.sub(
            r"<dimension\b[^>]*>.*?</dimension>",
            f'<dimension ref="{dimension_ref}"/>',
            new_sheet,
            count=1,
            flags=re.DOTALL,
        )

    print(
        f"  tile_stored_single_item_block: saving {out_path}...",
        file=sys.stderr,
        flush=True,
    )
    _write_sheet_into_xlsx(stored_path, sheet_part, new_sheet, out_path)
    print(
        json.dumps(
            {
                "ok": True,
                "filePath": os.path.abspath(out_path),
                "invoiceCount": invoice_count,
                "blockRows": block_len,
                "firstInvoiceNumber": f"{batch_prefix}-1",
                "lastInvoiceNumber": f"{batch_prefix}-{invoice_count}",
                "batchPrefix": batch_prefix,
            }
        )
    )


def save_result(wb, output_dir: str, file_name: str, invoice_number: str) -> None:
    os.makedirs(output_dir, exist_ok=True)
    file_path = os.path.abspath(os.path.join(output_dir, file_name))
    wb.save(file_path)
    print(json.dumps({"filePath": file_path, "invoiceNumber": invoice_number}))


def strip_cell_validation(ws, row_number: int, column_number: int) -> None:
    """Remove data-validation rules that cover this cell so arbitrary values can be written."""
    target = f"{get_column_letter(column_number)}{row_number}"

    for dv in list(ws.data_validations.dataValidation):
        kept_ranges = []
        for cell_range in list(dv.ranges.ranges):
            if target not in cell_range:
                kept_ranges.append(str(cell_range))
        if kept_ranges:
            dv.ranges = " ".join(kept_ranges)
        else:
            ws.data_validations.dataValidation.remove(dv)


def strip_column_validation(ws, column_number: int) -> None:
    """Remove list/dropdown data-validation from an entire column.

    Covoro template dropdowns use errorStyle=stop over the whole data column
    (e.g. BM6:BM18 plus BM20:BM1048576). Stripping only the current cell leaves
    the rest of the column as a list, so Excel still refuses values that are not
    in the dedicated master. Invalid dropdown tests must clear the column list
    first, then write the junk label as plain text.
    """
    for dv in list(ws.data_validations.dataValidation):
        kept_ranges = []
        for cell_range in list(dv.ranges.ranges):
            if cell_range.min_col <= column_number <= cell_range.max_col:
                continue
            kept_ranges.append(str(cell_range))
        if kept_ranges:
            dv.ranges = " ".join(kept_ranges)
        else:
            ws.data_validations.dataValidation.remove(dv)


def force_text_cell(ws, row_number: int, column_number: int) -> None:
    strip_column_validation(ws, column_number)
    strip_cell_validation(ws, row_number, column_number)
    cell = ws.cell(row=row_number, column=column_number)
    cell.value = ""
    cell.number_format = "@"


def set_numeric_cell_value(ws, row_number: int, column_number: int, value: float) -> None:
    strip_cell_validation(ws, row_number, column_number)
    cell = ws.cell(row=row_number, column=column_number)
    cell.value = value
    cell.number_format = "0.00"


def set_text_value(ws, row_number: int, column_number: int, value: object) -> None:
    force_text_cell(ws, row_number, column_number)
    text = "" if value is None else str(value)
    cell = ws.cell(row=row_number, column=column_number)
    # Pure whitespace (e.g. 8 spaces) is dropped by Excel/OOXML as a plain string.
    # Store as a text formula so the spaces remain when the workbook is opened/uploaded.
    if text != "" and text.strip() == "":
        escaped = text.replace('"', '""')
        cell.value = f'="{escaped}"'
        cell.number_format = "@"
        return
    cell.value = text
    cell.number_format = "@"


def cmd_patch_invoice_cell(args: list[str]) -> None:
    """
    Patch one cell on an existing workbook (e.g. break a calculated total after generateInvoiceExcel).
    Preserves invoice # and dates. Writes a numeric value; saves in place.
    """
    if len(args) < 6:
        fail(
            "Usage: patch_invoice_cell <filePath> <sheetName> <headerRow> <dataRow> "
            "<fieldNameExact> <value>"
        )
    file_path, sheet_name, header_row_s, data_row_s, field_name, value_s = args[:6]
    if not os.path.isfile(file_path):
        fail(f"File not found: {file_path}")
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    try:
        num = float(str(value_s).strip().replace(",", ""))
    except ValueError:
        fail(f"Invalid numeric value for patch_invoice_cell: {value_s!r}")

    wb = load_workbook(file_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    target_col = resolve_header_column(ws, header_row, field_name)
    set_numeric_cell_value(ws, data_row, target_col, num)
    wb.save(file_path)
    print(json.dumps({"ok": True, "filePath": os.path.abspath(file_path)}))


def cmd_patch_invoice_text_cell(args: list[str]) -> None:
    """
    Patch one text cell on an existing workbook by exact/normalized header.
    Preserves invoice # and dates. Writes text (including blank) and saves in place.
    """
    if len(args) < 6:
        fail(
            "Usage: patch_invoice_text_cell <filePath> <sheetName> <headerRow> <dataRow> "
            "<fieldNameExact> <value>"
        )
    file_path, sheet_name, header_row_s, data_row_s, field_name, value = args[:6]
    if not os.path.isfile(file_path):
        fail(f"File not found: {file_path}")
    header_row = int(header_row_s)
    data_row = int(data_row_s)

    wb = load_workbook(file_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    target_col = resolve_header_column(ws, header_row, field_name)
    strip_column_validation(ws, target_col)
    set_text_value(ws, data_row, target_col, value)
    wb.save(file_path)
    print(json.dumps({"ok": True, "filePath": os.path.abspath(file_path)}))


def cmd_patch_invoice_text_cells_from_file(args: list[str]) -> None:
    """
    Patch many text cells in one load/save.
    JSON file: array of { "header": str, "value": str, "dataRow": int }.
    """
    if len(args) < 4:
        fail(
            "Usage: patch_invoice_text_cells_from_file <filePath> <sheetName> <headerRow> <patchesJsonPath>"
        )
    file_path, sheet_name, header_row_s, patches_json_path = args[:4]
    if not os.path.isfile(file_path):
        fail(f"File not found: {file_path}")
    if not os.path.isfile(patches_json_path):
        fail(f"Patches JSON file not found: {patches_json_path}")
    header_row = int(header_row_s)
    try:
        with open(patches_json_path, encoding="utf-8") as f:
            patches = json.load(f)
    except json.JSONDecodeError as e:
        fail(f"Invalid patches JSON file: {e}")
    if not isinstance(patches, list) or len(patches) == 0:
        fail("Invalid patches JSON: expected non-empty array")

    wb = load_workbook(file_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    stripped_cols: set[int] = set()
    for i, patch in enumerate(patches):
        if not isinstance(patch, dict):
            fail(f"Invalid patch at index {i}: expected object")
        field_name = str(patch.get("header") or "").strip()
        if not field_name:
            fail(f"Invalid patch at index {i}: missing header")
        data_row = int(patch.get("dataRow") or INVOICE_TEMPLATE_DATA_ROW)
        value = "" if patch.get("value") is None else str(patch.get("value"))
        target_col = resolve_header_column(ws, header_row, field_name)
        if target_col not in stripped_cols:
            strip_column_validation(ws, target_col)
            stripped_cols.add(target_col)
        set_text_value(ws, data_row, target_col, value)
    wb.save(file_path)
    print(json.dumps({"ok": True, "filePath": os.path.abspath(file_path), "patched": len(patches)}))


def cmd_read_invoice_text_cell(args: list[str]) -> None:
    """Read one data-row cell by header. Used to verify invalid dropdown values before upload."""
    if len(args) < 5:
        fail(
            "Usage: read_invoice_text_cell <filePath> <sheetName> <headerRow> <dataRow> "
            "<fieldNameExact>"
        )
    file_path, sheet_name, header_row_s, data_row_s, field_name = args[:5]
    if not os.path.isfile(file_path):
        fail(f"File not found: {file_path}")
    header_row = int(header_row_s)
    data_row = int(data_row_s)

    wb = load_workbook(file_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    target_col = resolve_header_column(ws, header_row, field_name)
    cell = ws.cell(row=data_row, column=target_col)
    value = "" if cell.value is None else str(cell.value)
    dropdown_present = False
    for dv in ws.data_validations.dataValidation:
        for cell_range in list(dv.ranges.ranges):
            if cell_range.min_col <= target_col <= cell_range.max_col:
                dropdown_present = True
                break
        if dropdown_present:
            break
    wb.close()
    print(
        json.dumps(
            {
                "ok": True,
                "value": value,
                "dropdownPresent": dropdown_present,
            }
        )
    )


def cmd_update_field(args: list[str]) -> None:
    if len(args) < 6:
        fail("Usage: update_field <templatePath> <sheetName> <headerRow> <dataRow> <fieldName> <length>")
    template_path, sheet_name, header_row_s, data_row_s, field_name, length_s = args[:6]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    length = int(length_s)

    wb = load_workbook(template_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    date_col = get_col(header_map, "Invoice Issue Date")
    invoice_col = get_col(header_map, "Invoice Number")
    target_col = resolve_header_column(ws, header_row, field_name)
    invoice_number = write_common(ws, data_row, date_col, invoice_col)

    if length == 0:
        set_text_value(ws, data_row, target_col, "")
    elif length == -1:
        set_text_value(ws, data_row, target_col, " ")
    elif length == -2:
        # >5 spaces — short whitespace often collapses visually / in parsers.
        set_text_value(ws, data_row, target_col, "        ")
    else:
        set_text_value(ws, data_row, target_col, random_string(length))

    _maybe_apply_parallel_worker_identity_row(
        ws, header_row, data_row, skip_if_field=field_name
    )
    save_result(wb, resolve_write_row_output_dir(), f"{invoice_number}.xlsx", invoice_number)


def cmd_update_number_field(args: list[str]) -> None:
    if len(args) < 6:
        fail("Usage: update_number_field <templatePath> <sheetName> <headerRow> <dataRow> <fieldName> <value>")
    template_path, sheet_name, header_row_s, data_row_s, field_name, value = args[:6]
    header_row = int(header_row_s)
    data_row = int(data_row_s)

    wb = load_workbook(template_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    date_col = get_col(header_map, "Invoice Issue Date")
    invoice_col = get_col(header_map, "Invoice Number")
    target_col = resolve_header_column(ws, header_row, field_name)
    invoice_number = write_common(ws, data_row, date_col, invoice_col)
    set_text_value(ws, data_row, target_col, value)
    _maybe_apply_parallel_worker_identity_row(
        ws, header_row, data_row, skip_if_field=field_name
    )
    save_result(wb, resolve_write_row_output_dir(), f"{invoice_number}.xlsx", invoice_number)


def cmd_update_field_with_invoice(args: list[str]) -> None:
    if len(args) < 6:
        fail("Usage: update_field_with_invoice <templatePath> <sheetName> <headerRow> <dataRow> <fieldName> <length>")
    template_path, sheet_name, header_row_s, data_row_s, field_name, length_s = args[:6]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    length = int(length_s)

    wb = load_workbook(template_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    date_col = get_col(header_map, "Invoice Issue Date")
    invoice_col = get_col(header_map, "Invoice Number")
    target_col = resolve_header_column(ws, header_row, field_name)
    invoice_number = write_common(ws, data_row, date_col, invoice_col)
    set_text_value(ws, data_row, target_col, random_string(length))
    _maybe_apply_parallel_worker_identity_row(
        ws, header_row, data_row, skip_if_field=field_name
    )
    save_result(wb, resolve_write_row_output_dir(), f"{invoice_number}.xlsx", invoice_number)


def cmd_update_issue_date(args: list[str]) -> None:
    if len(args) < 8:
        fail(
            "Usage: update_issue_date <templatePath> <sheetName> <headerRow> <dataRow> "
            "<invoiceNumber> <valueType> <value> <numberFormat>"
        )
    (
        template_path,
        sheet_name,
        header_row_s,
        data_row_s,
        invoice_number,
        value_type,
        raw_value,
        number_format,
    ) = args[:8]
    header_row = int(header_row_s)
    data_row = int(data_row_s)

    wb = load_workbook(template_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    date_col = get_col(header_map, "Invoice Issue Date")
    invoice_col = get_col(header_map, "Invoice Number")

    ws.cell(row=data_row, column=invoice_col).value = invoice_number

    normalized_type = value_type.strip().lower()
    if normalized_type == "date":
        # Accept ISO values from TS (e.g. 2026-03-27T00:00:00.000Z).
        parsed = datetime.fromisoformat(raw_value.replace("Z", "+00:00"))
        ws.cell(row=data_row, column=date_col).value = datetime(parsed.year, parsed.month, parsed.day)
    elif normalized_type == "number":
        ws.cell(row=data_row, column=date_col).value = to_number(raw_value, 0.0)
    else:
        stripped = str(raw_value).strip() if raw_value is not None else ""
        ws.cell(row=data_row, column=date_col).value = (
            None if stripped == "" else raw_value
        )

    ws.cell(row=data_row, column=date_col).number_format = number_format
    _maybe_apply_parallel_worker_identity_row(ws, header_row, data_row)
    save_result(
        wb,
        resolve_write_row_output_dir(),
        _safe_invoice_workbook_filename(invoice_number),
        invoice_number,
    )


def _set_by_header_name(ws, header_row: int, data_row: int, header_name: str, value: object) -> None:
    # Prefer exact text match; fall back to case-insensitive. Duplicate Title Case headers
    # (Scheme Identifier / Custom 1/2) use request-key casing: sentence/lower → first, Title Case → last.
    target_exact = str(header_name).strip()
    target_lower = target_exact.lower()
    exact, lower, _last = _header_lookup(ws, header_row)
    exact_cols = list(exact.get(target_exact, []))
    ci_cols = list(lower.get(target_lower, []))

    cols = exact_cols or ci_cols
    if not cols:
        return
    col = _pick_duplicate_header_column(target_exact, cols)
    # For text/dropdown columns (including explicit blanks), remove data-validation and write as text.
    # This guarantees fields like "Payment means type code" are truly cleared when value is "".
    if isinstance(value, str):
        set_text_value(ws, data_row, col, value)
        return
    ws.cell(row=data_row, column=col).value = value


def cmd_write_row_json(args: list[str]) -> None:
    if len(args) < 11:
        fail(
            "Usage: write_row_json <templatePath> <sheetName> <headerRow> <dataRow> <invoiceNumber> "
            "<issueDateIso> <issueDateFormat> <fileName> <clearRow(0|1)> <rowJsonBase64> <strictHeaders(0|1)>"
        )
    (
        template_path,
        sheet_name,
        header_row_s,
        data_row_s,
        invoice_number,
        issue_date_iso,
        issue_date_format,
        file_name,
        clear_row_s,
        row_json_base64,
        strict_headers_s,
    ) = args[:11]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    clear_row = clear_row_s == "1"
    strict_headers = strict_headers_s == "1"

    wb = load_workbook(template_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    date_col = get_col(header_map, "Invoice Issue Date")
    invoice_col = get_col(header_map, "Invoice Number")

    if clear_row:
        if data_row != INVOICE_TEMPLATE_DATA_ROW:
            fail(
                "write_row_json with clear_row=1 is submit-only: "
                f"data_row must be {INVOICE_TEMPLATE_DATA_ROW}, got {data_row}"
            )
        for col in range(1, INVOICE_SUBMIT_CLEAR_LAST_COL + 1):
            c = ws.cell(row=data_row, column=col)
            c.value = None
            c.number_format = "General"

    ws.cell(row=data_row, column=invoice_col).value = invoice_number
    parsed_date = datetime.fromisoformat(issue_date_iso.replace("Z", "+00:00"))
    ws.cell(row=data_row, column=date_col).value = datetime(parsed_date.year, parsed_date.month, parsed_date.day)
    ws.cell(row=data_row, column=date_col).number_format = issue_date_format
    # Submit clears the template row, so stamp issue time here. Formula/field
    # merges (clear_row=0) keep whatever the payload or template already has.
    issue_time = current_invoice_issue_time() if clear_row else ""

    try:
        row_json = base64.b64decode(row_json_base64.encode("utf-8")).decode("utf-8")
        values = json.loads(row_json)
    except json.JSONDecodeError:
        fail("Invalid rowJson: expected valid JSON object")
    if not isinstance(values, dict):
        fail("Invalid rowJson: expected JSON object")

    for key, value in values.items():
        # JSON null: do not write this column (submit row was cleared; avoids forcing '' on optional fields).
        if value is None:
            continue
        # Internal markers (e.g. __preserveExemptTaxRate) are not template columns.
        if str(key).startswith("__"):
            continue
        _set_by_header_name(ws, header_row, data_row, str(key), value)
        if strict_headers and not _header_exists(ws, header_row, str(key)):
            fail(f"Column not found: {key}")

    tax_after_write = cell_value(ws, data_row, header_map, FIELD_TAX_CATEGORY)
    if is_exempt_from_tax_tax_category(tax_after_write):
        _apply_exempt_from_tax_blank_tax_fields(
            ws,
            header_row,
            data_row,
            header_map,
            preserve_tax_rate=_payload_preserves_exempt_tax_rate(values),
        )

    if clear_row:
        _stamp_invoice_issue_time(ws, header_row, data_row, issue_time)

    _maybe_apply_parallel_worker_identity_row(ws, header_row, data_row)
    save_result(wb, resolve_write_row_output_dir(), file_name, invoice_number)


def cmd_write_rows_json(args: list[str]) -> None:
    """
    Like `write_row_json` but writes multiple consecutive rows (data_row..data_row+n-1) in one save.
    Intended for **multi-line submit invoices** where one invoice number groups several line items.

    Usage:
      write_rows_json <templatePath> <sheetName> <headerRow> <dataRow> <invoiceNumber>
        <issueDateIso> <issueDateFormat> <fileName> <clearRow(0|1)> <rowsJsonBase64> <strictHeaders(0|1)>
    where rowsJsonBase64 decodes to a JSON array of objects (one object per row).
    """
    if len(args) < 11:
        fail(
            "Usage: write_rows_json <templatePath> <sheetName> <headerRow> <dataRow> <invoiceNumber> "
            "<issueDateIso> <issueDateFormat> <fileName> <clearRow(0|1)> <rowsJsonBase64> <strictHeaders(0|1)>"
        )
    (
        template_path,
        sheet_name,
        header_row_s,
        data_row_s,
        invoice_number,
        issue_date_iso,
        issue_date_format,
        file_name,
        clear_row_s,
        rows_json_base64,
        strict_headers_s,
    ) = args[:11]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    clear_row = clear_row_s == "1"
    strict_headers = strict_headers_s == "1"

    wb = load_workbook(template_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    date_col = get_col(header_map, "Invoice Issue Date")
    invoice_col = get_col(header_map, "Invoice Number")

    try:
        rows_json = base64.b64decode(rows_json_base64.encode("utf-8")).decode("utf-8")
        rows_values = json.loads(rows_json)
    except json.JSONDecodeError:
        fail("Invalid rowsJson: expected valid JSON array")
    if not isinstance(rows_values, list) or len(rows_values) == 0:
        fail("Invalid rowsJson: expected non-empty JSON array")

    parsed_date = datetime.fromisoformat(issue_date_iso.replace("Z", "+00:00"))
    issue_date = datetime(parsed_date.year, parsed_date.month, parsed_date.day)
    # One clock time for every line of the same invoice.
    issue_time = current_invoice_issue_time() if clear_row else ""

    for i, values in enumerate(rows_values):
        if not isinstance(values, dict):
            fail(f"Invalid rowsJson: expected object at index {i}")
        row_number = data_row + i

        # For multi-line invoices, the template's row-6 formatting/validations should be cloned down,
        # otherwise later line rows may miss data validation / formats and the app parser can behave differently.
        if i > 0:
            _clone_data_row_used_columns(ws, header_row, data_row, row_number)

        if clear_row:
            if data_row != INVOICE_TEMPLATE_DATA_ROW:
                fail(
                    "write_rows_json with clear_row=1 is submit-only: "
                    f"data_row must be {INVOICE_TEMPLATE_DATA_ROW}, got {data_row}"
                )
            for col in range(1, INVOICE_SUBMIT_CLEAR_LAST_COL + 1):
                c = ws.cell(row=row_number, column=col)
                c.value = None
                c.number_format = "General"

        ws.cell(row=row_number, column=invoice_col).value = invoice_number
        ws.cell(row=row_number, column=date_col).value = issue_date
        ws.cell(row=row_number, column=date_col).number_format = issue_date_format

        for key, value in values.items():
            if value is None:
                continue
            if str(key).startswith("__"):
                continue
            _set_by_header_name(ws, header_row, row_number, str(key), value)
            if strict_headers and not _header_exists(ws, header_row, str(key)):
                fail(f"Column not found: {key}")

        tax_after_write = cell_value(ws, row_number, header_map, FIELD_TAX_CATEGORY)
        if is_exempt_from_tax_tax_category(tax_after_write):
            _apply_exempt_from_tax_blank_tax_fields(
                ws,
                header_row,
                row_number,
                header_map,
                preserve_tax_rate=_payload_preserves_exempt_tax_rate(values),
            )
        if clear_row:
            _stamp_invoice_issue_time(ws, header_row, row_number, issue_time)

    # IMPORTANT:
    # Do NOT apply `apply_invoice_calculations_to_data_row` here. Multi-line submit cases can include
    # invoice-level totals computed across *all* lines; applying per-row math would overwrite those
    # totals with single-line values and break the intended submit flow.

    if not _parallel_worker_identity_disabled():
        wi = _parallel_worker_index()
        for i in range(len(rows_values)):
            _apply_parallel_worker_identity_to_row(ws, header_row, data_row + i, wi)

    save_result(wb, resolve_write_row_output_dir(), file_name, invoice_number)


def cmd_write_rows_json_from_file(args: list[str]) -> None:
    """
    Same as `write_rows_json` but reads the rows array from a UTF-8 JSON file to avoid
    Windows command-line length limits.

    Usage:
      write_rows_json_from_file <templatePath> <sheetName> <headerRow> <dataRow> <invoiceNumber>
        <issueDateIso> <issueDateFormat> <fileName> <clearRow(0|1)> <rowsJsonPath> <strictHeaders(0|1)>
    where rowsJsonPath contains a JSON array of objects (one object per row).
    """
    if len(args) < 11:
        fail(
            "Usage: write_rows_json_from_file <templatePath> <sheetName> <headerRow> <dataRow> <invoiceNumber> "
            "<issueDateIso> <issueDateFormat> <fileName> <clearRow(0|1)> <rowsJsonPath> <strictHeaders(0|1)>"
        )
    (
        template_path,
        sheet_name,
        header_row_s,
        data_row_s,
        invoice_number,
        issue_date_iso,
        issue_date_format,
        file_name,
        clear_row_s,
        rows_json_path,
        strict_headers_s,
    ) = args[:11]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    clear_row = clear_row_s == "1"
    strict_headers = strict_headers_s == "1"

    if not os.path.isfile(rows_json_path):
        fail(f"Rows JSON file not found: {rows_json_path}")
    try:
        with open(rows_json_path, encoding="utf-8") as f:
            rows_values = json.load(f)
    except json.JSONDecodeError as e:
        fail(f"Invalid rows JSON file: {e}")

    # Reuse the existing implementation by packaging into the same argv shape
    # (keep logic in one place).
    # Note: cmd_write_rows_json expects base64 for the rows payload.
    rows_json_base64 = base64.b64encode(json.dumps(rows_values).encode("utf-8")).decode("utf-8")
    cmd_write_rows_json(
        [
            template_path,
            sheet_name,
            str(header_row),
            str(data_row),
            invoice_number,
            issue_date_iso,
            issue_date_format,
            file_name,
            "1" if clear_row else "0",
            rows_json_base64,
            "1" if strict_headers else "0",
        ]
    )


def _parse_optional_bool_cli_arg(raw: str | None, *, default: bool) -> bool:
    """Optional trailing CLI flag: 1/true/yes vs 0/false/no; missing or unknown → default."""
    if raw is None:
        return default
    s = str(raw).strip().lower()
    if s in ("0", "false", "no", "off"):
        return False
    if s in ("1", "true", "yes", "on"):
        return True
    return default


def _line_exemption_text_for_code(code: str) -> str:
    c = str(code or "").strip()
    if normalize(c).startswith("zero-rated"):
        return c
    return EXEMPTION_REASON_TEXT_EXEMPT_OMAN


def _apply_exempt_line_tax_exemption_reason(
    ws, header_row: int, row_number: int, reason_code: str
) -> None:
    """IBG-30: exempt/zero-rated line requires **Tax exemption reason code** and **text**."""
    reason = str(reason_code or "").strip() or EXEMPTION_REASON_QUALIFYING_FINANCIAL_SERVICES
    _set_by_header_name(ws, header_row, row_number, FIELD_TAX_EXEMPTION_REASON_CODE, reason)
    _set_by_header_name(
        ws,
        header_row,
        row_number,
        FIELD_TAX_EXEMPTION_REASON_TEXT,
        _line_exemption_text_for_code(reason),
    )


def _clear_line_tax_exemption_reason(ws, header_row: int, row_number: int) -> None:
    _set_by_header_name(ws, header_row, row_number, FIELD_TAX_EXEMPTION_REASON_CODE, "")
    _set_by_header_name(ws, header_row, row_number, FIELD_TAX_EXEMPTION_REASON_TEXT, "")


def _is_zero_rated_exemption_reason(reason: object) -> bool:
    """Oman Masters Zero-rated labels (VATZR-OM-*) — case-insensitive, including casing batches."""
    return normalize(reason).startswith("zero-rated")


def _apply_exempt_document_charges_row(
    ws, header_row: int, row_number: int, reason: str
) -> None:
    """
    Document + line setup for exemption-reason dropdown batches.
    Exempt (VATEX) reasons → Exempt from tax; Zero-rated (VATZR) reasons → Zero rated.
    """
    reason_s = str(reason or "").strip()
    is_zero = _is_zero_rated_exemption_reason(reason_s)
    line_cat = ZERO_RATED_TAX_CATEGORY if is_zero else EXEMPT_FROM_TAX_TAX_CATEGORY
    line_rate = "0" if is_zero else ""
    set_text_value(
        ws, row_number, resolve_header_column(ws, header_row, FIELD_TAX_CATEGORY), line_cat
    )
    set_text_value(
        ws, row_number, resolve_header_column(ws, header_row, FIELD_TAX_RATE), line_rate
    )
    if not is_zero:
        _apply_exempt_or_not_subject_line_dropdown_invoice_defaults(ws, header_row, row_number)
    _set_by_header_name(ws, header_row, row_number, FIELD_VAT_CATEGORY_CHARGES, line_cat)
    _set_by_header_name(ws, header_row, row_number, FIELD_VAT_CATEGORY_ALLOWANCES, line_cat)
    _set_by_header_name(ws, header_row, row_number, FIELD_TAX_EXEMPTION_REASON_CHARGES, reason_s)
    _set_by_header_name(ws, header_row, row_number, FIELD_TAX_EXEMPTION_REASON_ALLOWANCES, reason_s)
    _apply_exempt_line_tax_exemption_reason(ws, header_row, row_number, reason_s)


def _apply_exempt_or_not_subject_line_dropdown_invoice_defaults(
    ws, header_row: int, row_number: int
) -> None:
    """
    Dropdown rows with line **Exempt from tax** or **Not subject to tax** only: use
    **Invoice out of scope of tax** (Commercial invoice / Credit note cannot contain only those categories).
    """
    set_text_value(
        ws,
        row_number,
        resolve_header_column(ws, header_row, FIELD_INVOICE_TYPE_CODE),
        INVOICE_TYPE_CODE_OUT_OF_SCOPE_OF_TAX,
    )
    _set_by_header_name(ws, header_row, row_number, FIELD_CREDIT_NOTE_REASON_CODE, "")
    _set_by_header_name(
        ws,
        header_row,
        row_number,
        FIELD_PAYMENT_MEANS_TYPE_CODE,
        PAYMENT_MEANS_TYPE_CODE_INSTRUMENT_NOT_DEFINED,
    )
    for hdr in PAYMENT_FIELDS_CLEARED_FOR_CREDIT_NOTE_DROPDOWN:
        if hdr == FIELD_PAYMENT_MEANS_TYPE_CODE:
            continue
        _set_by_header_name(ws, header_row, row_number, hdr, "")


def _line_tax_for_document_vat_category(doc_vat: str) -> tuple[str, str]:
    """Map document VAT category batch value → line Tax Category + Tax Rate."""
    v = str(doc_vat or "").strip()
    if normalize(v) == normalize(ZERO_RATED_TAX_CATEGORY):
        return ZERO_RATED_TAX_CATEGORY, "0"
    if normalize(v) == normalize(EXEMPT_FROM_TAX_TAX_CATEGORY):
        return EXEMPT_FROM_TAX_TAX_CATEGORY, ""
    if normalize(v) == normalize(NOT_SUBJECT_TO_VAT_TAX_CATEGORY):
        return NOT_SUBJECT_TO_VAT_TAX_CATEGORY, ""
    return STANDARD_TAX_CATEGORY, TAX_RATE_SHEET_DISPLAY_VALUE


def _apply_document_charges_allowances_dropdown_row(
    ws,
    header_row: int,
    row_number: int,
    field_name: str,
    batched_value: object,
) -> None:
    """Positive dropdown master: document amounts + line tax aligned with batched document VAT / reason."""
    fn = str(field_name).strip()
    _set_by_header_name(
        ws, header_row, row_number, FIELD_CHARGES_ON_DOCUMENT_LEVEL, DOCUMENT_CHARGES_SAMPLE_AMOUNT
    )
    _set_by_header_name(
        ws,
        header_row,
        row_number,
        FIELD_ALLOWANCES_ON_DOCUMENT_LEVEL,
        DOCUMENT_ALLOWANCES_SAMPLE_AMOUNT,
    )
    _set_by_header_name(ws, header_row, row_number, FIELD_TYPE_OF_GOODS_OR_SERVICES_SUBJECT_TO_RCM, "")

    if fn in (FIELD_VAT_CATEGORY_CHARGES, FIELD_VAT_CATEGORY_ALLOWANCES):
        doc_vat = str(batched_value if batched_value is not None else "").strip()
        line_cat, line_rate = _line_tax_for_document_vat_category(doc_vat)
        set_text_value(ws, row_number, resolve_header_column(ws, header_row, FIELD_TAX_CATEGORY), line_cat)
        set_text_value(ws, row_number, resolve_header_column(ws, header_row, FIELD_TAX_RATE), line_rate)
        _set_by_header_name(ws, header_row, row_number, FIELD_VAT_CATEGORY_CHARGES, doc_vat)
        _set_by_header_name(ws, header_row, row_number, FIELD_VAT_CATEGORY_ALLOWANCES, doc_vat)
        if normalize(doc_vat) == normalize(EXEMPT_FROM_TAX_TAX_CATEGORY):
            _apply_exempt_or_not_subject_line_dropdown_invoice_defaults(ws, header_row, row_number)
            _set_by_header_name(
                ws,
                header_row,
                row_number,
                FIELD_TAX_EXEMPTION_REASON_CHARGES,
                EXEMPTION_REASON_QUALIFYING_FINANCIAL_SERVICES,
            )
            _set_by_header_name(
                ws,
                header_row,
                row_number,
                FIELD_TAX_EXEMPTION_REASON_ALLOWANCES,
                EXEMPTION_REASON_QUALIFYING_FINANCIAL_SERVICES,
            )
            _apply_exempt_line_tax_exemption_reason(
                ws, header_row, row_number, EXEMPTION_REASON_QUALIFYING_FINANCIAL_SERVICES
            )
        elif normalize(doc_vat) == normalize(ZERO_RATED_TAX_CATEGORY):
            _set_by_header_name(
                ws,
                header_row,
                row_number,
                FIELD_TAX_EXEMPTION_REASON_CHARGES,
                EXEMPTION_REASON_ZERO_RATED_QUALIFYING_FOOD,
            )
            _set_by_header_name(
                ws,
                header_row,
                row_number,
                FIELD_TAX_EXEMPTION_REASON_ALLOWANCES,
                EXEMPTION_REASON_ZERO_RATED_QUALIFYING_FOOD,
            )
            _apply_exempt_line_tax_exemption_reason(
                ws, header_row, row_number, EXEMPTION_REASON_ZERO_RATED_QUALIFYING_FOOD
            )
        elif normalize(doc_vat) == normalize(NOT_SUBJECT_TO_VAT_TAX_CATEGORY):
            _apply_exempt_or_not_subject_line_dropdown_invoice_defaults(ws, header_row, row_number)
            _set_by_header_name(ws, header_row, row_number, FIELD_TAX_EXEMPTION_REASON_CHARGES, "")
            _set_by_header_name(ws, header_row, row_number, FIELD_TAX_EXEMPTION_REASON_ALLOWANCES, "")
            _clear_line_tax_exemption_reason(ws, header_row, row_number)
        else:
            _set_by_header_name(ws, header_row, row_number, FIELD_TAX_EXEMPTION_REASON_CHARGES, "")
            _set_by_header_name(ws, header_row, row_number, FIELD_TAX_EXEMPTION_REASON_ALLOWANCES, "")
            _clear_line_tax_exemption_reason(ws, header_row, row_number)
        return

    if fn == FIELD_TAX_EXEMPTION_REASON_CODE:
        reason = str(batched_value if batched_value is not None else "").strip()
        _apply_exempt_document_charges_row(ws, header_row, row_number, reason)
        return

    if fn in (FIELD_TAX_EXEMPTION_REASON_CHARGES, FIELD_TAX_EXEMPTION_REASON_ALLOWANCES):
        reason = str(batched_value if batched_value is not None else "").strip()
        _apply_exempt_document_charges_row(ws, header_row, row_number, reason)


def _parallel_worker_skip_headers_for_dropdown_field(field_name: str) -> frozenset[str] | None:
    fn = str(field_name).strip()
    if fn in _PARALLEL_IDENTITY_FIELD_NAMES:
        return frozenset([fn])
    return None


def _run_write_dropdown_batch(
    template_path: str,
    sheet_name: str,
    header_row: int,
    data_row: int,
    field_name: str,
    values: list,
    file_name: str,
    *,
    clear_item_type_for_rcm: bool = True,
    clear_rcm_for_item_type: bool = True,
) -> None:
    if not isinstance(values, list) or len(values) == 0:
        fail("Dropdown batch: expected non-empty JSON array")

    wb = load_workbook(template_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    date_col = get_col(header_map, "Invoice Issue Date")
    invoice_col = get_col(header_map, "Invoice Number")
    target_col = resolve_header_column(ws, header_row, field_name)
    # Valid master labels are the same strings as the template dropdown
    # (e.g. Masters!AH for Invoiced Quantity Unit Of Measure Code). Keep the
    # list so Excel accepts a value the user could pick. Invalid junk values
    # use a different writer path that strips validation.

    seed = int(time.time() * 1000)
    apply_credit_note_preceding_rule = (
        str(field_name).strip() == FIELD_CREDIT_NOTE_REASON_CODE
    )
    preceding_invoice_ref_col = None
    preceding_invoice_issue_date_col = None
    invoice_type_col = None
    tax_cat_col_for_credit_note = None
    tax_rate_col_for_credit_note = None
    if apply_credit_note_preceding_rule:
        preceding_invoice_ref_col = resolve_header_column(
            ws, header_row, FIELD_PRECEDING_INVOICE_REFERENCE
        )
        preceding_invoice_issue_date_col = resolve_header_column(
            ws, header_row, FIELD_PRECEDING_INVOICE_ISSUE_DATE
        )
        invoice_type_col = resolve_header_column(ws, header_row, FIELD_INVOICE_TYPE_CODE)
        tax_cat_col_for_credit_note = resolve_header_column(ws, header_row, FIELD_TAX_CATEGORY)
        tax_rate_col_for_credit_note = resolve_header_column(ws, header_row, FIELD_TAX_RATE)

    for i, value in enumerate(values):
        row_number = data_row + i
        if i > 0:
            _clone_data_row_used_columns(ws, header_row, data_row, row_number)

        ws.cell(row=row_number, column=invoice_col).value = f"INV-{seed}-{i}"
        ws.cell(row=row_number, column=date_col).value = today_offset_date()
        ws.cell(row=row_number, column=date_col).number_format = "yyyy-mm-dd"
        cell = ws.cell(row=row_number, column=target_col)
        cell.number_format = "@"
        cell.value = "" if value is None else str(value)
        # IBR-172-OM: exchange rate must be absent when invoice currency is OMR / Rial Omani.
        # IBR-004-OM: exchange rate required when invoice currency is not OMR.
        if normalize(str(field_name)) == normalize("Invoice Currency Code"):
            if is_oman_home_currency(value):
                clear_cell_optional(ws, row_number, header_map, "Currency Exchange Rate")
            else:
                fx = _read_data_row_text(
                    ws, row_number, header_map, "Currency Exchange Rate"
                )
                if not fx:
                    _set_by_header_name(
                        ws, header_row, row_number, "Currency Exchange Rate", "0.385"
                    )
        # Oman: Source Currency is mandatory — fill OMR unless this batch is testing that field.
        if normalize(str(field_name)) != normalize("Source Currency Code"):
            _set_by_header_name(ws, header_row, row_number, "Source Currency Code", "OMR")
        if normalize(str(field_name)) != normalize("Invoice Currency Code"):
            # Keep currency coherent when template seed left invoice currency blank.
            cur = _read_data_row_text(ws, row_number, header_map, "Invoice Currency Code")
            if not cur:
                _set_by_header_name(ws, header_row, row_number, "Invoice Currency Code", "OMR")
        if str(field_name).strip() in (
            FIELD_VAT_CATEGORY_CHARGES,
            FIELD_VAT_CATEGORY_ALLOWANCES,
            FIELD_TAX_EXEMPTION_REASON_CHARGES,
            FIELD_TAX_EXEMPTION_REASON_ALLOWANCES,
            FIELD_TAX_EXEMPTION_REASON_CODE,
        ):
            _apply_document_charges_allowances_dropdown_row(
                ws, header_row, row_number, field_name, value
            )
        if apply_credit_note_preceding_rule:
            # For credit-note-reason dropdown master uploads, validate against both invoice types:
            # even rows -> Credit note, odd rows -> Credit note related to goods or services.
            invoice_type_value = (
                INVOICE_TYPE_CODE_CREDIT_NOTE
                if i % 2 == 0
                else INVOICE_TYPE_CODE_CREDIT_NOTE_RELATED
            )
            set_text_value(ws, row_number, invoice_type_col, invoice_type_value)
            # For this dropdown only, clear document-level allowance/charge and payment blocks.
            for hdr in DOCUMENT_LEVEL_CLEARED_FOR_VAT_REVERSE_CHARGE:
                _set_by_header_name(ws, header_row, row_number, hdr, "")
            for hdr in PAYMENT_FIELDS_CLEARED_FOR_CREDIT_NOTE_DROPDOWN:
                _set_by_header_name(ws, header_row, row_number, hdr, "")
            if invoice_type_value == INVOICE_TYPE_CODE_CREDIT_NOTE_RELATED:
                set_text_value(ws, row_number, tax_cat_col_for_credit_note, ZERO_RATED_TAX_CATEGORY)
                set_text_value(ws, row_number, tax_rate_col_for_credit_note, "0")
                _apply_exempt_line_tax_exemption_reason(
                    ws, header_row, row_number, EXEMPTION_REASON_ZERO_RATED_QUALIFYING_FOOD
                )

            reason = str(value if value is not None else "").strip()
            is_volume_discount = (
                normalize(reason) == normalize(CREDIT_NOTE_REASON_CODE_VOLUME_DISCOUNT)
            )
            if reason != "" and not is_volume_discount:
                set_text_value(ws, row_number, preceding_invoice_ref_col, "INV-01")
                today = datetime.now()
                ws.cell(
                    row=row_number, column=preceding_invoice_issue_date_col
                ).value = datetime(today.year, today.month, today.day)
                ws.cell(
                    row=row_number, column=preceding_invoice_issue_date_col
                ).number_format = "yyyy-mm-dd"
            else:
                set_text_value(ws, row_number, preceding_invoice_ref_col, "")
                set_text_value(ws, row_number, preceding_invoice_issue_date_col, "")

    for i in range(len(values)):
        apply_invoice_calculations_to_data_row(ws, header_row, data_row + i)

    if not _parallel_worker_identity_disabled():
        wi = _parallel_worker_index()
        skip = _parallel_worker_skip_headers_for_dropdown_field(field_name)
        for i in range(len(values)):
            _apply_parallel_worker_identity_to_row(
                ws, header_row, data_row + i, wi, skip_headers=skip
            )

    # Cross-clear optional fields (unset via clear_cell_optional, never '') so template leftovers
    # do not trigger RCM+Item Type combination rules during single-column master uploads.
    fn = str(field_name).strip()
    if clear_item_type_for_rcm and fn == FIELD_TYPE_OF_GOODS_OR_SERVICES_SUBJECT_TO_RCM:
        for i in range(len(values)):
            clear_cell_optional(ws, data_row + i, header_map, FIELD_ITEM_TYPE)
    if clear_rcm_for_item_type and fn == FIELD_ITEM_TYPE:
        for i in range(len(values)):
            clear_cell_optional(
                ws,
                data_row + i,
                header_map,
                FIELD_TYPE_OF_GOODS_OR_SERVICES_SUBJECT_TO_RCM,
            )

    save_result(wb, resolve_write_row_output_dir(), file_name, f"INV-{seed}-0")


def cmd_write_dropdown_batch(args: list[str]) -> None:
    if len(args) < 7:
        fail(
            "Usage: write_dropdown_batch <templatePath> <sheetName> <headerRow> <dataRow> "
            "<fieldName> <valuesBase64> <fileName> [clearItemTypeForRcm=1] [clearRcmForItemType=1]"
        )
    template_path, sheet_name, header_row_s, data_row_s, field_name, values_b64, file_name = args[:7]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    clear_item_type_for_rcm = _parse_optional_bool_cli_arg(
        args[7] if len(args) > 7 else None, default=True
    )
    clear_rcm_for_item_type = _parse_optional_bool_cli_arg(
        args[8] if len(args) > 8 else None, default=True
    )

    try:
        values_json = base64.b64decode(values_b64.encode("utf-8")).decode("utf-8")
        values = json.loads(values_json)
    except Exception:
        fail("Invalid valuesBase64: expected base64 JSON array")

    _run_write_dropdown_batch(
        template_path,
        sheet_name,
        header_row,
        data_row,
        field_name,
        values,
        file_name,
        clear_item_type_for_rcm=clear_item_type_for_rcm,
        clear_rcm_for_item_type=clear_rcm_for_item_type,
    )


# Map Playwright worker slot to Oman seller VATINs; keep aligned with Helpers/parallelWorkerSubmitIdentity.ts.
_PARALLEL_WORKER_TIN_SLOTS = 5


_SELLER_TIN_SLOTS_ENV = "OMN_EINVOICE_SELLER_TIN_SLOTS"
_COUNTERPARTY_EL_ENV = "OMN_EINVOICE_COUNTERPARTY_ELECTRONIC"
_SIMPLIFIED_COUNTERPARTY_EL_ENV = "OMN_EINVOICE_SIMPLIFIED_COUNTERPARTY_ELECTRONIC"
_SIMPLIFIED_IMPORT_GOODS_COUNTERPARTY_EL_ENV = (
    "OMN_EINVOICE_SIMPLIFIED_IMPORT_GOODS_COUNTERPARTY_ELECTRONIC"
)


def _read_invoice_env(name: str, legacy_name: str) -> str:
    """Prefer the Oman key. The UAE-prefixed key still works until `.env` is renamed."""
    raw = os.environ.get(name, "").strip()
    if raw:
        return raw
    return os.environ.get(legacy_name, "").strip()


def _seller_tin_slots() -> list[str]:
    """Required comma/semicolon list from `OMN_EINVOICE_SELLER_TIN_SLOTS` (Oman VATIN slots)."""
    raw = _read_invoice_env(
        _SELLER_TIN_SLOTS_ENV, "UAE_EINVOICE_SELLER_TIN_SLOTS"
    )
    if not raw:
        raise RuntimeError(
            "OMN_EINVOICE_SELLER_TIN_SLOTS is required in .env "
            "(comma-separated Oman VATINs, one per worker slot)."
        )
    if (raw.startswith('"') and raw.endswith('"')) or (
        raw.startswith("'") and raw.endswith("'")
    ):
        raw = raw[1:-1].strip()
    slots = [
        part.strip().strip('"').strip("'")
        for part in raw.replace(";", ",").split(",")
        if part.strip().strip('"').strip("'")
    ]
    if not slots:
        raise RuntimeError(
            "OMN_EINVOICE_SELLER_TIN_SLOTS is required in .env "
            "(comma-separated Oman VATINs, one per worker slot)."
        )
    return slots


def _electronic_tin_for_worker_index(worker_index: int) -> str:
    """Keep aligned with Helpers/parallelWorkerSubmitIdentity.electronicTinForParallelIndex."""
    slot = int(worker_index) % _PARALLEL_WORKER_TIN_SLOTS
    slots = _seller_tin_slots()
    return slots[slot % len(slots)]


def _worker_vat_for_electronic(worker_el: str) -> str:
    """Oman VATIN equals the worker slot (no UAE `{tin}00003` suffix)."""
    return worker_el


# Keep aligned with Helpers/worker/parallelWorkerSubmitIdentity.ts.
# OM1108202600–OM1108202604 stay capital OM. Other slots (including OM170820260*) stay lowercase.
_OMAN_PEPPOL_KEEP_UPPERCASE = {
    "OM1108202600",
    "OM1108202601",
    "OM1108202602",
    "OM1108202603",
    "OM1108202604",
}


def _oman_electronic_address_from_worker_vat(worker_vat: str) -> str:
    """Peppol electronic address is lowercase Oman VATIN, except the slots above."""
    s = str(worker_vat).strip()
    if len(s) == 12 and s[:2].upper() == "OM" and s[2:].isdigit():
        upper = "OM" + s[2:]
        if upper in _OMAN_PEPPOL_KEEP_UPPERCASE:
            return upper
        return s.lower()
    return s


def _is_simplified_template_env() -> bool:
    raw = os.environ.get("INVOICE_TEMPLATE_PATH", "").replace("\\", "/").lower()
    return "simplifiedtemplate.xlsx" in raw


def _is_self_billed_invoice_type(value: object) -> bool:
    n = " ".join(str(value or "").split()).strip().lower().replace("-", " ")
    return "self billed credit note" in n or "self billed invoice" in n


_SIMPLIFIED_SELLER_NAMES = (
    "Kishor PVT LTD 1",
    "Kishor PVT LTD 2",
    "Kishor PVT LTD 3",
    "Kishor PVT LTD 4",
    "Kishor PVT LTD 5",
)
_SIMPLIFIED_BUYER_NAME = "Prashant"
_OMAN_VATIN_ELECTRONIC_SCHEME = "Oman Value Added Tax Identification Number (VATIN)"


def _normalize_oman_vatin(raw: str) -> str | None:
    s = str(raw).strip()
    if len(s) == 12 and s[:2].upper() == "OM" and s[2:].isdigit():
        return "OM" + s[2:]
    return None


def _unquote_env(raw: str) -> str:
    override = str(raw).strip()
    if (override.startswith('"') and override.endswith('"')) or (
        override.startswith("'") and override.endswith("'")
    ):
        return override[1:-1].strip()
    return override


def _simplified_counterparty_electronic_raw() -> str:
    override = _read_invoice_env(
        _SIMPLIFIED_COUNTERPARTY_EL_ENV,
        "UAE_EINVOICE_SIMPLIFIED_COUNTERPARTY_ELECTRONIC",
    )
    if not override:
        raise RuntimeError(
            "OMN_EINVOICE_SIMPLIFIED_COUNTERPARTY_ELECTRONIC is required in .env "
            "(buyer Oman VATIN, e.g. OM1008994728)."
        )
    return _unquote_env(override)


def _simplified_import_goods_counterparty_electronic_raw() -> str:
    override = _read_invoice_env(
        _SIMPLIFIED_IMPORT_GOODS_COUNTERPARTY_EL_ENV,
        "UAE_EINVOICE_SIMPLIFIED_IMPORT_GOODS_COUNTERPARTY_ELECTRONIC",
    )
    if not override:
        raise RuntimeError(
            "OMN_EINVOICE_SIMPLIFIED_IMPORT_GOODS_COUNTERPARTY_ELECTRONIC is required in .env "
            "(Import of Goods buyer Oman VATIN, e.g. OM1708202605)."
        )
    return _unquote_env(override)


def _is_import_of_goods_txn(value: object) -> bool:
    """Keep aligned with utils/envPartyIdentity.ts `isImportOfGoodsTransactionType`."""
    compact = "".join(str(value or "").split()).strip().lower()
    if not compact:
        return False
    if "importofgoods" in compact:
        return True
    return compact in ("xxxxxxxxxxxx1xxxxxxx", "00000000000010000000")


def _counterparty_electronic_address(txn_type: object = None) -> str:
    """Keep aligned with utils/envPartyIdentity.ts `getCounterpartyElectronicAddress`."""
    if _is_simplified_template_env():
        override = (
            _simplified_import_goods_counterparty_electronic_raw()
            if _is_import_of_goods_txn(txn_type)
            else _simplified_counterparty_electronic_raw()
        )
        oman = _normalize_oman_vatin(override)
        return oman.lower() if oman else override
    override = _read_invoice_env(
        _COUNTERPARTY_EL_ENV, "UAE_EINVOICE_COUNTERPARTY_ELECTRONIC"
    )
    if not override:
        raise RuntimeError(
            "OMN_EINVOICE_COUNTERPARTY_ELECTRONIC is required in .env "
            "(buyer Peppol electronic, e.g. om-receiver-dev)."
        )
    return _unquote_env(override)


def _counterparty_vat() -> str:
    """Keep aligned with utils/envPartyIdentity.ts `getCounterpartyVatIdentifier`."""
    simplified = _simplified_counterparty_electronic_raw()
    oman = _normalize_oman_vatin(simplified)
    if oman:
        return oman
    el_override = _read_invoice_env(
        _COUNTERPARTY_EL_ENV, "UAE_EINVOICE_COUNTERPARTY_ELECTRONIC"
    )
    if not el_override:
        raise RuntimeError(
            "OMN_EINVOICE_COUNTERPARTY_ELECTRONIC is required in .env "
            "(buyer Peppol electronic, e.g. om-receiver-dev)."
        )
    el_override = _unquote_env(el_override)
    oman = _normalize_oman_vatin(el_override)
    if oman:
        return oman
    if el_override.isdigit():
        return el_override + "00003"
    return el_override


def _read_data_row_text(
    ws, data_row: int, header_map: dict[str, int], header_label: str
) -> str:
    col = header_map.get(normalize(header_label))
    if not col:
        return ""
    v = ws.cell(row=data_row, column=col).value
    return "" if v is None else str(v).strip()


def _apply_parallel_worker_identity_to_row(
    ws,
    header_row: int,
    data_row: int,
    worker_index: int,
    *,
    skip_headers: frozenset[str] | None = None,
) -> None:
    header_map = get_header_map(ws, header_row)

    def put(header: str, value: object) -> None:
        if skip_headers is not None and header in skip_headers:
            return
        set_cell_optional(ws, data_row, header_map, header, value)

    inv_type = _read_data_row_text(ws, data_row, header_map, "Invoice Type Code")
    txn_type = _read_data_row_text(ws, data_row, header_map, "Invoice Transaction Type Code")

    worker_vat = _worker_vat_for_electronic(
        _electronic_tin_for_worker_index(worker_index)
    )
    worker_el = _oman_electronic_address_from_worker_vat(worker_vat)
    t_txn = " ".join(txn_type.split()).strip().lower()
    # Party swap is Invoice Type Code only (Self-billed invoice / Self billed credit note).
    self_billed = _is_self_billed_invoice_type(inv_type)
    deemed = t_txn == "deemed supply"

    # Simplified template has no TRN — worker identity is electronic address + scheme only.
    simplified = _is_simplified_template_env()
    counterparty_el = _counterparty_electronic_address(
        None if self_billed else txn_type
    )
    if self_billed:
        put("Seller electronic address", counterparty_el)
        put("Buyer electronic address", worker_el)
        if not simplified:
            put("Seller VAT Identifier (TRN / TIN)", _counterparty_vat())
            put("Buyer VAT identifier", worker_vat)
    elif deemed:
        put("Seller electronic address", worker_el)
        put("Buyer electronic address", counterparty_el)
        if not simplified:
            # Keep Principle ID / legal registration aligned with patched seller TRN
            # (avoids Submission Error after parallel TIN swap).
            put("Seller VAT Identifier (TRN / TIN)", worker_vat)
            put("Principle ID", worker_vat)
            put("Seller legal registration identifier", worker_vat)
    else:
        put("Seller electronic address", worker_el)
        put("Buyer electronic address", counterparty_el)
        if not simplified:
            put("Seller VAT Identifier (TRN / TIN)", worker_vat)
            put("Buyer VAT identifier", _counterparty_vat())

    if simplified:
        slot = int(worker_index) % _PARALLEL_WORKER_TIN_SLOTS
        seller_name = _SIMPLIFIED_SELLER_NAMES[slot]
        if self_billed:
            put("Seller Name", _SIMPLIFIED_BUYER_NAME)
            put("Buyer Name", seller_name)
        else:
            put("Seller Name", seller_name)
            put("Buyer Name", _SIMPLIFIED_BUYER_NAME)
        put("Seller Electronic Address Scheme", _OMAN_VATIN_ELECTRONIC_SCHEME)
        put("Buyer Electronic Address Scheme", _OMAN_VATIN_ELECTRONIC_SCHEME)


_PARALLEL_IDENTITY_FIELD_NAMES = frozenset(
    {
        "Seller electronic address",
        "Seller VAT Identifier (TRN / TIN)",
        "Buyer electronic address",
        "Buyer VAT identifier",
    }
)


def _parallel_worker_identity_disabled() -> bool:
    return os.environ.get("UAE_EINVOICE_DISABLE_WORKER_IDENTITY", "").strip() == "1"


def _parallel_worker_index() -> int:
    """Slot 0–4. Match Helpers/parallelWorkerSubmitIdentity.getParallelWorkerIndex."""
    raw_uae = os.environ.get("UAE_EINVOICE_WORKER_INDEX", "").strip()
    if raw_uae:
        try:
            return max(0, int(raw_uae)) % _PARALLEL_WORKER_TIN_SLOTS
        except ValueError:
            pass
    tp = os.environ.get("TEST_PARALLEL_INDEX", "").strip()
    if tp:
        try:
            return max(0, int(tp)) % _PARALLEL_WORKER_TIN_SLOTS
        except ValueError:
            pass
    return 0


def _maybe_apply_parallel_worker_identity_row(
    ws,
    header_row: int,
    data_row: int,
    *,
    skip_if_field: str | None = None,
) -> None:
    """
    After cloning/writing a row: set seller/buyer TIN cells per worker (env mirrors TS baseTest).

    If skip_if_field is one of _PARALLEL_IDENTITY_FIELD_NAMES, only that column is left unchanged;
    the other identity columns are still patched (so e.g. VAT/TRN is set when testing seller electronic only).
    """
    if _parallel_worker_identity_disabled():
        return
    skip: frozenset[str] | None = None
    if skip_if_field is not None:
        name = str(skip_if_field).strip()
        if name in _PARALLEL_IDENTITY_FIELD_NAMES:
            # Still patch VAT / buyer / other identity columns; only leave the field under test untouched.
            skip = frozenset([name])
    _apply_parallel_worker_identity_to_row(
        ws, header_row, data_row, _parallel_worker_index(), skip_headers=skip
    )


def cmd_apply_parallel_worker_identity(args: list[str]) -> None:
    if len(args) < 5:
        fail(
            "Usage: apply_parallel_worker_identity <filePath> <sheetName> <headerRow> <dataRow> "
            "<workerIndex> [rowCount]"
        )
    file_path, sheet_name, header_row_s, data_row_s, worker_index_s = args[:5]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    worker_index = int(worker_index_s)
    row_count = int(args[5]) if len(args) > 5 else 1
    row_count = max(1, min(row_count, 500))

    if not os.path.isfile(file_path):
        fail(f"File not found: {file_path}")

    wb = load_workbook(file_path)
    try:
        if sheet_name not in wb.sheetnames:
            fail(f"Sheet '{sheet_name}' not found")
        ws = wb[sheet_name]
        for i in range(row_count):
            _apply_parallel_worker_identity_to_row(ws, header_row, data_row + i, worker_index)
        wb.save(file_path)
    finally:
        wb.close()
    print(json.dumps({"ok": True}))


def cmd_write_dropdown_batch_from_file(args: list[str]) -> None:
    """
    Same as write_dropdown_batch but values come from a UTF-8 JSON file (array of strings).
    Avoids Windows command-line length limits when batching hundreds of long labels.
    """
    if len(args) < 7:
        fail(
            "Usage: write_dropdown_batch_from_file <templatePath> <sheetName> <headerRow> <dataRow> "
            "<fieldName> <valuesJsonPath> <fileName> [clearItemTypeForRcm=1] [clearRcmForItemType=1]"
        )
    template_path, sheet_name, header_row_s, data_row_s, field_name, values_path, file_name = args[:7]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    clear_item_type_for_rcm = _parse_optional_bool_cli_arg(
        args[7] if len(args) > 7 else None, default=True
    )
    clear_rcm_for_item_type = _parse_optional_bool_cli_arg(
        args[8] if len(args) > 8 else None, default=True
    )

    if not os.path.isfile(values_path):
        fail(f"Values file not found: {values_path}")
    try:
        with open(values_path, encoding="utf-8") as f:
            values = json.load(f)
    except json.JSONDecodeError as e:
        fail(f"Invalid values JSON file: {e}")

    _run_write_dropdown_batch(
        template_path,
        sheet_name,
        header_row,
        data_row,
        field_name,
        values,
        file_name,
        clear_item_type_for_rcm=clear_item_type_for_rcm,
        clear_rcm_for_item_type=clear_rcm_for_item_type,
    )


def cmd_write_currency_exchange_batch_from_file(args: list[str]) -> None:
    """
    Build one workbook with many rows for Invoice Currency Code + Currency Exchange Rate validation.
    mode:
      - allowed: OMR / Rial Omani -> blank exchange rate, other currencies -> "0.385"
      - invalid_blank_non_aed: every provided currency gets blank exchange rate (use non-OMR list)
    """
    if len(args) < 7:
        fail(
            "Usage: write_currency_exchange_batch_from_file <templatePath> <sheetName> <headerRow> <dataRow> "
            "<valuesJsonPath> <fileName> <mode>"
        )
    template_path, sheet_name, header_row_s, data_row_s, values_path, file_name, mode = args[:7]
    header_row = int(header_row_s)
    data_row = int(data_row_s)
    mode_norm = str(mode).strip().lower()
    if mode_norm not in {"allowed", "invalid_blank_non_aed"}:
        fail(f"Invalid mode: {mode}. Expected 'allowed' or 'invalid_blank_non_aed'.")

    if not os.path.isfile(values_path):
        fail(f"Values file not found: {values_path}")
    try:
        with open(values_path, encoding="utf-8") as f:
            currencies = json.load(f)
    except json.JSONDecodeError as e:
        fail(f"Invalid values JSON file: {e}")

    if not isinstance(currencies, list) or len(currencies) == 0:
        fail("Currency batch: expected non-empty JSON array")

    wb = load_workbook(template_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    date_col = get_col(header_map, "Invoice Issue Date")
    invoice_col = get_col(header_map, "Invoice Number")
    currency_col = resolve_header_column(ws, header_row, "Invoice Currency Code")
    exchange_col = resolve_header_column(ws, header_row, "Currency Exchange Rate")

    seed = int(time.time() * 1000)
    for i, raw_currency in enumerate(currencies):
        currency = "" if raw_currency is None else str(raw_currency).strip().upper()
        if not currency:
            fail(f"Currency batch: empty currency at index {i}")
        row_number = data_row + i
        if i > 0:
            _clone_data_row_used_columns(ws, header_row, data_row, row_number)

        ws.cell(row=row_number, column=invoice_col).value = f"INV-{seed}-{i}"
        ws.cell(row=row_number, column=date_col).value = today_offset_date()
        ws.cell(row=row_number, column=date_col).number_format = "yyyy-mm-dd"
        set_text_value(ws, row_number, currency_col, currency)

        exchange_value = ""
        if mode_norm == "allowed":
            exchange_value = "" if is_oman_home_currency(currency) else "0.385"
        if exchange_value == "":
            clear_cell_optional(ws, row_number, header_map, "Currency Exchange Rate")
        else:
            set_text_value(ws, row_number, exchange_col, exchange_value)

    for i in range(len(currencies)):
        apply_invoice_calculations_to_data_row(ws, header_row, data_row + i)

    if not _parallel_worker_identity_disabled():
        wi = _parallel_worker_index()
        for i in range(len(currencies)):
            _apply_parallel_worker_identity_to_row(ws, header_row, data_row + i, wi)

    save_result(wb, resolve_write_row_output_dir(), file_name, f"INV-{seed}-0")


E_INVOICE_SHEET_NAME = "E Invoice"


def _next_regression_data_row_offset(
    ws, header_map: dict, data_row: int, invoice_col: int
) -> int:
    row = data_row
    while row <= ws.max_row:
        if ws.cell(row=row, column=invoice_col).value in (None, ""):
            break
        row += 1
    return row - data_row


def _run_write_regression_batch(
    template_path: str,
    sheet_name: str,
    header_row: int,
    data_row: int,
    file_name: str,
    units: list,
    *,
    default_issue_date_iso: str,
    default_issue_date_format: str = "yyyy-mm-dd",
    append_workbook_path: str | None = None,
    skip_worker_identity: bool = False,
) -> None:
    if not isinstance(units, list) or len(units) == 0:
        fail("Regression batch: expected non-empty JSON array of units")

    if append_workbook_path and os.path.isfile(append_workbook_path):
        wb = load_workbook(append_workbook_path)
    else:
        wb = load_workbook(template_path)
    if sheet_name not in wb.sheetnames:
        fail(f"Sheet '{sheet_name}' not found")
    ws = wb[sheet_name]
    header_map = get_header_map(ws, header_row)
    date_col = get_col(header_map, "Invoice Issue Date")
    invoice_col = get_col(header_map, "Invoice Number")

    if append_workbook_path and os.path.isfile(append_workbook_path):
        current_row_offset = _next_regression_data_row_offset(
            ws, header_map, data_row, invoice_col
        )
    else:
        current_row_offset = 0
    first_invoice: str | None = None
    chunk_start_offset = current_row_offset

    for unit_idx, unit in enumerate(units):
        if not isinstance(unit, dict):
            fail(f"Regression batch: unit {unit_idx} must be an object")
        rows = unit.get("rows")
        if not isinstance(rows, list) or len(rows) == 0:
            fail(f"Regression batch: unit {unit_idx} rows must be a non-empty array")
        invoice_number = str(unit.get("invoiceNumber") or "").strip()
        if not invoice_number:
            fail(f"Regression batch: unit {unit_idx} missing invoiceNumber")
        if first_invoice is None:
            first_invoice = invoice_number

        skip_calc = bool(unit.get("skipCalc"))
        clear_row = unit.get("clearRow", True)
        issue_date_format = str(unit.get("issueDateFormat") or default_issue_date_format)
        issue_date_iso = unit.get("issueDateIso", default_issue_date_iso)

        for i, values in enumerate(rows):
            if not isinstance(values, dict):
                fail(f"Regression batch: unit {unit_idx} row {i} must be an object")
            row_number = data_row + current_row_offset

            if i > 0:
                _clone_data_row_used_columns(ws, header_row, data_row, row_number)

            if clear_row and i == 0:
                if data_row != INVOICE_TEMPLATE_DATA_ROW:
                    fail(
                        "Regression batch clear_row requires "
                        f"data_row={INVOICE_TEMPLATE_DATA_ROW}, got {data_row}"
                    )
                for col in range(1, INVOICE_SUBMIT_CLEAR_LAST_COL + 1):
                    c = ws.cell(row=row_number, column=col)
                    c.value = None
                    c.number_format = "General"

            row_invoice = str(values.get("Invoice Number") or invoice_number).strip()
            if not row_invoice:
                row_invoice = invoice_number
            ws.cell(row=row_number, column=invoice_col).value = row_invoice

            if issue_date_iso is None or str(issue_date_iso).strip() == "":
                ws.cell(row=row_number, column=date_col).value = None
            else:
                parsed_date = datetime.fromisoformat(
                    str(issue_date_iso).replace("Z", "+00:00")
                )
                issue_date = datetime(
                    parsed_date.year, parsed_date.month, parsed_date.day
                )
                ws.cell(row=row_number, column=date_col).value = issue_date
            ws.cell(row=row_number, column=date_col).number_format = issue_date_format

            for key, value in values.items():
                if key == "Invoice Number":
                    continue
                if value is None:
                    continue
                if str(key).startswith("__"):
                    continue
                _set_by_header_name(ws, header_row, row_number, str(key), value)

            tax_after_write = cell_value(ws, row_number, header_map, FIELD_TAX_CATEGORY)
            if is_exempt_from_tax_tax_category(tax_after_write):
                _apply_exempt_from_tax_blank_tax_fields(
                    ws,
                    header_row,
                    row_number,
                    header_map,
                    preserve_tax_rate=_payload_preserves_exempt_tax_rate(values),
                )

            if not skip_calc:
                apply_invoice_calculations_to_data_row(ws, header_row, row_number)

            current_row_offset += 1

    if not skip_worker_identity and not _parallel_worker_identity_disabled():
        wi = _parallel_worker_index()
        for off in range(chunk_start_offset, current_row_offset):
            _apply_parallel_worker_identity_to_row(ws, header_row, data_row + off, wi)

    save_result(
        wb,
        resolve_write_row_output_dir(),
        file_name,
        first_invoice or "REG-0",
    )


def cmd_write_regression_batch_from_file(args: list[str]) -> None:
    if len(args) < 7:
        fail(
            "Usage: write_regression_batch_from_file <templatePath> <sheetName> <headerRow> "
            "<dataRow> <fileName> <unitsJsonPath> <defaultIssueDateIso> [defaultIssueDateFormat] "
            "[appendWorkbookPath] [skipWorkerIdentity(0|1)]"
        )
    (
        template_path,
        sheet_name,
        header_row_s,
        data_row_s,
        file_name,
        units_json_path,
        default_issue_date_iso,
    ) = args[:7]
    default_issue_date_format = args[7] if len(args) > 7 else "yyyy-mm-dd"
    append_workbook_path = args[8] if len(args) > 8 and str(args[8]).strip() else None
    skip_worker_identity = len(args) > 9 and str(args[9]).strip() == "1"
    header_row = int(header_row_s)
    data_row = int(data_row_s)

    if not os.path.isfile(units_json_path):
        fail(f"Units JSON file not found: {units_json_path}")
    with open(units_json_path, encoding="utf-8-sig") as f:
        units = json.load(f)

    _run_write_regression_batch(
        template_path,
        sheet_name,
        header_row,
        data_row,
        file_name,
        units,
        default_issue_date_iso=default_issue_date_iso,
        default_issue_date_format=default_issue_date_format,
        append_workbook_path=append_workbook_path,
        skip_worker_identity=skip_worker_identity,
    )


def cmd_read_e_invoice_headers(args: list[str]) -> None:
    """
    Header row on sheet "E Invoice" only. Prints JSON: {"headers":["..."]}.
    openpyxl only (no ExcelJS).
    """
    if len(args) < 2:
        fail("Usage: read_e_invoice_headers <templatePath> <headerRow>")
    template_path, header_row_s = args[0], args[1]
    header_row = int(header_row_s)
    if not os.path.isfile(template_path):
        fail(f"Template not found: {template_path}")

    wb = load_workbook(template_path, data_only=True, read_only=False)
    try:
        if E_INVOICE_SHEET_NAME not in wb.sheetnames:
            fail(
                f"Sheet '{E_INVOICE_SHEET_NAME}' not found. Available: {', '.join(wb.sheetnames)}"
            )
        ws = wb[E_INVOICE_SHEET_NAME]
        headers_out: list[str] = []
        seen: set[str] = set()
        for h in read_header_row_cells(ws, header_row):
            key = normalize_invoice_header_label(h)
            if not key:
                continue
            if key not in seen:
                seen.add(key)
                headers_out.append(h)
    finally:
        wb.close()
    print(json.dumps({"headers": headers_out}))


def main() -> None:
    if len(sys.argv) < 2:
        fail("Missing command")
    command = sys.argv[1].strip().lower()
    args = sys.argv[2:]
    if command == "update_field":
        cmd_update_field(args)
        return
    if command == "update_number_field":
        cmd_update_number_field(args)
        return
    if command == "update_field_with_invoice":
        cmd_update_field_with_invoice(args)
        return
    if command == "update_issue_date":
        cmd_update_issue_date(args)
        return
    if command == "write_row_json":
        cmd_write_row_json(args)
        return
    if command == "write_rows_json":
        cmd_write_rows_json(args)
        return
    if command == "write_rows_json_from_file":
        cmd_write_rows_json_from_file(args)
        return
    if command == "write_regression_batch_from_file":
        cmd_write_regression_batch_from_file(args)
        return
    if command == "write_dropdown_batch":
        cmd_write_dropdown_batch(args)
        return
    if command == "write_dropdown_batch_from_file":
        cmd_write_dropdown_batch_from_file(args)
        return
    if command == "write_currency_exchange_batch_from_file":
        cmd_write_currency_exchange_batch_from_file(args)
        return
    if command == "apply_calculations":
        cmd_apply_calculations(args)
        return
    if command == "expand_invoice_lines":
        cmd_expand_invoice_lines(args)
        return
    if command == "expand_single_item_invoices":
        cmd_expand_single_item_invoices(args)
        return
    if command == "tile_stored_single_item_block":
        cmd_tile_stored_single_item_block(args)
        return
    if command == "read_e_invoice_headers":
        cmd_read_e_invoice_headers(args)
        return
    if command == "apply_parallel_worker_identity":
        cmd_apply_parallel_worker_identity(args)
        return
    if command == "patch_invoice_cell":
        cmd_patch_invoice_cell(args)
        return
    if command == "patch_invoice_text_cell":
        cmd_patch_invoice_text_cell(args)
        return
    if command == "patch_invoice_text_cells_from_file":
        cmd_patch_invoice_text_cells_from_file(args)
        return
    if command == "read_invoice_text_cell":
        cmd_read_invoice_text_cell(args)
        return
    fail(f"Unknown command: {command}")


if __name__ == "__main__":
    main()

