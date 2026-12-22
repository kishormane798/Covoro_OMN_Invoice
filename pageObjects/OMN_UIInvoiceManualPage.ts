import { expect, type Locator, type Page } from "@playwright/test";
import { DashboardPage } from "./OMN_DashboardPage";
import { waitForEInvoiceListValidatingGone } from "../Helpers/waitForWithPageRefresh";
import { parallelWorkerDashboardOpenOpts } from "../Helpers/worker/parallelWorkerSubmitIdentity";
import {
  excelFormulaToUiValue,
  isUiEmptyValue,
  isUiWhitespaceValue,
  OMN_UI_SECTION_DATA_ID,
  OMN_UI_TXN_FULL_TAX,
  type OmnUiEntry,
  type OmnUiSection,
} from "../testData/ui/omnUiInvoiceValidation";

export class OMN_UIInvoiceManualPage {
  readonly dashboard: DashboardPage;

  constructor(private readonly page: Page) {
    this.dashboard = new DashboardPage(page);
  }

  section(section: OmnUiSection): Locator {
    return this.page.locator(
      `section.invoice-content-section[data-id="${OMN_UI_SECTION_DATA_ID[section]}"]`
    );
  }

  documentSection(): Locator {
    return this.section("document");
  }

  /**
   * Invoice Transaction Type (`#invTxnType`). Listbox lives in a MUI Popper
   * portal — do not scope it inside the document section. Every option checkbox
   * reuses `data-testid="checkbox"`; never target that.
   */
  private readonly invTxnTypeCombobox = this.documentSection()
    .getByRole("combobox", { name: /Invoice Transaction Type/ })
    .or(this.documentSection().locator("#invTxnType"));

  private readonly invTxnTypeListbox = this.page
    .getByRole("listbox", { name: /Invoice Transaction Type/ })
    .or(this.page.locator("#invTxnType-listbox"));

  /** Live Edit/Copy chips sit in `.MuiAutocomplete-tag` next to `#invTxnType`. */
  private readonly invTxnTypeRoot = this.documentSection()
    .locator(".MuiAutocomplete-root")
    .filter({ has: this.page.locator("#invTxnType") })
    .first();

  /**
   * Edit/Add Item dialog. Live DOM: `data-testid="modalBody"` wrapping
   * `.add-item-modal-container` (not empty confirmation wrappers).
   */
  itemModal(): Locator {
    return this.page.getByTestId("modalBody").filter({
      has: this.page.locator(".add-item-modal-container"),
    });
  }

  /** Pencil in the item table Action column. In the current grid markup the edit action is the second `.action-icon` span in the action container, and the SVG no longer exposes a stable `id`. */
  private itemRowEditIcon(row: Locator): Locator {
    return row.locator('[data-testid="action-container"] .action-icon').nth(1);
  }

  /** Trash in Action column. Live markup: `.action-icon` wrapping svg `#Delete_Default`. */
  private itemRowDeleteIcon(row: Locator): Locator {
    return row
      .locator('[data-testid="action-container"] .action-icon')
      .filter({ has: this.page.locator("#Delete_Default") });
  }

  private itemTableBodyRows(): Locator {
    return this.section("item").locator("table.add-item-table tbody tr");
  }

  /** Yes/No confirm after row delete (not the Add/Edit Item dialog). */
  private itemDeleteConfirmModal(): Locator {
    return this.page.getByTestId("modalBody").filter({
      hasNot: this.page.locator(".add-item-modal-container"),
    });
  }

  private async confirmItemRowDeleteIfPrompted(): Promise<void> {
    const modal = this.itemDeleteConfirmModal();
    const yes = modal.getByRole("button", { name: "Yes", exact: true });
    if (await yes.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await yes.click();
      await expect(modal).toBeHidden({ timeout: 15_000 });
    }
  }

  private async reloadInvoiceEditorAfterItemDelete(): Promise<void> {
    await this.page.reload({ waitUntil: "domcontentloaded", timeout: 90_000 });
    await this.page.waitForLoadState("load", { timeout: 15_000 }).catch(() => {});
    await this.dashboard.expectCreateInvoiceEditorLoaded();
    await expect(this.section("item")).toBeVisible({ timeout: 15_000 });
  }

  /** Loader gone, item grid painted, short settle before delete or pencil. */
  private async waitUntilItemTableStableForAction(): Promise<void> {
    await waitForEInvoiceListValidatingGone(this.page, 30_000, {
      maxLoaderRefreshes: 0,
    }).catch(() => {});
    const rows = this.itemTableBodyRows();
    await expect(this.section("item")).toBeVisible({ timeout: 15_000 });
    await expect(rows.first()).toBeVisible({ timeout: 15_000 });
    await expect(
      rows.first().locator('[data-testid="action-container"]')
    ).toBeVisible({ timeout: 15_000 });
    await this.page.waitForTimeout(3_000);
  }

  /**
   * Edit/Copy only: leftover lines from earlier cases break formula Update.
   * Keep the first row; delete extras (3→drop 2, 4→drop 3). One row: no delete.
   * Reload after each delete so the grid matches saved items.
   */
  private async keepOnlyFirstItemRow(): Promise<void> {
    const rows = this.itemTableBodyRows();
    const deadline = Date.now() + 180_000;
    await this.waitUntilItemTableStableForAction();
    while ((await rows.count()) > 1) {
      if (Date.now() > deadline) {
        throw new Error(
          `Item Details still has ${await rows.count()} rows after deleting extras; expected 1.`
        );
      }
      const before = await rows.count();
      const extra = rows.nth(before - 1);
      const del = this.itemRowDeleteIcon(extra);
      await expect(del).toBeVisible({ timeout: 15_000 });
      await del.click();
      await this.confirmItemRowDeleteIfPrompted();
      await expect(rows).toHaveCount(before - 1, { timeout: 15_000 });
      await this.reloadInvoiceEditorAfterItemDelete();
      await expect(rows).toHaveCount(before - 1, { timeout: 15_000 });
      await this.waitUntilItemTableStableForAction();
    }
  }

  private scope(section: OmnUiSection): Locator {
    return section === "item" ? this.itemModal() : this.section(section);
  }

  /** Node has no `CSS.escape`; attribute selector is safe for ids with `[].` */
  private byDomIdSelector(id: string): string {
    return `[id=${JSON.stringify(id)}]`;
  }

  private inputIn(section: OmnUiSection, inputId: string): Locator {
    return this.scope(section).locator(this.byDomIdSelector(inputId));
  }

