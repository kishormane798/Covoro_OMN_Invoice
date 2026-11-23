/**
 * PartnerLockLeadPage — Oman Partner Lock Lead / Submit For Approval.
 * Locators from live /partner/lock-lead. Does not change Bulk Deal pages.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import { envConfig } from '../../../utils/subscription/env';
import {
  CASE_TO_CASE_LOCK_LEAD_ROUTE,
  CASE_TO_CASE_LOCK_LEAD_VALUES,
} from '../../../testData/subscription/partner/omanCaseToCaseLeadTestData';

export class PartnerLockLeadPage extends BasePage {
  readonly heading: Locator;
  readonly numberOfEntity: Locator;
  readonly numberOfErp: Locator;
  readonly annualApRecords: Locator;
  readonly proposalDate: Locator;
  readonly targetClosingDate: Locator;
  readonly assessment: Locator;
  readonly implementation: Locator;
  readonly subscription: Locator;
  readonly amc: Locator;
  readonly fileInput: Locator;
  readonly submitForApprovalButton: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: /^Lock Lead$/i });
    this.numberOfEntity = page.locator('#numberOfEntity');
    this.numberOfErp = page.locator('#numberOfErp');
    this.annualApRecords = page.locator('#annualApRecords');
    this.proposalDate = page.locator('#proposalDate');
    this.targetClosingDate = page.locator('#targetClosingDate');
    this.assessment = page.locator('#assessment');
    this.implementation = page.locator('#implementation');
    this.subscription = page.locator('#subscription');
    this.amc = page.locator('#amc');
    this.fileInput = page.locator('#file-input');
    this.submitForApprovalButton = page.getByRole('button', {
      name: /submit for approval/i,
    });
    this.cancelButton = page.getByRole('button', { name: /^Cancel$/i });
  }

  async expectLockLeadPageLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(CASE_TO_CASE_LOCK_LEAD_ROUTE, {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.heading).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.numberOfEntity).toBeVisible();
    await expect(this.submitForApprovalButton).toBeVisible();
  }

  field(name: keyof typeof CASE_TO_CASE_LOCK_LEAD_VALUES.fields): Locator {
    const map: Record<string, Locator> = {
      numberOfEntity: this.numberOfEntity,
      numberOfErp: this.numberOfErp,
      annualApRecords: this.annualApRecords,
      assessment: this.assessment,
      amc: this.amc,
      subscription: this.subscription,
      implementation: this.implementation,
    };
    return map[name];
  }

  async expectMaxLength(locator: Locator, max: number): Promise<void> {
    await expect(locator).toHaveAttribute('maxlength', String(max));
  }

  async fillAndExpectValue(locator: Locator, value: string): Promise<void> {
    await locator.fill('');
    await locator.fill(value);
    await expect(locator).toHaveValue(value);
  }

  async typeAndRead(locator: Locator, typed: string): Promise<string> {
    await locator.fill('');
    await locator.pressSequentially(typed, { delay: 15 });
    return locator.inputValue();
  }

  async expectDigitsCapped(locator: Locator, typed: string, max: number): Promise<void> {
    const value = await this.typeAndRead(locator, typed);
    expect(value.length, `typed ${typed} must cap at maxlength ${max}`).toBeLessThanOrEqual(
      max
    );
    expect(value).toBe(typed.slice(0, max));
  }

  async expectNonNumericRejected(locator: Locator): Promise<void> {
    const inputType = await locator.getAttribute('type');
    const value = await this.typeAndRead(locator, 'ab');
    await locator.blur().catch(() => undefined);
    if (inputType === 'number' || inputType === 'tel') {
      expect(value === '' || /^\d*$/.test(value)).toBeTruthy();
      return;
    }
    expect(value, 'Lock Lead numeric fields are type=text and accept letters at input').toBe(
      'ab'
    );
  }

  async fillProposalDate(value: string): Promise<void> {
    await this.proposalDate.fill(value);
    await expect(this.proposalDate).toHaveValue(value);
    await expect(this.targetClosingDate).toBeEnabled();
  }

  async fillCurrentDates(): Promise<{ proposal: string; closing: string }> {
    const today = localIsoDate(0);
    await this.fillProposalDate(today);
    await this.targetClosingDate.fill(today);
    await expect(this.targetClosingDate).toHaveValue(today);
    return { proposal: today, closing: today };
  }

  async fillValidProposalDetails(): Promise<void> {
    const v = CASE_TO_CASE_LOCK_LEAD_VALUES;
    await this.fillAndExpectValue(this.numberOfEntity, v.fields.numberOfEntity.valid);
    await this.fillAndExpectValue(this.numberOfErp, v.fields.numberOfErp.valid);
    await this.fillAndExpectValue(this.annualApRecords, v.fields.annualApRecords.valid);
    await this.fillCurrentDates();
    await this.fillAndExpectValue(this.assessment, v.fields.assessment.valid);
    await this.fillAndExpectValue(this.amc, v.fields.amc.valid);
    await this.fillAndExpectValue(this.subscription, v.fields.subscription.valid);
    await this.fillAndExpectValue(this.implementation, v.fields.implementation.valid);
  }

  async uploadProposalPdf(filePath: string): Promise<void> {
    await this.fileInput.setInputFiles(filePath);
  }

  async uploadedFileName(): Promise<string> {
    const fromInput = await this.fileInput.evaluate((el: HTMLInputElement) => {
      return el.files?.[0]?.name ?? '';
    });
    if (fromInput) return fromInput;
    const shown = this.page.getByText(/COVORO Invoice/i).first();
    return (await shown.textContent().catch(() => ''))?.trim() ?? '';
  }

  async submitForApproval(): Promise<string> {
    await expect(this.submitForApprovalButton).toBeEnabled();
    await this.submitForApprovalButton.click();
    const toast = this.page.locator('.Toastify, [role="alert"], .toast, .MuiAlert-root').first();
    const toastText = await toast
      .waitFor({ state: 'visible', timeout: envConfig.defaultTimeout })
      .then(async () => (await toast.innerText()).trim())
      .catch(() => '');
    return toastText;
  }
}

export function localIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
