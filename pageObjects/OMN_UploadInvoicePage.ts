/**
 * Upload invoice dialog: open modal, attach file, wait for completed/error UI, download error .xlsx.
 *
 * `waitForStatus` / `waitForAnyStatus` click the upload refresh icon every 1.5 seconds,
 * and reload the upload page every 2 minutes.
 * Error download races the file API response with Playwright's `download` event
 * (`downloadErrorFileViaClick`).
 */

import { Page, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import {
  type UploadTemplateUiMode,
  getExpectedUploadTemplateMode,
  labelForUploadTemplateMode,
} from '../Helpers/excel/uploadHelper';
import { parallelWorkerDashboardOpenOpts } from '../Helpers/worker/parallelWorkerSubmitIdentity';
import { waitForLocatorWithPageRefresh } from '../Helpers/waitForWithPageRefresh';
import { generatedFiles } from '../utils/excel/invoiceExcel';
import { DashboardPage } from './OMN_DashboardPage';

const SELECTORS = {
    uploadButton: '#upload-invoice-btn',
    fileInput: '#file-input',
    uploadTitle: '.upload-title',
    uploadContent: '.content',
    completedStatus: '.content span.completed, .content span.success',
    errorStatus: '.content span.error, .content span.failed',
    refreshIcon: 'span.refresh-icon.icon-hover-effect',
    downloadErrorIcon: '#download-error-file',
    currentSelection: '.current-selection',
    changeMappingButton: '.change-mapping-btn button',
    templateInput: '#template',
    templateListbox: '#template-listbox',
    templateAutocompleteRoot: '.MuiAutocomplete-root',
} as const;

const DOWNLOAD_RESPONSE_TIMEOUT_MS = 30000;
const DEFAULT_UPLOAD_STATUS_TIMEOUT_MS = 5 * 60 * 1000;
const UPLOAD_STATUS_POLL_MS = 500;
/** Click the upload-history refresh icon while the row is still pending. */
const UPLOAD_STATUS_REFRESH_CLICK_MS = 1500;
/** Look for completed/error, then reload the upload page and look again. */
const UPLOAD_STATUS_PAGE_REFRESH_MS = 2 * 60 * 1000;
const UPLOAD_STATUS_TIMEOUT_MS = (() => {
    const raw = process.env.UPLOAD_STATUS_TIMEOUT_MS?.trim();
    if (!raw) {
        return DEFAULT_UPLOAD_STATUS_TIMEOUT_MS;
    }
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 60_000
        ? n
        : DEFAULT_UPLOAD_STATUS_TIMEOUT_MS;
})();

export class UploadInvoicePage {

    /** Exact status text from the last completed/error poll. */
    private lastStatusLabel = '';

    private page: Page;

    constructor(page: Page) {
        this.page = page;
    }

    
    private uploadButton = () => this.page.locator(SELECTORS.uploadButton);

    private fileInput = () => this.page.locator(SELECTORS.fileInput);

    private uploadTitle = () =>
        this.page.locator(SELECTORS.uploadTitle).filter({ hasText: /Upload Excel File/i }).first();

    private completedStatus = () => this.page.locator(SELECTORS.completedStatus).first();

    private errorStatus = () => this.page.locator(SELECTORS.errorStatus).first();

    private downloadErrorIcon = () => this.page.locator(SELECTORS.downloadErrorIcon);

    private saveOrNextButton = () =>
        this.page.getByRole('button', { name: /(Process|Save)\s*&\s*Next/i }).first();

    
    private static normalizeSelectionText(value: string | null | undefined): string {
        return (value ?? '').replace(/\s+/g, ' ').trim();
    }

    /** First `.current-selection h5` is often the section title "Current Selection", not the template name. */
    private async readCurrentTemplateMapping(
        currentSelectionBlock: ReturnType<Page['locator']>
    ): Promise<{ templateLabel: string; blockText: string }> {
        const blockText = UploadInvoicePage.normalizeSelectionText(
            await currentSelectionBlock.innerText().catch(() => '')
        );
        const h5Texts = (await currentSelectionBlock.locator('h5').allTextContents())
            .map((t) => UploadInvoicePage.normalizeSelectionText(t))
            .filter(Boolean);
        const templateFromH5 = h5Texts.find((t) => !/^current selection$/i.test(t));
        return {
            templateLabel: templateFromH5 ?? h5Texts[0] ?? '',
            blockText,
        };
    }

    private isNotSelectedPlaceholder(templateLabel: string, blockText: string): boolean {
        if (/^not selected$/i.test(templateLabel)) {
            return true;
        }
        return /current selection\s+not selected/i.test(blockText);
    }

    /** Failed map after refresh + one remap. Detail keeps the UI text for the report. */
    private notAbleToMapTemplate(detail: string): Error {
        return new Error(`not able to map template. ${detail}`);
    }

    private currentSelectionMatchesExpected(
        templateLabel: string,
        blockText: string,
        expectedLabel: string
    ): boolean {
        const label = UploadInvoicePage.normalizeSelectionText(templateLabel);
        const block = UploadInvoicePage.normalizeSelectionText(blockText);
        const expected = UploadInvoicePage.normalizeSelectionText(expectedLabel);
        if (!label && !block) {
            return false;
        }
        if (this.isNotSelectedPlaceholder(label, block)) {
            return false;
        }
        if (label === expected || block.includes(expected)) {
            return true;
        }
        const loose =
            /covoro\s+template\s*-\s*excel/i.test(expected) &&
            !/simplified/i.test(expected)
                ? /COVORO\s+Template\s*-\s*Excel/i.test(label) ||
                  (/COVORO\s+Template\s*-\s*Excel/i.test(block) &&
                    !/Simplified/i.test(block))
                : /COVORO.*Simplified.*Template|OMAN.*Simplified/i.test(label) ||
                  /COVORO.*Simplified.*Template|OMAN.*Simplified/i.test(block);
        return Boolean(loose);
    }

    /** UI often shows "Not Selected" briefly before the saved mapping label loads. */
    private async waitForResolvedTemplateSelection(
        currentSelectionBlock: ReturnType<Page['locator']>,
        expectedLabel: string,
        timeoutMs = 15000
    ): Promise<{ templateLabel: string; blockText: string; matched: boolean }> {
        const deadline = Date.now() + timeoutMs;
        let last = { templateLabel: '', blockText: '' };
        while (Date.now() < deadline) {
            last = await this.readCurrentTemplateMapping(currentSelectionBlock);
            if (
                this.currentSelectionMatchesExpected(
                    last.templateLabel,
                    last.blockText,
                    expectedLabel
                )
            ) {
                return { ...last, matched: true };
            }
            if (!this.isNotSelectedPlaceholder(last.templateLabel, last.blockText)) {
                return { ...last, matched: false };
            }
            await this.page.waitForTimeout(400);
        }
        return { ...last, matched: false };
    }

    private async readTemplateMappingInputValue(): Promise<string> {
        const templateInput = this.page.locator(SELECTORS.templateInput);
        if ((await templateInput.count()) > 0) {
            const value = UploadInvoicePage.normalizeSelectionText(
                await templateInput.inputValue().catch(() => '')
            );
            if (value) {
                return value;
            }
        }
        const templateCombo = this.page.getByRole('combobox', { name: /^Template/i }).first();
        if ((await templateCombo.count()) > 0) {
            const fromCombo = UploadInvoicePage.normalizeSelectionText(
                await templateCombo.innerText().catch(() => '')
            );
            if (fromCombo) {
                return fromCombo;
            }
        }
        return '';
    }

    /** Mapping wizard fields start disabled until **Edit** is clicked (common under parallel TIN load). */
    private async enableMappingWizardIfDisabled(): Promise<void> {
        const templateInput = this.page.locator(SELECTORS.templateInput);
        if (!(await templateInput.isDisabled().catch(() => false))) {
            return;
        }
        const edit = this.page.getByRole('button', { name: /^Edit$/i }).first();
        if ((await edit.count()) === 0) {
            return;
        }
        await edit.click({ timeout: 15000 });
        await expect(templateInput).toBeEnabled({ timeout: 20000 });
    }

    private async waitForTemplateMappingInputValue(timeoutMs = 20000): Promise<string> {
        let last = '';
        try {
            await expect.poll(async () => {
                last = await this.readTemplateMappingInputValue();
                return last.length > 0;
            }, { timeout: timeoutMs, intervals: [300, 500] }).toBe(true);
        } catch {
        }
        return last || (await this.readTemplateMappingInputValue());
    }

    private isOnChangeMappingRoute(): boolean {
        try {
            return new URL(this.page.url()).pathname.toLowerCase().includes('change-mapping');
        } catch {
            return this.page.url().toLowerCase().includes('change-mapping');
        }
    }

    /** E-Invoice list, not the upload dialog. The list banner is another file's status. */
    private isOnEInvoiceDashboard(): boolean {
        try {
            return new URL(this.page.url()).pathname.toLowerCase().includes('einvoice-dashboard');
        } catch {
            return this.page.url().toLowerCase().includes('einvoice-dashboard');
        }
    }

    /** Upload screen is already open. `#upload-invoice-btn` is only on the dashboard. */
    private isOnUploadInvoicePage(): boolean {
        try {
            return new URL(this.page.url()).pathname.toLowerCase().includes('upload-einvoice');
        } catch {
            return this.page.url().toLowerCase().includes('upload-einvoice');
        }
    }

    private async hasUploadMappingModal(): Promise<boolean> {
        return (await this.saveOrNextButton().count()) > 0;
    }

    private async isUploadDialogReady(): Promise<boolean> {
        return (
            (await this.fileInput().count().catch(() => 0)) > 0 &&
            (await this.uploadTitle().isVisible().catch(() => false))
        );
    }

    /**
     * Leave mapping wizard via nav back-arrow, then ensure upload dialog is open.
     * Change Mapping is a full page (not a modal): after Save the back control can
     * click without leaving the route, and `#upload-invoice-btn` never appears there.
     */
    private async returnToUploadViaBackArrow(): Promise<void> {
        const backArrow = this.page.getByTestId('back-arrow').first();
        if ((await backArrow.count()) > 0 && (await backArrow.isVisible().catch(() => false))) {
            await backArrow.click({ timeout: 15000 });
        }

        const leftMappingOrUploadReady = async () =>
            (await this.isUploadDialogReady()) || !this.isOnChangeMappingRoute();
        await expect
            .poll(leftMappingOrUploadReady, { timeout: 5000, intervals: [250] })
            .toBe(true)
            .catch(() => {});

        if (!(await this.isUploadDialogReady()) && this.isOnChangeMappingRoute()) {
            const einvoiceDashboard = this.page
                .getByRole('link', { name: /E-Invoice Dashboard/i })
                .first();
            if (
                (await einvoiceDashboard.count()) > 0 &&
                (await einvoiceDashboard.isVisible().catch(() => false))
            ) {
                await einvoiceDashboard.click({ timeout: 15000 });
            } else {
                await this.page.goto('/einvoice-dashboard', { waitUntil: 'domcontentloaded' });
            }
            await expect
                .poll(leftMappingOrUploadReady, { timeout: 15000, intervals: [400] })
                .toBe(true);
        }

        await this.reenterWorkerBusinessIfHeaderDrifted(1_500);

        if (await this.isUploadDialogReady()) {
            await this.fileInput().waitFor({ state: 'attached', timeout: 20000 });
            return;
        }

        const btn = this.uploadButton();
        await waitForLocatorWithPageRefresh(this.page, btn, {
            state: 'visible',
            attemptTimeoutMs: 20_000,
            afterRefreshTimeoutMs: 20_000,
            maxRefreshes: 1,
            orLocators: [this.uploadTitle()],
        });
        await this.openUploadDialog();
    }

    /**
     * One extra Change Mapping pass when Upload still shows "Not Selected" after the wizard.
     * Does not call assertUploadTemplateSelection (that would loop).
     */
    private async reapplyNotSelectedTemplate(expectedLabel: string): Promise<void> {
        const changeMapping = this.page
            .locator(SELECTORS.changeMappingButton)
            .filter({ hasText: /Change Mapping/i })
            .first();
        if (
            (await changeMapping.count()) === 0 ||
            !(await changeMapping.isVisible().catch(() => false))
        ) {
            return;
        }
        await changeMapping.click({ timeout: 15000 });
        await this.page.waitForTimeout(300);

        const templateInput = this.page.locator(SELECTORS.templateInput);
        await templateInput.waitFor({ state: 'visible', timeout: 15000 });
        await this.enableMappingWizardIfDisabled();
        if (await templateInput.isDisabled().catch(() => false)) {
            await this.returnToUploadViaBackArrow();
            return;
        }

        await templateInput.click({ timeout: 15000 });
        const listbox = this.page.locator(SELECTORS.templateListbox);
        if (!(await listbox.isVisible().catch(() => false))) {
            const autoRoot = this.page
                .locator(SELECTORS.templateAutocompleteRoot)
                .filter({ has: this.page.locator(SELECTORS.templateInput) });
            const openBtn = autoRoot.locator('button[title="Open"]');
            if (await openBtn.count()) {
                await openBtn.first().click();
            }
        }
        await listbox.waitFor({ state: 'visible', timeout: 10000 });

        const exactOption = this.page.getByRole('option', { name: expectedLabel, exact: true });
        if ((await exactOption.count()) > 0) {
            await exactOption.click();
        } else {
            const simplified = /simplified/i.test(expectedLabel);
            const loose = simplified
                ? listbox
                      .locator('[role="option"]')
                      .filter({ hasText: /COVORO.*Simplified.*Template|OMAN.*Simplified/i })
                      .first()
                : listbox
                      .locator('[role="option"]')
                      .filter({ hasText: /COVORO Template - Excel/i })
                      .filter({ hasNotText: /Simplified/i })
                      .first();
            if ((await loose.count()) === 0) {
                const fromListbox = await listbox.locator('[role="option"]').allTextContents();
                throw this.notAbleToMapTemplate(
                    `Template option "${expectedLabel}" not found in dropdown. Options: ${JSON.stringify(fromListbox)}`
                );
            }
            await loose.click();
        }

        if (this.isOnChangeMappingRoute() && !(await this.hasUploadMappingModal())) {
            const saveBtn = this.page.getByRole('button', { name: /^Save$/i }).first();
            if ((await saveBtn.count()) > 0 && (await saveBtn.isVisible().catch(() => false))) {
                await saveBtn.click({ timeout: 15000 });
                await this.page.waitForTimeout(500);
            }
        }

        const saveOrNextBtn = this.saveOrNextButton();
        if (
            (await saveOrNextBtn.count()) > 0 &&
            (await saveOrNextBtn.isVisible().catch(() => false))
        ) {
            await saveOrNextBtn.click({ timeout: 15000 });
            await this.page.waitForTimeout(500);
        }

        if (!(await this.isUploadDialogReady())) {
            await this.returnToUploadViaBackArrow();
        }
    }

    private async assertUploadTemplateSelection(
        currentSelectionBlock: ReturnType<Page['locator']>,
        expectedLabel: string,
        remapNotSelected = true
    ): Promise<void> {
        const matchesExpectedSelection = async () => {
            const { templateLabel, blockText } =
                await this.readCurrentTemplateMapping(currentSelectionBlock);
            return this.currentSelectionMatchesExpected(
                templateLabel,
                blockText,
                expectedLabel
            );
        };
        let matched = false;
        try {
            await expect.poll(matchesExpectedSelection, {
                timeout: 20000,
                intervals: [500],
            }).toBe(true);
            matched = true;
        } catch {
            matched = false;
        }
        if (!matched) {
            const { templateLabel, blockText } =
                await this.readCurrentTemplateMapping(currentSelectionBlock);
            if (
                remapNotSelected &&
                this.isNotSelectedPlaceholder(templateLabel, blockText)
            ) {
                await this.reapplyNotSelectedTemplate(expectedLabel);
                await this.assertUploadTemplateSelection(
                    currentSelectionBlock,
                    expectedLabel,
                    false
                );
                return;
            }
            const shown =
                UploadInvoicePage.normalizeSelectionText(templateLabel || blockText) || '(empty)';
            throw this.notAbleToMapTemplate(
                `Current Selection stayed "${shown}". Expected "${expectedLabel}".`
            );
        }
        await this.fileInput().waitFor({ state: 'attached', timeout: 20000 });
        await expect(this.uploadTitle()).toBeVisible({ timeout: 20000 });
    }

    private async completeMappingWizardAndReturnToUpload(
        currentSelectionBlock: ReturnType<Page['locator']>,
        expectedLabel: string
    ): Promise<void> {
        if (this.isOnChangeMappingRoute() && !(await this.hasUploadMappingModal())) {
            await this.returnToUploadViaBackArrow();
            await this.assertUploadTemplateSelection(currentSelectionBlock, expectedLabel);
            return;
        }

        await this.enableMappingWizardIfDisabled();

        const saveOrNextBtn = this.saveOrNextButton();
        if ((await saveOrNextBtn.count()) === 0) {
            if (this.isOnChangeMappingRoute()) {
                await this.returnToUploadViaBackArrow();
                await this.assertUploadTemplateSelection(currentSelectionBlock, expectedLabel);
                return;
            }
            throw this.notAbleToMapTemplate(
                'Save/Process & Next not found in template mapping wizard'
            );
        }
        await saveOrNextBtn.click({ timeout: 15000 });
        await this.page.waitForTimeout(500);

        const returnedToUploadView =
            (await this.fileInput().count().catch(() => 0)) > 0 &&
            (await this.uploadTitle().isVisible().catch(() => false));
        if (!returnedToUploadView) {
            await this.returnToUploadViaBackArrow();
        }
        await this.assertUploadTemplateSelection(currentSelectionBlock, expectedLabel);
    }


    async openUploadDialog() {
        if (await this.isUploadDialogReady()) {
            await this.fileInput().waitFor({ state: 'attached' });
            return;
        }

        if (this.isOnUploadInvoicePage()) {
            await this.fileInput().waitFor({ state: 'attached', timeout: 30_000 });
            return;
        }

        const btn = this.uploadButton();
        await waitForLocatorWithPageRefresh(this.page, btn, {
            state: 'visible',
            attemptTimeoutMs: 30_000,
            afterRefreshTimeoutMs: 30_000,
            maxRefreshes: 1,
            orLocators: [this.uploadTitle(), this.fileInput()],
        });
        if (await this.isUploadDialogReady() || this.isOnUploadInvoicePage()) {
            await this.fileInput().waitFor({ state: 'attached', timeout: 30_000 });
            return;
        }
        await btn.scrollIntoViewIfNeeded().catch(() => {});
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                await btn.click({ timeout: 15000 });
            } catch {
                await btn.click({ timeout: 15000, force: true });
            }
            try {
                await this.fileInput().waitFor({ state: 'attached', timeout: 20_000 });
                return;
            } catch (err) {
                const stillOnDashboard =
                    !this.isOnUploadInvoicePage() && !(await this.isUploadDialogReady());
                if (attempt === 2 || !stillOnDashboard) {
                    throw new Error(
                        `Upload Invoice did not open the file picker after ${attempt} click(s). URL: ${this.page.url()} — ${err instanceof Error ? err.message : String(err)}`
                    );
                }
            }
        }
    }

    /**
     * Ensures "Current Selection" matches the expected COVORO template mapping before upload.
     * Landing on "Not Selected" reloads the upload page once. If the label is still missing,
     * Change Mapping runs once. If that map does not stick, the case fails with
     * "not able to map template".
     */
    async ensureExpectedTemplateMapping(mode: UploadTemplateUiMode): Promise<void> {
        const expectedLabel = labelForUploadTemplateMode(mode);
        const currentSelectionBlock = this.page.locator(SELECTORS.currentSelection).first();

        try {
            await currentSelectionBlock.waitFor({ state: 'visible', timeout: 15000 });
        } catch {
            return;
        }

        const resolved = await this.waitForResolvedTemplateSelection(
            currentSelectionBlock,
            expectedLabel,
            12000
        );
        if (resolved.matched) {
            return;
        }

        await this.page.waitForTimeout(800);
        let recheck = await this.readCurrentTemplateMapping(currentSelectionBlock);
        const preWizardTemplateValue = await this.readTemplateMappingInputValue();
        if (
            this.currentSelectionMatchesExpected(
                recheck.templateLabel,
                recheck.blockText,
                expectedLabel
            ) ||
            this.currentSelectionMatchesExpected(
                preWizardTemplateValue,
                preWizardTemplateValue,
                expectedLabel
            )
        ) {
            return;
        }

        if (this.isNotSelectedPlaceholder(recheck.templateLabel, recheck.blockText)) {
            await this.reloadUploadPage();
            await this.reenterWorkerBusinessIfHeaderDrifted(8_000);
            await this.openUploadDialog();
            const afterRefresh = await this.waitForResolvedTemplateSelection(
                currentSelectionBlock,
                expectedLabel,
                12000
            );
            if (afterRefresh.matched) {
                return;
            }
            recheck = await this.readCurrentTemplateMapping(currentSelectionBlock);
            const templateAfterRefresh = await this.readTemplateMappingInputValue();
            if (
                this.currentSelectionMatchesExpected(
                    recheck.templateLabel,
                    recheck.blockText,
                    expectedLabel
                ) ||
                this.currentSelectionMatchesExpected(
                    templateAfterRefresh,
                    templateAfterRefresh,
                    expectedLabel
                )
            ) {
                return;
            }
        }

        const changeMapping = this.page
            .locator(SELECTORS.changeMappingButton)
            .filter({ hasText: /Change Mapping/i })
            .first();
        if ((await changeMapping.count()) === 0) {
            throw this.notAbleToMapTemplate(
                `Change Mapping not found; cannot set template to "${expectedLabel}" (current: "${resolved.templateLabel || resolved.blockText}")`
            );
        }
        try {
            await changeMapping.click({ timeout: 15000 });
            await this.page.waitForTimeout(300);

            const templateInput = this.page.locator(SELECTORS.templateInput);
            await templateInput.waitFor({ state: 'visible', timeout: 15000 });
            await this.enableMappingWizardIfDisabled();
            const mappingInputValue = await this.waitForTemplateMappingInputValue(20000);
            if (
                this.currentSelectionMatchesExpected(
                    mappingInputValue,
                    mappingInputValue,
                    expectedLabel
                )
            ) {
                await this.completeMappingWizardAndReturnToUpload(
                    currentSelectionBlock,
                    expectedLabel
                );
                return;
            }

            await this.enableMappingWizardIfDisabled();
            if (await templateInput.isDisabled().catch(() => false)) {
                throw this.notAbleToMapTemplate(
                    `Template field stayed disabled (value="${mappingInputValue || '(empty)'}"). ` +
                        `Expected "${expectedLabel}". Enable mapping via Edit or set template for this TIN.`
                );
            }
            await templateInput.click({ timeout: 15000 });

            const listbox = this.page.locator(SELECTORS.templateListbox);
            if (!(await listbox.isVisible().catch(() => false))) {
                const autoRoot = this.page
                    .locator(SELECTORS.templateAutocompleteRoot)
                    .filter({ has: this.page.locator(SELECTORS.templateInput) });
                const openBtn = autoRoot.locator('button[title="Open"]');
                if (await openBtn.count()) {
                    await openBtn.first().click();
                }
            }

            await listbox.waitFor({ state: 'visible', timeout: 10000 });

            const exactOption = this.page.getByRole('option', {
                name: expectedLabel,
                exact: true
            });
            if ((await exactOption.count()) > 0) {
                await exactOption.click();
            } else {
                const loose =
                    mode === 'simplified'
                        ? listbox
                              .locator('[role="option"]')
                              .filter({ hasText: /COVORO.*Simplified.*Template|OMAN.*Simplified/i })
                              .first()
                        : listbox
                              .locator('[role="option"]')
                              .filter({ hasText: /COVORO Template - Excel/i })
                              .filter({ hasNotText: /Simplified/i })
                              .first();
                if ((await loose.count()) === 0) {
                    const fromListbox = await listbox.locator('[role="option"]').allTextContents();
                    throw this.notAbleToMapTemplate(
                        `Template option "${expectedLabel}" not found in dropdown. Options: ${JSON.stringify(fromListbox)}`
                    );
                }
                await loose.click();
            }

            if (this.isOnChangeMappingRoute() && !(await this.hasUploadMappingModal())) {
                const saveBtn = this.page.getByRole('button', { name: /^Save$/i }).first();
                if ((await saveBtn.count()) > 0 && (await saveBtn.isVisible().catch(() => false))) {
                    await saveBtn.click({ timeout: 15000 });
                    await this.page.waitForTimeout(500);
                }
            }

            await this.completeMappingWizardAndReturnToUpload(
                currentSelectionBlock,
                expectedLabel
            );
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (message.startsWith('not able to map template')) {
                throw error;
            }
            throw this.notAbleToMapTemplate(message);
        }
    }

    /** Registers the workbook path for failure attachments (uploaded file — not server download). */
    async uploadFile(filePath: string) {
        if (!generatedFiles.includes(filePath)) {
            generatedFiles.push(filePath);
        }
        if (await this.reenterWorkerBusinessIfHeaderDrifted(3_000)) {
            await this.openUploadDialog();
            await this.ensureExpectedTemplateMapping(getExpectedUploadTemplateMode());
            const expected = parallelWorkerDashboardOpenOpts().businessTin;
            const shell = expected ? await this.readEinvoiceHeaderTin(3_000) : null;
            if (expected && shell && shell.toUpperCase() !== expected.toUpperCase()) {
                throw new Error(
                    `not able to upload as ${expected}. Seller VAT Identifier, electronic address scheme, and electronic address were created for ${expected}, but the e-invoice TIN is ${shell}.`
                );
            }
        }
        await this.fileInput().waitFor({ state: 'attached', timeout: 20000 });
        await this.fileInput().setInputFiles(filePath);
    }

    private throwIfUploadPageClosed(): void {
        if (this.page.isClosed()) {
            throw new Error('Upload wait ended: page or browser was closed');
        }
    }

    private async reloadUploadPage(): Promise<void> {
        this.throwIfUploadPageClosed();
        await this.page.reload({ waitUntil: 'domcontentloaded', timeout: 90_000 });
    }

    /** Header `TIN - OM…` after the e-invoice shell is up. Null when the header is not on screen. */
    private async readEinvoiceHeaderTin(timeoutMs = 8_000): Promise<string | null> {
        const dashboard = new DashboardPage(this.page);
        const deadline = Date.now() + timeoutMs;
        let shell: string | null = null;
        while (Date.now() < deadline) {
            shell = await dashboard.readEinvoiceShellElectronicTin();
            if (shell) return shell;
            await this.page.waitForTimeout(200);
        }
        return null;
    }

    /**
     * A reload or `/einvoice-dashboard` navigation opens the default business (TIN …00).
     * The workbook and the later invoice search use the worker TIN, so re-enter that
     * business before Change Mapping or before the file is attached.
     */
    private async reenterWorkerBusinessIfHeaderDrifted(timeoutMs = 8_000): Promise<boolean> {
        const expected = parallelWorkerDashboardOpenOpts().businessTin;
        if (!expected) return false;
        const shell = await this.readEinvoiceHeaderTin(timeoutMs);
        if (!shell || shell.toUpperCase() === expected.toUpperCase()) return false;
        await new DashboardPage(this.page).openDashboard({ businessTin: expected });
        return true;
    }

    private async pauseUploadStatusPoll(): Promise<void> {
        try {
            await this.page.waitForTimeout(UPLOAD_STATUS_POLL_MS);
        } catch (error) {
            this.throwIfUploadPageClosed();
            throw error;
        }
    }

    /** Upload-history reload control. Scoped to the upload list, not the dashboard. */
    private uploadStatusRefreshIcon(fileLabel?: string) {
        const inUploadList = this.page.locator(SELECTORS.refreshIcon);
        const inContent = this.page
            .locator(SELECTORS.uploadContent)
            .locator(SELECTORS.refreshIcon);
        if (!fileLabel) {
            return inContent.or(inUploadList).first();
        }
        return this.uploadedFileRow(fileLabel)
            .locator(SELECTORS.refreshIcon)
            .or(inContent)
            .or(inUploadList)
            .first();
    }

    private async clickUploadStatusRefresh(fileLabel?: string): Promise<void> {
        this.throwIfUploadPageClosed();
        const icon = this.uploadStatusRefreshIcon(fileLabel);
        const attached = (await icon.count()) > 0 && (await icon.isVisible().catch(() => false));
        const ariaDisabled = attached ? await icon.getAttribute('aria-disabled').catch(() => null) : null;
        const className = attached ? (await icon.getAttribute('class').catch(() => null)) ?? '' : '';
        const disabled =
            !attached ||
            ariaDisabled === 'true' ||
            /\bdisabled\b/i.test(className) ||
            (await icon.isDisabled().catch(() => false));
        const target = disabled
            ? this.page.locator('#refresh-btn').or(this.page.getByRole('button', { name: /^refresh$/i })).first()
            : icon;
        if (!(await target.isVisible().catch(() => false))) {
            return;
        }
        if (await target.isDisabled().catch(() => false)) {
            return;
        }
        await target.click({ timeout: 3000 }).catch(() => {
            this.throwIfUploadPageClosed();
        });
    }

    /** Upload-history row for this workbook. Ignores other files and the list banner. */
    private uploadedFileRow(fileLabel: string) {
        return this.page.locator('tr, .content').filter({ hasText: fileLabel }).first();
    }

    private statusFromLabel(raw: string): 'completed' | 'error' | null {
        const text = raw.replace(/\s+/g, ' ').trim().toLowerCase();
        if (
            text === 'error' ||
            text === 'error in records' ||
            text === 'failed' ||
            text === 'export failed' ||
            text === 'processing error'
        ) {
            return 'error';
        }
        if (text === 'completed' || text === 'ready to submit' || text === 'success') {
            return 'completed';
        }
        return null;
    }

    /** Latest upload banner: "Status : Export Failed" / "Status : Processing Error". */
    private async readUploadBannerStatus(): Promise<{ status: 'completed' | 'error'; label: string } | null> {
        const statusWord = this.page.getByText(/^Status$/, { exact: true }).first();
        if ((await statusWord.count()) === 0) {
            return null;
        }
        const parentText = (await statusWord.locator('xpath=..').innerText().catch(() => '')) ?? '';
        const label = parentText.split(':').pop()?.replace(/\s+/g, ' ').trim() ?? '';
        const status = this.statusFromLabel(label);
        if (!status) {
            return null;
        }
        return { status, label };
    }

    private async readScopedUploadStatus(
        fileLabel?: string
    ): Promise<{ status: 'completed' | 'error'; label: string } | null> {
        const row = fileLabel ? this.uploadedFileRow(fileLabel) : null;
        const rowVisible = row !== null && (await row.count()) > 0;
        const error = rowVisible
            ? row.locator('span.error, span.failed').first()
            : this.errorStatus();
        if ((await error.count()) > 0) {
            const label = (await error.textContent().catch(() => null))?.trim() || 'error';
            return { status: 'error', label };
        }
        const completed = rowVisible
            ? row.locator('span.completed, span.success').first()
            : this.completedStatus();
        if ((await completed.count()) > 0) {
            const label = (await completed.textContent().catch(() => null))?.trim() || 'completed';
            return { status: 'completed', label };
        }
        if (rowVisible && row !== null) {
            const paragraph = (await row.locator('p, span').first().textContent().catch(() => null))?.trim() ?? '';
            const fromParagraph = this.statusFromLabel(paragraph);
            if (fromParagraph) {
                return { status: fromParagraph, label: paragraph };
            }
        }
        return this.readUploadBannerStatus();
    }

    /**
     * Look for a completed or error row for 2 minutes. If neither is there,
     * reload the upload page and look again until `timeoutMs`.
     * When `fileLabel` is set, only that workbook's history row counts.
     * When `expected` is set, the other status is a mismatch.
     */
    private async pollUploadStatus(
        timeoutMs: number,
        expected?: 'completed' | 'error',
        fileLabel?: string
    ): Promise<'completed' | 'error'> {
        const start = Date.now();
        let windowStart = start;
        let lastRefreshClick = 0;

        while (Date.now() - start < timeoutMs) {
            this.throwIfUploadPageClosed();
            const observed = await this.readScopedUploadStatus(fileLabel);
            if (observed) {
                this.lastStatusLabel = observed.label;
                if (expected && observed.status !== expected) {
                    throw new Error(
                        `Upload status mismatch: expected "${expected}" but observed "${observed.status}" (${observed.label}).`
                    );
                }
                return observed.status;
            }
            if (Date.now() - windowStart >= UPLOAD_STATUS_PAGE_REFRESH_MS) {
                await this.reloadUploadPage();
                windowStart = Date.now();
                lastRefreshClick = 0;
                continue;
            }
            if (Date.now() - lastRefreshClick >= UPLOAD_STATUS_REFRESH_CLICK_MS) {
                await this.clickUploadStatusRefresh(fileLabel);
                lastRefreshClick = Date.now();
            }
            await this.pauseUploadStatusPoll();
        }

        const which = fileLabel ? ` for ${fileLabel}` : '';
        throw new Error(`Upload status did not become completed/error within timeout${which}`);
    }

    /** Error workbook exists only for these upload statuses. */
    static isErrorRecordStatus(label: string): boolean {
        const text = label.replace(/\s+/g, ' ').trim().toLowerCase();
        return text === 'error' || text === 'error in records';
    }

    async waitForStatus(status: 'completed' | 'error', fileLabel?: string): Promise<string> {
        await this.pollUploadStatus(UPLOAD_STATUS_TIMEOUT_MS, status, fileLabel);
        return this.lastStatusLabel;
    }

    async waitForAnyStatus(): Promise<'completed' | 'error'> {
        return this.pollUploadStatus(UPLOAD_STATUS_TIMEOUT_MS);
    }

    async waitForErrorFileDownloadEnabled() {
        const downloadButton = this.downloadErrorIcon();
        const totalMs = 80_000;
        await waitForLocatorWithPageRefresh(this.page, downloadButton, {
            state: "visible",
            attemptTimeoutMs: 60_000,
            afterRefreshTimeoutMs: totalMs - 60_000,
            maxRefreshes: 1,
        });
        await expect(downloadButton).toBeEnabled({ timeout: totalMs });
    }

    private isErrorFileDownloadUrl(url: string): boolean {
        return /\/file\/v1\/download|\/file\/v1\/.*\/download/i.test(url);
    }

    async downloadErrorFileViaClick(): Promise<string> {
        try {
            return await this.captureErrorFileDownload();
        } catch (err) {
            if (!this.isOnEInvoiceDashboard() || (await this.isUploadDialogReady())) {
                throw err;
            }
            await this.openUploadDialog();
            await this.waitForErrorFileDownloadEnabled();
            return await this.captureErrorFileDownload();
        }
    }

    private async captureErrorFileDownload(): Promise<string> {
        const timeoutMs = DOWNLOAD_RESPONSE_TIMEOUT_MS;
        const filePath = path.join(
            process.cwd(),
            'test-results',
            `error-${Date.now()}.xlsx`
        );

        const fromApi = this.page
            .waitForResponse(
                (res) =>
                    this.isErrorFileDownloadUrl(res.url()) &&
                    (res.status() === 200 || res.status() === 201),
                { timeout: timeoutMs }
            )
            .then(async (response) => {
                const buffer = await response.body();
                fs.mkdirSync(path.dirname(filePath), { recursive: true });
                fs.writeFileSync(filePath, buffer);
                return filePath;
            });

        const fromBrowserDownload = this.page
            .waitForEvent('download', { timeout: timeoutMs })
            .then(async (download) => {
                fs.mkdirSync(path.dirname(filePath), { recursive: true });
                await download.saveAs(filePath);
                return filePath;
            });

        await this.downloadErrorIcon().click();

        try {
            return await Promise.race([fromBrowserDownload, fromApi]);
        } catch {
            const settled = await Promise.allSettled([fromBrowserDownload, fromApi]);
            const won = settled.find(
                (result): result is PromiseFulfilledResult<string> => result.status === 'fulfilled'
            );
            if (won) {
                return won.value;
            }
            throw new Error(
                'Error file download did not start after clicking #download-error-file (no matching file download response or browser download event).'
            );
        }
    }
}