  async resolveInput(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<Locator> {
    const existing = await this.findInput(section, inputId, altInputIds);
    return existing ?? this.inputIn(section, inputId).first();
  }

  private async findInput(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<Locator | null> {
    for (const id of [inputId, ...altInputIds]) {
      const loc = this.inputIn(section, id);
      if ((await loc.count()) > 0) {
        return loc.first();
      }
    }
    return null;
  }

  /** Walk up from the input so ids with `[]` (e.g. proceedingDtls[0].invoiceIssueDate) still resolve. */
  private fieldRoot(_section: OmnUiSection, input: Locator): Locator {
    return input.locator('xpath=ancestor::*[contains(@class,"MuiFormControl-root")][1]');
  }

  private autocompleteRoot(section: OmnUiSection, input: Locator): Locator {
    return this.scope(section)
      .locator(".MuiAutocomplete-root")
      .filter({ has: input })
      .first();
  }

  /** Live widget: text vs dropdown vs date. Catalog mismatches fail the test. */
  private controlKindLabel(kind: "text" | "date" | "autocomplete"): string {
    switch (kind) {
      case "autocomplete":
        return "dropdown";
      case "date":
        return "date field";
      default:
        return "text field";
    }
  }

  async readLiveControlKind(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<"text" | "date" | "autocomplete"> {
    const input = await this.resolveInput(section, inputId, altInputIds);
    // Missing inputs used to hang until the test timeout on getAttribute.
    await expect(
      input,
      `${section} #${inputId} (alts: ${altInputIds.join(", ") || "none"}) should be visible`
    ).toBeVisible({ timeout: 15_000 });
    if ((await this.autocompleteRoot(section, input).count()) > 0) {
      return "autocomplete";
    }
    const type = ((await input.getAttribute("type")) ?? "").toLowerCase();
    if (type === "date" || type === "datetime-local" || type === "month") {
      return "date";
    }
    const className = (await input.getAttribute("class")) ?? "";
    // MUI DatePicker hidden input: class MuiPickersInputBase-input, not type="date".
    if (className.includes("MuiPickersInputBase-input")) {
      return "date";
    }
    const root = this.fieldRoot(section, input);
    const calendar = root.getByRole("button", {
      name: /choose date|calendar|open calendar|pick date/i,
    });
    if ((await calendar.count()) > 0) {
      return "date";
    }
    const hasPopup = ((await input.getAttribute("aria-haspopup")) ?? "").toLowerCase();
    if (hasPopup === "dialog") {
      return "date";
    }
    const role = ((await input.getAttribute("role")) ?? "").toLowerCase();
    const ariaAuto = ((await input.getAttribute("aria-autocomplete")) ?? "").toLowerCase();
    if (role === "combobox" || (ariaAuto !== "" && ariaAuto !== "none")) {
      return "autocomplete";
    }
    return "text";
  }

  async expectLiveControlKind(
    section: OmnUiSection,
    inputId: string,
    expected: "text" | "date" | "autocomplete",
    altInputIds: readonly string[] = []
  ): Promise<void> {
    const actual = await this.readLiveControlKind(section, inputId, altInputIds);
    expect(
      actual,
      `${section} #${inputId} is a ${this.controlKindLabel(actual)}, expected a ${this.controlKindLabel(expected)}`
    ).toBe(expected);
  }

  private sectionFooter(section: OmnUiSection): Locator {
    return this.section(section).locator(".form-action-footer, .form-footer");
  }

  async openCreate(): Promise<void> {
    await this.dashboard.openDashboard(parallelWorkerDashboardOpenOpts());
    await this.dashboard.clickCreateInvoice();
    await this.expectEditorVisible();
  }

  async expectEditorVisible(): Promise<void> {
    await this.dashboard.expectCreateInvoiceEditModeLoaded();
  }

  /** Uploaded invoice Edit page. Sections stay read-only; attachment does not need `#invNum`. */
  async expectUploadedEditPageVisible(): Promise<void> {
    await this.dashboard.expectCreateInvoiceEditorLoaded();
  }

  async expectDocumentEditorVisible(): Promise<void> {
    await this.expectEditorVisible();
  }

  /**
   * Section persist label. Create+Copy → Save, Edit → Update (including Item Details).
   * Item modal labels stay in `itemModalCommitButton` (Add / Update).
   */
  private persistButtonName(entry: OmnUiEntry, _section?: OmnUiSection): "Save" | "Update" {
    return entry === "edit" ? "Update" : "Save";
  }

  private sectionEditButton(section: OmnUiSection): Locator {
    const root = this.section(section);
    return root
      .locator(".divider-btn")
      .getByRole("button", { name: "Edit", exact: true })
      .or(root.getByRole("button", { name: "Edit", exact: true }))
      .first();
  }

  async isSectionInEditMode(section: OmnUiSection, entry: OmnUiEntry): Promise<boolean> {
    const name = this.persistButtonName(entry, section);
    return this.sectionFooter(section)
      .getByRole("button", { name, exact: true })
      .first()
      .isVisible()
      .catch(() => false);
  }

  /** UAE pattern: scroll to the section, click **Edit** when present, then wait for Save/Update. */
  async openSectionForEdit(section: OmnUiSection, entry: OmnUiEntry): Promise<void> {
    if (section === "item") {
      await this.openItemEditor(entry !== "create");
      return;
    }
    const root = this.section(section);
    await expect(root).toBeVisible({ timeout: 15_000 });
    await root.scrollIntoViewIfNeeded();
    const editBtn = this.sectionEditButton(section);
    if (await editBtn.isVisible().catch(() => false)) {
      try {
        await editBtn.click({ timeout: 8_000 });
      } catch {
        await editBtn.click({ timeout: 8_000, force: true });
      }
    }
    // Party companion ids (#identifierTextualCode / scheme) sit under collapsed groups on Copy.
    // Do not expand Document/Invoice/etc. — that surfaces empty required fields and blocks Save.
    if (section === "seller" || section === "buyer") {
      const collapsed = root.locator(
        "button.collapsable-toggle-btn[aria-expanded='false']"
      );
      const collapsedCount = await collapsed.count();
      for (let i = 0; i < collapsedCount; i++) {
        await collapsed.nth(i).click({ timeout: 5_000 }).catch(() => {});
      }
    }
    const persistName = this.persistButtonName(entry, section);
    await expect(
      this.sectionFooter(section).getByRole("button", { name: persistName, exact: true }).first()
    ).toBeVisible({ timeout: 15_000 });
  }

  async clickSectionCommit(section: OmnUiSection, entry: OmnUiEntry = "create"): Promise<void> {
    await this.dismissOpenDropdown();
    const footer = this.sectionFooter(section);
    const name = this.persistButtonName(entry, section);
    const commit = footer.getByRole("button", { name, exact: true });
    await expect(commit.first()).toBeVisible({ timeout: 15_000 });
    await commit.first().click();
  }

  async clickDocumentSave(): Promise<void> {
    await this.clickSectionCommit("document", "create");
  }

  async clickDocumentUpdate(): Promise<void> {
    await this.clickSectionCommit("document", "edit");
  }

  async replaceInput(
    section: OmnUiSection,
    inputId: string,
    value: string,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    await this.expectLiveControlKind(section, inputId, "text", altInputIds);
    const literal = excelFormulaToUiValue(value) ?? "";
    if (isUiEmptyValue(literal)) {
      await this.clearInput(section, inputId, altInputIds);
      return;
    }
    const input = await this.resolveInput(section, inputId, altInputIds);
    await expect(input).toBeVisible({ timeout: 15_000 });
    if (isUiWhitespaceValue(literal)) {
      await this.clearInput(section, inputId, altInputIds);
      await input.click();
      await input.pressSequentially(literal, { delay: 15 });
      return;
    }
    await input.click({ clickCount: 3 }).catch(() => input.click());
    await input.fill(literal);
  }

  /** Set a value even when MUI leaves the input `disabled` (self-billed buyer Peppol). */
  async replaceInputForced(
    section: OmnUiSection,
    inputId: string,
    value: string,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    await this.expectLiveControlKind(section, inputId, "text", altInputIds);
    const literal = excelFormulaToUiValue(value) ?? "";
    const input = await this.resolveInput(section, inputId, altInputIds);
    await expect(input).toBeVisible({ timeout: 15_000 });
    if (!(await input.isDisabled().catch(() => false))) {
      await this.replaceInput(section, inputId, literal, altInputIds);
      return;
    }
    await input.evaluate((el, next) => {
      const node = el as HTMLInputElement;
      const descriptor = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      );
      descriptor?.set?.call(node, next);
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
    }, literal);
  }

  async replaceInputById(inputId: string, value: string): Promise<void> {
    await this.replaceInput("document", inputId, value);
  }

  async clearInput(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    const input = await this.resolveInput(section, inputId, altInputIds);
    await expect(input).toBeVisible({ timeout: 15_000 });
    const autoClear = this.autocompleteRoot(section, input)
      .locator(".MuiAutocomplete-clearIndicator")
      .first();
    if ((await autoClear.count()) > 0 && (await autoClear.isEnabled().catch(() => false))) {
      await autoClear.click({ force: true }).catch(() => {});
    }
    const current = await input.inputValue().catch(() => "");
    if (!current) {
      await input.fill("");
      return;
    }
    await input.click({ clickCount: 3 }).catch(() => input.click());
    await input.press("Control+A").catch(() => {});
    await input.press("Backspace").catch(() => {});
    await input.fill("");
  }

  async clearInputById(inputId: string): Promise<void> {
    await this.clearInput("document", inputId);
  }

  async readInputValue(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<string> {
    const input = await this.findInput(section, inputId, altInputIds);
    if (!input) return "";
    return (await input.inputValue().catch(() => "")).trim();
  }

  async isInputDisabled(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<boolean> {
    const input = await this.findInput(section, inputId, altInputIds);
    if (!input) return true;
    return input.isDisabled().catch(() => false);
  }

  async expectInputDisabled(
    section: OmnUiSection,
    inputId: string,
    disabled: boolean,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    const input = await this.resolveInput(section, inputId, altInputIds);
    await expect(input).toBeVisible({ timeout: 15_000 });
    if (disabled) {
      await expect(input).toBeDisabled();
    } else {
      await expect(input).toBeEnabled();
    }
  }

  async fillInvoiceNumber(value: string): Promise<void> {
    const input = await this.resolveInput("document", "invNum");
    await expect(input).toBeVisible({ timeout: 15_000 });
    const current = (await input.inputValue().catch(() => "")).trim();
    if (current) {
      await this.clearInput("document", "invNum");
    }
    await input.click({ force: true });
    await input.fill(value);
    if ((await input.inputValue()).trim() !== value) {
      await this.clearInput("document", "invNum");
      await input.click({ force: true });
      await input.pressSequentially(value, { delay: 15 });
    }
    await expect(input).toHaveValue(value, { timeout: 5_000 });
  }

  async fillDate(
    section: OmnUiSection,
    inputId: string,
    isoDate: string,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    await this.expectLiveControlKind(section, inputId, "date", altInputIds);
    const hidden = await this.resolveInput(section, inputId, altInputIds);
    if (!isoDate) {
      await hidden.evaluate((el, value) => {
        const input = el as HTMLInputElement;
        const descriptor = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value"
        );
        descriptor?.set?.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }, isoDate);
      return;
    }
    const current = (await hidden.inputValue().catch(() => "")).trim();
    if (current === isoDate) return;
    const parts = isoDate.split("-");
    const now = new Date();
    const isToday =
      parts.length === 3 &&
      Number(parts[0]) === now.getFullYear() &&
      Number(parts[1]) === now.getMonth() + 1 &&
      Number(parts[2]) === now.getDate();
    const root = this.fieldRoot(section, hidden);
    // Live Create: hidden `#invDate` is often already today. Calendar aria-label is
    // "Choose date, selected date is Sep 11, 2026" — not exact "Choose date".
    if (isToday) {
      const popper = this.page.locator(".MuiPickerPopper-root");
      if (!(await popper.isVisible().catch(() => false))) {
        await root.getByRole("button", { name: /Choose date/i }).click({
          timeout: 15_000,
        });
      }
      const today = popper.locator("[aria-current='date']");
      await expect(today).toBeVisible({ timeout: 15_000 });
      await today.click();
      await expect(popper).toBeHidden({ timeout: 15_000 });
      return;
    }
    await this.pickCalendarDate(root, isoDate);
  }

  /** Open this field's calendar and choose the day. Hidden-input writes leave YYYY-MM-DD in place. */
  private async pickCalendarDate(root: Locator, isoDate: string): Promise<void> {
    const [yearText, monthText, dayText] = isoDate.split("-");
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const popper = this.page.locator(".MuiPickerPopper-root").last();
    if (!(await popper.isVisible().catch(() => false))) {
      await root.getByRole("button", { name: /Choose date/i }).click({ timeout: 15_000 });
    }
    await expect(popper).toBeVisible({ timeout: 15_000 });
    const wanted = new Date(year, month - 1, day).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    // MUI keeps adjacent months in one grid. Day text "10" matches every slide.
    // data-timestamp is local midnight, so 10 Jan 2026 is one button.
    const stamp = new Date(year, month - 1, day).getTime();
    const dayButton = popper.locator(`button.MuiPickersDay-root[data-timestamp="${stamp}"]`);
    for (let step = 0; step < 24; step++) {
      if ((await dayButton.count()) === 1 && (await dayButton.isVisible().catch(() => false))) {
        break;
      }
      const header = await this.visibleCalendarHeader(popper);
      if (header === wanted && (await dayButton.count()) === 1) break;
      const headerDate = Date.parse(`${header} 1`);
      const goNext = Number.isNaN(headerDate) || headerDate < new Date(year, month - 1, 1).getTime();
      const moved = await this.clickVisibleCalendarNav(
        popper,
        goNext ? /Next month/i : /Previous month/i
      );
      if (!moved) break;
    }
    await expect(dayButton, `calendar day ${isoDate} should be visible`).toBeVisible({
      timeout: 10_000,
    });
    if (await dayButton.isDisabled()) {
      throw new Error(
        `calendar day ${isoDate} is disabled. Only enabled days in ${wanted} can be selected.`
      );
    }
    await dayButton.click();
    await expect(popper).toBeHidden({ timeout: 15_000 });
  }

  /** First visible month label. Several slides share `.MuiPickersCalendarHeader-label`. */
  private async visibleCalendarHeader(popper: Locator): Promise<string> {
    const headers = popper.locator(".MuiPickersCalendarHeader-label");
    const count = await headers.count();
    for (let i = 0; i < count; i++) {
      const header = headers.nth(i);
      if (!(await header.isVisible().catch(() => false))) continue;
      return (await header.innerText()).replace(/\s+/g, " ").trim();
    }
    return "";
  }

  /** Click the visible month arrow. Hidden slides also expose Next/Previous. */
  private async clickVisibleCalendarNav(popper: Locator, name: RegExp): Promise<boolean> {
    const buttons = popper.getByRole("button", { name });
    const count = await buttons.count();
    for (let i = 0; i < count; i++) {
      const button = buttons.nth(i);
      if (!(await button.isVisible().catch(() => false))) continue;
      if (await button.isDisabled().catch(() => true)) continue;
      await button.click({ timeout: 5_000 });
      return true;
    }
    return false;
  }

  async fillDateById(inputId: string, isoDate: string): Promise<void> {
    await this.fillDate("document", inputId, isoDate);
  }

  async clearDate(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    await this.expectLiveControlKind(section, inputId, "date", altInputIds);
    const input = await this.resolveInput(section, inputId, altInputIds);
    const root = this.fieldRoot(section, input);
    const clear = root.getByRole("button", { name: /clear/i }).or(root.locator('button[title="Clear"]'));
    if ((await clear.count()) > 0 && (await clear.first().isVisible().catch(() => false))) {
      await clear.first().click();
      return;
    }
    await this.fillDate(section, inputId, "", altInputIds);
  }

  async clearDateById(inputId: string): Promise<void> {
    await this.clearDate("document", inputId);
  }

  private foldAutocompleteLabel(value: string): string {
    return value.trim().toLowerCase().replace(/[- ]+/g, " ");
  }

  /** Combobox options are the short UI label, not the Excel ICD agency string. */
  private readonly omanVatinSchemeOption =
    /Oman Value Added Tax Identification Number \(VATIN\)/i;

  /**
   * Excel Item Type is "Services". The Create Invoice list option is "Service".
   * Typing "Services" filters the list to "No options" and the listbox never opens.
   */
  private toUiItemTypeOption(
    inputId: string,
    altInputIds: readonly string[],
    option: string | RegExp
  ): string | RegExp {
    const isItemType = inputId === "itemType" || altInputIds.includes("itemType");
    if (!isItemType || typeof option !== "string") return option;
    if (/^services$/i.test(option.trim())) return "Service";
    return option;
  }

  private autocompleteFilterText(option: string): string {
    // Full "Oman Value Added Tax Identification Number (VATIN)" (or ICD agency
    // suffix) filters the MUI list to empty — seller/buyer scheme search uses
    // the distinctive token only.
    if (this.omanVatinSchemeOption.test(option)) return "VATIN";
    return option;
  }

  private autocompleteOptionMatcher(option: string | RegExp): string | RegExp {
    if (typeof option === "string" && this.omanVatinSchemeOption.test(option)) {
      return this.omanVatinSchemeOption;
    }
    return option;
  }

  private autocompleteValueMatches(current: string, option: string | RegExp): boolean {
    if (typeof option !== "string") return option.test(current);
    if (this.omanVatinSchemeOption.test(option)) {
      return this.omanVatinSchemeOption.test(current);
    }
    return (
      current === option || this.foldAutocompleteLabel(current) === this.foldAutocompleteLabel(option)
    );
  }

  private async autocompleteOption(
    listbox: Locator,
    option: string | RegExp
  ): Promise<Locator> {
    if (typeof option !== "string") {
      return listbox.getByRole("option", { name: option });
    }
    // exact: "Credit note" must not match "Factored credit note". Hyphen fold
    // covers "Self billed credit note" vs "Self-billed credit note". Substring
    // is last for ICD-prefixed Peppol labels ("0248: Oman … (VATIN)").
    const exact = listbox.getByRole("option", { name: option, exact: true });
    if ((await exact.count()) > 0) return exact;
    const folded = option
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/[- ]+/g, "[- ]");
    const hyphenFold = listbox.getByRole("option", { name: new RegExp(`^${folded}$`, "i") });
    if ((await hyphenFold.count()) > 0) return hyphenFold;
    return listbox.getByRole("option", { name: option });
  }

  async selectAutocomplete(
    section: OmnUiSection,
    inputId: string,
    option: string | RegExp,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    option = this.toUiItemTypeOption(inputId, altInputIds, option);
    await this.expectLiveControlKind(section, inputId, "autocomplete", altInputIds);
    const input = await this.resolveInput(section, inputId, altInputIds);
    await expect(input).toBeVisible({ timeout: 15_000 });
    const current = (await input.inputValue().catch(() => "")).trim();
    if (this.autocompleteValueMatches(current, option)) {
      return;
    }
    // Buyer Peppol stays disabled until country schemes load. The disabled popup
    // icon has pointer-events:none and is overlay-intercepted — clicking it hangs
    // until the test timeout.
    await expect(
      input,
      `${section} #${inputId} should be enabled before selecting`
    ).toBeEnabled({ timeout: 15_000 });
    // MUI keeps the previous option until the clear (X) is used. fill() over a
    // prefilled Invoice Type / Transaction Type does not commit a new value.
    if (current) {
      await this.clearInput(section, inputId, altInputIds);
      await this.dismissOpenDropdown();
    }
    await input.click();
    const optionMatcher = this.autocompleteOptionMatcher(option);
    if (typeof option === "string") {
      await input.fill(this.autocompleteFilterText(option));
    }
    const listbox = this.page.locator('[role="listbox"]').last();
    if (!(await listbox.isVisible().catch(() => false))) {
      await input.press("ArrowDown");
    }
    await expect(listbox).toBeVisible({ timeout: 15_000 });
    const choice = await this.autocompleteOption(listbox, optionMatcher);
    await expect(choice.first()).toBeVisible({ timeout: 15_000 });
    try {
      await choice.first().click({ timeout: 5_000 });
    } catch {
      await choice.first().click({ force: true, timeout: 5_000 });
    }
    await this.dismissOpenDropdown();
    const selected = (await input.inputValue().catch(() => "")).trim();
    if (typeof option === "string") {
      expect(
        this.autocompleteValueMatches(selected, option) || selected.includes(option),
        `${section} #${inputId} should contain ${option}`
      ).toBe(true);
    } else {
      expect(selected, `${section} #${inputId} should match ${option}`).toMatch(option);
    }
  }

  /**
   * Invoice Type is a single-select. Do not fill() — that only types into the
   * combobox, so the header stays on the previous type and txn options stay gated.
   */
  async selectInvoiceType(option: string): Promise<void> {
    await this.expectLiveControlKind("document", "invType", "autocomplete");
    const input = await this.resolveInput("document", "invType");
    await expect(input).toBeVisible({ timeout: 15_000 });
    await expect(
      input,
      "document #invType should be enabled before selecting"
    ).toBeEnabled({ timeout: 15_000 });
    const current = (await input.inputValue().catch(() => "")).trim();
    if (current) {
      await this.clearInput("document", "invType");
      await this.dismissOpenDropdown();
    }
    await input.click();
    await input.pressSequentially(option, { delay: 20 });
    // Same MUI listbox id pattern as live `#invTxnType-listbox`.
    const listbox = this.page.locator("#invType-listbox");
    if (!(await listbox.isVisible().catch(() => false))) {
      await input.press("ArrowDown");
    }
    await expect(listbox).toBeVisible({ timeout: 15_000 });
    const choice = (await this.autocompleteOption(listbox, option)).first();
    await expect(choice, `invType option ${option} should be visible`).toBeVisible({
      timeout: 15_000,
    });
    await choice.hover();
    await this.page.keyboard.press("Enter");
    // Single-select commits when the listbox closes. Escape undoes it:
    // combobox text can show the new type while the header stays Commercial.
    await expect(listbox).toBeHidden({ timeout: 10_000 });
    const selected = (await input.inputValue().catch(() => "")).trim();
    expect(
      this.autocompleteValueMatches(selected, option) || selected.includes(option),
      `document #invType should contain ${option}`
    ).toBe(true);
  }

  /**
   * Invoice Transaction Type is a checkbox multi-select (`#invTxnType-listbox`).
   * Do not fill() the combobox — the input stays `value=""` and Save fails.
   * Always clear prefilled chips first (Copy/Edit default Full Tax, or leftovers
   * after Invoice Type reselect) so Allowed/Not Allowed options match only the
   * types we select next — otherwise Summary/Third-party stay enabled under Full Tax
   * while Simplified Tax Invoice cases (IBR-149-OM) expect them disabled.
   * Simplified and Full Tax are mutually exclusive: never leave Full Tax checked
   * when Simplified is in the wanted set (Copy often keeps Full Tax chips).
   * Selected truth is `aria-selected` on the option, not `checked` on the inner
   * checkbox (Simplified may show a visual check without `checked=""`).
   * Close the list with Tab, never Escape — Escape cancels the multi-select
   * and drops every chip (Import of Goods, Export, Summary, and the rest).
   */
  async selectTransactionTypes(labels: readonly string[]): Promise<void> {
    const unique = [...new Set(labels.map((label) => label.trim()).filter(Boolean))];
    const wantsSimplified = unique.includes("Simplified Tax Invoice");
    const wanted = wantsSimplified
      ? unique.filter((label) => label !== OMN_UI_TXN_FULL_TAX)
      : unique;
    if (wanted.length === 0) return;
    await this.expectLiveControlKind("document", "invTxnType", "autocomplete");
    const input = this.invTxnTypeCombobox;
    await expect(input).toBeVisible({ timeout: 15_000 });
    await expect(
      input,
      "document Invoice Transaction Type combobox should be enabled before selecting"
    ).toBeEnabled({ timeout: 15_000 });
    await this.clearInvTxnTypeChips();
    const listbox = this.invTxnTypeListbox;
    await this.openInvTxnTypeListbox();
    if (wantsSimplified) {
      const fullTax = (await this.autocompleteOption(listbox, OMN_UI_TXN_FULL_TAX)).first();
      if (
        (await fullTax.count()) > 0 &&
        (await fullTax.getAttribute("aria-selected")) === "true"
      ) {
        const fullTaxText = fullTax.getByText(OMN_UI_TXN_FULL_TAX, { exact: true });
        if ((await fullTaxText.count()) > 0) {
          await fullTaxText.click({ timeout: 5_000 });
        } else {
          await fullTax.click({ timeout: 5_000 });
        }
        await this.openInvTxnTypeListbox();
      }
    }
    for (const label of wanted) {
      await this.openInvTxnTypeListbox();
      const optionOf = async () => (await this.autocompleteOption(listbox, label)).first();
      let choice = await optionOf();
      await expect(choice, `invTxnType option ${label} should be visible`).toBeVisible({
        timeout: 15_000,
      });
      if ((await choice.getAttribute("aria-disabled")) === "true") {
        await expect
          .poll(
            async () => {
              await this.openInvTxnTypeListbox();
              const row = await optionOf();
              return (await row.getAttribute("aria-disabled")) !== "true";
            },
            {
              timeout: 15_000,
              message: `invTxnType option "${label}" should enable after Invoice Type commit`,
            }
          )
          .toBe(true)
          .catch(async () => {
            await this.openInvTxnTypeListbox();
            const enabled = await listbox.getByRole("option").evaluateAll((nodes) =>
              nodes
                .filter((node) => node.getAttribute("aria-disabled") !== "true")
                .map((node) => (node.textContent ?? "").replace(/\s+/g, " ").trim())
                .filter(Boolean)
            );
            await this.closeInvTxnTypeListbox();
            throw new Error(
              `invTxnType option "${label}" is disabled. Enabled: ${enabled.join(", ") || "(none)"}`
            );
          });
        choice = await optionOf();
      }
      if ((await choice.getAttribute("aria-selected")) === "true") continue;
      await choice.scrollIntoViewIfNeeded();
      await choice.hover();
      // MUI multi-select listens on the <li>. Clicks on the inner checkbox /
      // span.checkmarks succeed in Playwright but do not toggle aria-selected.
      const optionText = choice.getByText(label, { exact: true });
      if ((await optionText.count()) > 0) {
        await optionText.click({ timeout: 5_000 });
      } else {
        await choice.click({ timeout: 5_000 });
      }
      if ((await (await optionOf()).getAttribute("aria-selected")) !== "true") {
        await (await optionOf()).hover();
        await this.page.keyboard.press("Space");
      }
      await expect
        .poll(
          async () => {
            await this.openInvTxnTypeListbox();
            const row = await optionOf();
            return row.getAttribute("aria-selected");
          },
          {
            timeout: 10_000,
            message: `invTxnType "${label}" should be selected`,
          }
        )
        .toBe("true");
    }
    await this.closeInvTxnTypeListbox();
    const chips = this.invTxnTypeRoot.locator(".MuiAutocomplete-tag");
    for (const label of wanted) {
      const chip = chips.filter({ hasText: label }).first();
      if (await chip.isVisible().catch(() => false)) continue;
      // MUI limitTags collapses the rest into "+1". The option stays selected.
      await this.openInvTxnTypeListbox();
      const selected = await (await this.autocompleteOption(this.invTxnTypeListbox, label))
        .first()
        .getAttribute("aria-selected");
      await this.closeInvTxnTypeListbox();
      expect(
        selected,
        `invTxnType "${label}" should remain selected after closing the listbox`
      ).toBe("true");
    }
  }

  /**
   * After an applicable transaction type is checked, a forbidden partner
   * stays `aria-disabled` (IBR-138-OM … IBR-149-OM). Do not Save for that.
   */
  async expectTransactionTypesDisabled(labels: readonly string[]): Promise<void> {
    const wanted = [...new Set(labels.map((label) => label.trim()).filter(Boolean))];
    if (wanted.length === 0) return;
    await this.expectLiveControlKind("document", "invTxnType", "autocomplete");
    await expect(this.invTxnTypeCombobox).toBeVisible({ timeout: 15_000 });
    const listbox = this.invTxnTypeListbox;
    await this.openInvTxnTypeListbox();
    for (const label of wanted) {
      await expect
        .poll(
          async () => {
            await this.openInvTxnTypeListbox();
            const choice = (await this.autocompleteOption(listbox, label)).first();
            if (!(await choice.isVisible().catch(() => false))) return null;
            return choice.getAttribute("aria-disabled");
          },
          {
            timeout: 15_000,
            message: `invTxnType option "${label}" should be disabled for this combination`,
          }
        )
        .toBe("true");
    }
    await this.closeInvTxnTypeListbox();
  }

  /**
   * Edit/Copy keep chips (e.g. Full Tax + Self-billed). Clear-all first, then
   * each chip delete icon, so the next select is only the wanted types.
   */
  private async clearInvTxnTypeChips(): Promise<void> {
    const clearAll = this.invTxnTypeRoot.locator(".MuiAutocomplete-clearIndicator").first();
    if (await clearAll.isVisible().catch(() => false)) {
      await clearAll.click({ force: true, timeout: 5_000 }).catch(() => {});
      await this.dismissOpenDropdown();
    }
    const chips = this.invTxnTypeRoot.locator(".MuiAutocomplete-tag");
    for (let i = 0; i < 20; i++) {
      const chip = chips.first();
      if ((await chip.count()) === 0) break;
      if (!(await chip.isVisible().catch(() => false))) break;
      await chip.locator(".MuiChip-deleteIcon").click({ force: true, timeout: 5_000 }).catch(() => {});
      await this.dismissOpenDropdown();
    }
  }

  private async openInvTxnTypeListbox(): Promise<void> {
    if (await this.invTxnTypeListbox.isVisible().catch(() => false)) return;
    await this.invTxnTypeCombobox.click();
    if (!(await this.invTxnTypeListbox.isVisible().catch(() => false))) {
      await this.invTxnTypeCombobox.press("ArrowDown");
    }
    await expect(this.invTxnTypeListbox).toBeVisible({ timeout: 15_000 });
  }

  /**
   * MUI multi-select treats Escape as cancel and clears the chips. Tab commits
   * the checked types (Import of Goods, Export, Summary, …) and closes the list.
   */
  private async closeInvTxnTypeListbox(): Promise<void> {
    if (!(await this.invTxnTypeListbox.isVisible().catch(() => false))) return;
    await this.invTxnTypeCombobox.press("Tab");
    if (await this.invTxnTypeListbox.isVisible().catch(() => false)) {
      await this.page.keyboard.press("Tab");
    }
    await expect(this.invTxnTypeListbox).toBeHidden({ timeout: 10_000 });
  }

  async selectAutocompleteById(inputId: string, option: string | RegExp): Promise<void> {
    await this.selectAutocomplete("document", inputId, option);
  }

  async selectFirstAutocomplete(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    await this.expectLiveControlKind(section, inputId, "autocomplete", altInputIds);
    const input = await this.resolveInput(section, inputId, altInputIds);
    await expect(input).toBeVisible({ timeout: 15_000 });
    await input.click();
    const listbox = this.page.locator('[role="listbox"]').last();
    await expect(listbox).toBeVisible({ timeout: 15_000 });
    const choice = listbox.getByRole("option").first();
    await expect(choice).toBeVisible({ timeout: 15_000 });
    await choice.click();
    await this.dismissOpenDropdown();
  }

  async clearAutocomplete(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    await this.expectLiveControlKind(section, inputId, "autocomplete", altInputIds);
    await this.clearInput(section, inputId, altInputIds);
    await this.dismissOpenDropdown();
  }

  async typeWhitespace(
    section: OmnUiSection,
    inputId: string,
    spaces: string,
    altInputIds: readonly string[] = []
  ): Promise<void> {
    await this.expectLiveControlKind(section, inputId, "autocomplete", altInputIds);
    const literal = excelFormulaToUiValue(spaces) ?? spaces;
    await this.clearInput(section, inputId, altInputIds);
    const input = await this.resolveInput(section, inputId, altInputIds);
    await input.click();
    await input.pressSequentially(literal, { delay: 15 });
    await this.dismissOpenDropdown();
  }

  async clearAutocompleteById(inputId: string): Promise<void> {
    await this.clearAutocomplete("document", inputId);
  }

  async selectFirstNonOmrCurrency(): Promise<void> {
    await this.expectLiveControlKind("document", "invCurrCode", "autocomplete");
    const input = await this.resolveInput("document", "invCurrCode");
    await expect(input).toBeVisible({ timeout: 15_000 });
    await input.click();
    const listbox = this.page.locator('[role="listbox"]').last();
    await expect(listbox).toBeVisible({ timeout: 15_000 });
    const foreign = listbox
      .getByRole("option")
      .filter({ hasNotText: /rial omani/i })
      .first();
    await expect(foreign).toBeVisible({ timeout: 15_000 });
    await foreign.click();
    await this.dismissOpenDropdown();
  }

  async dismissOpenDropdown(): Promise<void> {
    const popper = this.page.locator(".MuiAutocomplete-popper, [role='listbox']").first();
    if (await popper.isVisible().catch(() => false)) {
      await this.page.keyboard.press("Escape");
      await expect(popper).toBeHidden({ timeout: 5_000 }).catch(() => {});
    }
  }

  async openItemEditor(preferExistingRow: boolean): Promise<void> {
    if (await this.itemModal().isVisible().catch(() => false)) {
      return;
    }
    const section = this.section("item");
    await expect(section).toBeVisible({ timeout: 15_000 });
    if (preferExistingRow) {
      await this.keepOnlyFirstItemRow();
      const row = this.itemTableBodyRows().first();
      await expect(row).toBeVisible({ timeout: 15_000 });
      const editIcon = this.itemRowEditIcon(row);
      await expect(editIcon).toBeVisible({ timeout: 15_000 });
      await editIcon.click();
      await expect(this.itemModal()).toBeVisible({ timeout: 15_000 });
      return;
    }
    const add = section.getByRole("button", { name: "Add Item", exact: true });
    await expect(add).toBeVisible({ timeout: 15_000 });
    await add.scrollIntoViewIfNeeded();
    await add.click();
    await expect(this.itemModal()).toBeVisible({ timeout: 15_000 });
  }

  /**
   * Item dialog persist control. Label lives in `.btn-children` (not always
   * the button accessible name). Create and Copy are a new invoice (**Add**).
   * Edit of an existing invoice uses **Update**. Copy may show either when
   * the copied line is opened with the pencil.
   */
  private itemModalCommitButton(entry: OmnUiEntry): Locator {
    const label =
      entry === "edit" ? /^Update$/ : entry === "copy" ? /^(Add|Update)$/ : /^Add$/;
    const footer = this.itemModal().locator(
      "form.form-container .form-action-footer, .form-action-footer, .modal-footer, .form-footer"
    );
    return footer
      .locator("button.base-btn")
      .filter({ has: this.page.locator(".btn-children", { hasText: label }) })
      .or(footer.getByRole("button", { name: label }))
      .first();
  }

  async clickItemCommit(entry: OmnUiEntry = "create"): Promise<void> {
    await this.dismissOpenDropdown();
    const commit = this.itemModalCommitButton(entry);
    await expect(commit).toBeVisible({ timeout: 15_000 });
    await commit.scrollIntoViewIfNeeded();
    await commit.click();
  }

  /** Snapshot labels: Line Item VAT Amount / Total Amount Including VAT. */
  async replaceLabeledItemText(label: string, value: string): Promise<void> {
    const input = this.itemModal().getByRole("textbox", { name: label, exact: true });
    if ((await input.count()) === 0) return;
    await expect(input.first()).toBeVisible({ timeout: 15_000 });
    await input.first().fill(value);
  }

  /** Invoice Details labels such as Taxable Amount (OMR). Skip missing or disabled. */
  async replaceLabeledSectionText(
    section: OmnUiSection,
    label: string,
    value: string
  ): Promise<void> {
    const root = this.scope(section);
    const exact = root.getByRole("textbox", { name: label, exact: true });
    const labeled = root.getByLabel(label, { exact: true });
    const input =
      (await exact.count()) > 0
        ? exact.first()
        : (await labeled.count()) > 0
          ? labeled.first()
          : root.getByRole("textbox", { name: new RegExp(label, "i") }).first();
    if ((await input.count()) === 0) return;
    if (await input.isDisabled().catch(() => true)) return;
    await expect(input).toBeVisible({ timeout: 15_000 });
    await input.click({ clickCount: 3 }).catch(() => input.click());
    await input.fill(value);
  }

  /**
   * VAT breakdown inputs (`#taxAmtStandardRate`, `#taxableAmtStandardRate`) are
   * not rendered on Edit. Fill them only when the nodes are actually present.
   */
  async fillInvoicePerTaxTypeAmounts(
    taxAmount: string,
    taxableAmount: string
  ): Promise<void> {
    if ((await this.findInput("invoice", "taxAmtStandardRate")) === null) return;
    await this.replaceInput("invoice", "taxAmtStandardRate", taxAmount);
    if ((await this.findInput("invoice", "taxableAmtStandardRate")) === null) return;
    await this.replaceInput("invoice", "taxableAmtStandardRate", taxableAmount);
  }

  /** First item row, Total Invoice Line VAT Amount (column after allowance). */
  async readFirstItemLineVatAmount(): Promise<number | null> {
    const row = this.itemTableBodyRows().first();
    if ((await row.count()) === 0) return null;
    const raw = (await row.locator("td").nth(6).innerText().catch(() => "")).replace(/,/g, "").trim();
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }

  async readLabeledSectionValue(section: OmnUiSection, label: string): Promise<string> {
    const root = this.scope(section);
    const box = root.getByRole("textbox", { name: label, exact: true });
    if ((await box.count()) > 0) {
      return (await box.first().inputValue().catch(() => "")).trim();
    }
    const named = root.getByLabel(label, { exact: true });
    if ((await named.count()) > 0) {
      const typed = (await named.first().inputValue().catch(() => "")).trim();
      if (typed) return typed;
      return (await named.first().innerText().catch(() => "")).trim();
    }
    return "";
  }

  async selectLabeledCombobox(
    section: OmnUiSection,
    label: string,
    option: string
  ): Promise<void> {
    const input = this.scope(section).getByRole("combobox", { name: label, exact: true }).first();
    if ((await input.count()) === 0) return;
    const current = (await input.inputValue().catch(() => "")).trim();
    if (this.autocompleteValueMatches(current, option) || current.includes(option)) {
      return;
    }
    if (!(await input.isEnabled().catch(() => false))) return;
    await input.click();
    await input.fill(this.autocompleteFilterText(option));
    const listbox = this.page.locator('[role="listbox"]').last();
    if (!(await listbox.isVisible().catch(() => false))) {
      await input.press("ArrowDown");
    }
    await expect(listbox).toBeVisible({ timeout: 15_000 });
    const choice = await this.autocompleteOption(listbox, this.autocompleteOptionMatcher(option));
    await expect(choice.first()).toBeVisible({ timeout: 15_000 });
    try {
      await choice.first().click({ timeout: 5_000 });
    } catch {
      await choice.first().click({ force: true, timeout: 5_000 });
    }
    await this.dismissOpenDropdown();
  }

  async readFieldError(
    section: OmnUiSection,
    inputId: string,
    altInputIds: readonly string[] = []
  ): Promise<string> {
    const ids = [inputId, ...altInputIds];
    for (const id of ids) {
      const scoped = this.scope(section).locator(this.byDomIdSelector(`${id}-helper-text`));
      if ((await scoped.count()) > 0 && (await scoped.first().isVisible().catch(() => false))) {
        return (await scoped.first().innerText()).trim();
      }
    }
    return this.dashboard.readVisibleEditValidationMessageWithFallback();
  }

  private sectionReadOnly(section: OmnUiSection): Locator {
    return this.section(section)
      .locator(".input-box-container.read-only, .display-inline.read-only-field")
      .first();
  }

  /** After a valid Save/Update the section switches to read-only display. */
  async expectSectionSavedReadOnly(section: OmnUiSection): Promise<void> {
    if (section === "item") {
      await expect(this.itemModal()).toBeHidden({ timeout: 15_000 });
      return;
    }
    // Do not .or(Edit): when Save succeeds both Edit and read-only exist → strict mode violation.
    await expect(this.sectionReadOnly(section)).toBeVisible({ timeout: 15_000 });
  }

  /** Invalid Save/Update keeps the section in edit mode with the field error. */
  async expectSectionNotSaved(section: OmnUiSection, entry: OmnUiEntry): Promise<void> {
    if (section === "item") {
      await expect(this.itemModal()).toBeVisible();
      return;
    }
    await expect(this.sectionReadOnly(section)).toHaveCount(0);
    const name = this.persistButtonName(entry, section);
    await expect(
      this.sectionFooter(section).getByRole("button", { name, exact: true })
    ).toBeVisible();
  }

  /**
   * Section **7. Attachment Details** (`section[data-id="7"]`).
   * Upload zone and file list are siblings under `.attachment-main`.
   */
  attachmentSection(): Locator {
    return this.page.locator('section.invoice-content-section[data-id="7"]');
  }

  private attachmentMain(): Locator {
    return this.attachmentSection().locator(".attachment-container .attachment-main");
  }

  /** Drag & Drop / Add Files zone (`div.upload-section[draggable="true"]`). */
  attachmentUploadZone(): Locator {
    return this.attachmentMain().locator('> .upload-section[draggable="true"]');
  }

  attachmentFileInput(): Locator {
    return this.attachmentUploadZone().locator("input#file-input.hidden-input");
  }

  attachmentAddFilesLabel(): Locator {
    return this.attachmentUploadZone().locator('label.file-button[for="file-input"]');
  }

  /** Listed attachment chips (`div.uploaded-files`). */
  attachmentUploadedFiles(): Locator {
    return this.attachmentMain().locator("> .uploaded-files");
  }

  attachmentFileRows(): Locator {
    return this.attachmentUploadedFiles().locator("> .file-details");
  }

  private documentMainScope(): Locator {
    return this.page.locator("main.invoice-content-container");
  }

  private async waitForCreateInvoiceIdle(timeoutMs = 20_000): Promise<void> {
    await waitForEInvoiceListValidatingGone(this.page, timeoutMs, {
      loaderStuckBeforeRefreshMs: 12_000,
      maxLoaderRefreshes: 1,
    });
  }

  async openFromUploadedInvoice(invoiceNumber: string): Promise<void> {
    await this.dashboard.refreshDashboardForInvoiceTable(invoiceNumber);
    await this.dashboard.openInvoiceEdit(invoiceNumber);
    await this.expectUploadedEditPageVisible();
    await this.waitForCreateInvoiceIdle();
  }

  async scrollToAttachmentSection(): Promise<void> {
    const main = this.documentMainScope();
    await expect(main).toBeVisible({ timeout: 30_000 });

    await main
      .evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      })
      .catch(() => undefined);
    await this.page
      .evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      .catch(() => undefined);

    const section = this.attachmentSection();
    await expect(
      section,
      "Expected Create Invoice section 7. Attachment Details after prior sections were saved"
    ).toBeVisible({ timeout: 45_000 });

    await section.scrollIntoViewIfNeeded({ timeout: 15_000 });

    await expect(
      section
        .locator('hr[data-content="7. Attachment Details"]')
        .or(section.locator("hr[data-content*='Attachment Details']")),
      "Expected Attachment Details heading inside section 7"
    ).toBeVisible({ timeout: 30_000 });
  }

  /**
   * Oman keeps Drag & Drop / Add Files visible after files are listed,
   * so another file can be added until the 10 MB total is reached.
   */
  async expectAttachmentUploadControlVisible(): Promise<void> {
    const zone = this.attachmentUploadZone();
    await expect(zone).toBeVisible({ timeout: 15_000 });
    await expect(zone.getByText("Drag & Drop", { exact: true })).toBeVisible();
    await expect(this.attachmentAddFilesLabel()).toBeVisible();
  }

  /** Empty Attachment Details: upload control shown and no file rows. */
  async expectAttachmentUploadZoneVisible(): Promise<void> {
    await this.expectAttachmentUploadControlVisible();
    await expect(this.attachmentUploadedFiles()).toHaveCount(0);
    await expect(this.attachmentFileRows()).toHaveCount(0);
  }

  attachedFileRow(fileName: string): Locator {
    return this.attachmentFileRows().filter({ hasText: fileName });
  }

  attachedFileName(fileName: string): Locator {
    return this.attachedFileRow(fileName).locator(".ellipsis-container .ellipsis-text", {
      hasText: fileName,
    });
  }

  async expectAttachedFilesListed(fileNames: string[]): Promise<void> {
    await expect(this.attachmentUploadedFiles()).toBeVisible({ timeout: 20_000 });
    await expect(
      this.attachmentFileRows(),
      `Expected ${fileNames.length} attached file row(s) under Attachment Details`
    ).toHaveCount(fileNames.length, { timeout: 20_000 });
    for (const name of fileNames) {
      await expect(
        this.attachedFileName(name).first(),
        `Expected attached file "${name}" in .ellipsis-text`
      ).toBeVisible({ timeout: 20_000 });
    }
  }

  async expectAttachmentsDisplayedInView(fileNames: string[]): Promise<void> {
    await this.scrollToAttachmentSection();
    await this.expectAttachedFilesListed(fileNames);
    for (const name of fileNames) {
      await expect(
        this.attachedFileRow(name).locator(".icon-hover-effect"),
        `View mode should not show remove cross for "${name}"`
      ).toHaveCount(0);
    }
  }

  attachmentRemoveConfirmModal(): Locator {
    return this.page.locator('[data-testid="modalBody"]').filter({
      hasText: /Are you sure you want remove the selected file/i,
    });
  }

  async expectAttachmentRemoveConfirmVisible(): Promise<void> {
    const modal = this.attachmentRemoveConfirmModal();
    await expect(modal).toBeVisible({ timeout: 15_000 });
    await expect(modal.getByRole("button", { name: "No", exact: true })).toBeVisible();
    await expect(modal.getByRole("button", { name: "Yes", exact: true })).toBeVisible();
  }

  async confirmAttachmentRemove(decision: "Yes" | "No" = "Yes"): Promise<void> {
    const modal = this.attachmentRemoveConfirmModal();
    await this.expectAttachmentRemoveConfirmVisible();
    await modal
      .locator(".btn-container")
      .getByRole("button", { name: decision, exact: true })
      .click();
    await expect(modal).toBeHidden({ timeout: 15_000 });
  }

  async removeAttachedFile(
    fileName: string,
    options?: { confirm?: "Yes" | "No" }
  ): Promise<void> {
    const confirm = options?.confirm ?? "Yes";
    const row = this.attachedFileRow(fileName).first();
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.locator(".icon-hover-effect").click();
    await this.confirmAttachmentRemove(confirm);
    if (confirm === "Yes") {
      await expect(
        this.attachedFileRow(fileName),
        `Attachment "${fileName}" should be removed after Yes`
      ).toHaveCount(0, { timeout: 15_000 });
    } else {
      await expect(this.attachedFileName(fileName).first()).toBeVisible({ timeout: 10_000 });
    }
  }

  async expectAttachmentRejectionMessage(errorPattern: RegExp): Promise<void> {
    const section = this.attachmentSection();
    const candidates = this.page
      .getByRole("alert")
      .or(this.page.locator(".MuiAlert-root, .Toastify__toast, [role='status']"))
      .or(this.page.getByRole("dialog"))
      .or(section.locator(".error, .error-message, .guidelines-container"))
      .or(this.page.getByText(errorPattern));
    await expect(
      candidates.filter({ hasText: errorPattern }).first(),
      `Expected attachment rejection matching ${errorPattern}`
    ).toBeVisible({ timeout: 20_000 });
  }

  /**
   * Choose attachment files. Returns the toast text when one appears.
   * Returns null when no toast is visible — callers must not fail on that.
   * Several paths in one call are one bulk upload and produce one toast.
   */
  async selectAttachmentFiles(...filePaths: string[]): Promise<string | null> {
    if (!filePaths.length) {
      throw new Error("selectAttachmentFiles: at least one file path is required");
    }
    await this.scrollToAttachmentSection();
    await this.expectAttachmentUploadControlVisible();
    const input = this.attachmentFileInput();
    await expect(input).toBeAttached({ timeout: 15_000 });
    await input.evaluate((element: HTMLInputElement) => {
      element.value = "";
    });
    await input.setInputFiles(filePaths);
    return this.dashboard.peekVisibleToastMessage({ timeoutMs: 3_000 });
  }

  createInvoicePageUpdateButton(): Locator {
    return this.page
      .locator(".btn-container .button-wrapper button.base-btn")
      .filter({ has: this.page.locator(".btn-children", { hasText: /^Update$/ }) })
      .or(
        this.page.locator(".btn-container button", {
          has: this.page.locator(".btn-children", { hasText: /^Update$/ }),
        })
      )
      .or(this.page.getByRole("button", { name: "Update", exact: true }))
      .first();
  }

  /**
   * Header persist on Create E-Invoice Details. Disabled until the form is complete.
   * Create and Copy show **Create**. Edit shows **Update**.
   */
  createInvoiceHeaderPersistButton(entry: OmnUiEntry = "create"): Locator {
    const label = entry === "edit" ? /^Update$/ : /^Create$/;
    return this.page
      .locator(".subscription-header .navigate-children .btn-container button.base-btn")
      .filter({ has: this.page.locator(".btn-children", { hasText: label }) })
      .first();
  }

  async clickCreateInvoiceHeaderPersist(entry: OmnUiEntry = "create"): Promise<void> {
    await this.waitForCreateInvoiceIdle();
    const persist = this.createInvoiceHeaderPersistButton(entry);
    await expect(persist).toBeVisible({ timeout: 30_000 });
    await expect(persist).toBeEnabled({ timeout: 60_000 });
    await persist.scrollIntoViewIfNeeded();
    await this.dismissOpenDropdown();
    await persist.click({ timeout: 12_000 });
  }

  createInvoicePageSubmitButton(): Locator {
    return this.page
      .locator(".btn-container .button-wrapper button.base-btn")
      .filter({ has: this.page.locator(".btn-children", { hasText: /^Submit$/ }) })
      .or(
        this.page.locator(".btn-container button", {
          has: this.page.locator(".btn-children", { hasText: /^Submit$/ }),
        })
      )
      .first();
  }

  async clickCreateInvoicePageUpdate(): Promise<void> {
    await this.waitForCreateInvoiceIdle();
    const update = this.createInvoicePageUpdateButton();
    await expect(update).toBeVisible({ timeout: 30_000 });
    await expect(update).toBeEnabled({ timeout: 30_000 });
    await update.scrollIntoViewIfNeeded();
    await this.dismissOpenDropdown();
    try {
      await update.click({ timeout: 12_000 });
    } catch {
      await update.click({ timeout: 12_000, force: true });
    }
  }

  async clickCreateInvoicePageSubmit(): Promise<void> {
    await this.waitForCreateInvoiceIdle();
    const submit = this.createInvoicePageSubmitButton();
    await expect(submit).toBeVisible({ timeout: 30_000 });
    await expect(submit).toBeEnabled({ timeout: 30_000 });
    await submit.scrollIntoViewIfNeeded();
    await this.dismissOpenDropdown();
    try {
      await submit.click({ timeout: 12_000 });
    } catch {
      await submit.click({ timeout: 12_000, force: true });
    }
  }

  async waitAfterAttachmentPersist(
    timeoutMs = 90_000
  ): Promise<"dashboard" | "edit"> {
    const deadline = Date.now() + timeoutMs;
    const started = Date.now();
    const upload = this.page.locator("#upload-invoice-btn").first();
    const update = this.createInvoicePageUpdateButton();
    const submit = this.createInvoicePageSubmitButton();

    while (Date.now() < deadline) {
      if (await upload.isVisible().catch(() => false)) {
        return "dashboard";
      }
      const url = this.page.url();
      if (!/einvoice\/edit/i.test(url) && /\/einvoice/i.test(url)) {
        if (await upload.isVisible().catch(() => false)) {
          return "dashboard";
        }
      }
      if (Date.now() - started >= 12_000 && /einvoice\/edit/i.test(url)) {
        const onEditShell =
          (await update.isVisible().catch(() => false)) ||
          (await submit.isVisible().catch(() => false));
        if (onEditShell) {
          return "edit";
        }
      }
      await this.page.waitForTimeout(1_000);
    }

    if (await upload.isVisible().catch(() => false)) {
      return "dashboard";
    }
    if (/einvoice\/edit/i.test(this.page.url())) {
      return "edit";
    }
    throw new Error(
      `After attachment Update/Submit: neither e-invoice dashboard nor edit shell within ${timeoutMs}ms (url=${this.page.url()})`
    );
  }
}
