/**
 * AccountSetupPage — OMAN User Account Setup (/setup-account).
 * Locators prefer getByRole / getByLabel / id (avoid brittle XPath).
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import { envConfig } from '../../../utils/subscription/env';
import {
  ACCOUNT_SETUP_MESSAGES,
  ACCOUNT_SETUP_ROUTE,
  OMAN_LOGIN_HOST,
  PARTNER_RESELLER_CODE,
  REGISTERED_ADDRESS,
} from '../../../testData/subscription/user/accountSetupTestData';
import type { AccountSetupAddress } from '../../../testData/subscription/types/user/accountSetup.types';

export class AccountSetupPage extends BasePage {
  readonly billingHeading: Locator;
  readonly tinInput: Locator;
  readonly emailInput: Locator;
  readonly organizationNameInput: Locator;
  readonly mobileInput: Locator;
  readonly validateButton: Locator;

  readonly addressDetailsHeading: Locator;
  readonly registeredAddressHeading: Locator;
  readonly registeredAddressLine1: Locator;
  readonly registeredAddressLine2: Locator;
  readonly registeredAddressLine3: Locator;
  readonly registeredPostalCode: Locator;
  readonly registeredCity: Locator;
  readonly registeredCountry: Locator;
  readonly registeredState: Locator;
  readonly sameAsRegisteredCheckbox: Locator;

  readonly businessAddressHeading: Locator;
  readonly businessAddressLine1: Locator;
  readonly businessAddressLine2: Locator;
  readonly businessAddressLine3: Locator;
  readonly businessPostalCode: Locator;
  readonly businessCity: Locator;
  readonly businessCountry: Locator;
  readonly businessState: Locator;

  readonly productDetailsHeading: Locator;
  readonly eInvoiceHeading: Locator;
  readonly partnerCodeInput: Locator;
  readonly verifyPartnerButton: Locator;

  readonly clearAllButton: Locator;
  readonly cancelButton: Locator;
  readonly startFreeTrialButton: Locator;
  readonly submitForActivationButton: Locator;

  constructor(page: Page) {
    super(page);
    this.billingHeading = page.getByRole('heading', { name: 'Billing Company Details', level: 3 });
    this.tinInput = page.locator('#tin').or(page.getByRole('textbox', { name: /^TIN/i }));
    this.emailInput = page.locator('#email').or(page.getByRole('textbox', { name: /^Email/i }));
    this.organizationNameInput = page
      .locator('#orgName')
      .or(page.getByRole('textbox', { name: /Organization Name/i }));
    this.mobileInput = page.locator('#mobileNo').or(page.getByRole('textbox', { name: /Mobile No/i }));
    this.validateButton = page.getByRole('button', { name: 'Validate', exact: true });

    this.addressDetailsHeading = page.getByRole('heading', { name: 'Address Details', level: 3 });
    this.registeredAddressHeading = page.getByRole('heading', {
      name: 'Registered Address',
      level: 4,
    });
    this.registeredAddressLine1 = page.locator('#address1');
    this.registeredAddressLine2 = page.locator('#address2');
    this.registeredAddressLine3 = page.locator('#address3');
    this.registeredPostalCode = page.locator('#pincode');
    this.registeredCity = page.locator('#city');
    this.registeredCountry = page.locator('#country');
    this.registeredState = page.locator('#state');
    this.sameAsRegisteredCheckbox = page.locator('#sameAsBilling');

    this.businessAddressHeading = page.getByRole('heading', { name: 'Business Address', level: 4 });
    this.businessAddressLine1 = page.locator('#billingAddress1');
    this.businessAddressLine2 = page.locator('#billingAddress2');
    this.businessAddressLine3 = page.locator('#billingAddress3');
    this.businessPostalCode = page.locator('#billingPincode');
    this.businessCity = page.locator('#billingCity');
    this.businessCountry = page.locator('#billingCountry');
    this.businessState = page.locator('#billingState');

    this.productDetailsHeading = page.getByRole('heading', { name: 'Product Details', level: 3 });
    this.eInvoiceHeading = page.getByRole('heading', { name: 'E-INVOICE', level: 5 });
    this.partnerCodeInput = page
      .locator('#partnerCode')
      .or(page.getByRole('textbox', { name: /Partner \/ Reseller Code/i }));
    this.verifyPartnerButton = page.getByRole('button', { name: 'Verify', exact: true });

    this.clearAllButton = page.getByRole('button', { name: 'Clear All', exact: true });
    this.cancelButton = page.getByRole('button', { name: 'Cancel', exact: true });
    this.startFreeTrialButton = page.getByRole('button', {
      name: /^(Start )?Free Trial$/i,
    });
    this.submitForActivationButton = page.getByRole('button', {
      name: 'Submit for Activation',
      exact: true,
    });
  }

  async expectOmanEnvironment(): Promise<void> {
    expect(this.page.url(), 'Must use OMAN DEV only').toContain(OMAN_LOGIN_HOST);
    expect(this.page.url()).not.toContain('://dev.covoro.ai/');
  }

  async expectSetupAccountLoaded(): Promise<void> {
    await this.expectOmanEnvironment();
    await expect(this.page).toHaveURL(new RegExp(ACCOUNT_SETUP_ROUTE), {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.page).toHaveTitle(/Account Setup/i);
    await expect(this.billingHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.tinInput).toBeVisible();
    await expect(this.organizationNameInput).toBeVisible();
    await expect(this.validateButton).toBeVisible();
  }

  async fillTin(tin: string): Promise<void> {
    await this.tinInput.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });
    await this.tinInput.fill('');
    await this.tinInput.fill(tin);
  }

  async fillOrganizationName(name: string): Promise<void> {
    await this.organizationNameInput.fill('');
    await this.organizationNameInput.fill(name);
  }

  async fillMobile(mobile: string): Promise<void> {
    await this.mobileInput.fill('');
    await this.mobileInput.fill(mobile);
  }

  async clickValidate(): Promise<void> {
    await this.waitForAppLoaderToClear();
    await this.validateButton.click();
  }

  async fillBillingAndValidate(details: {
    tin: string;
    organizationName: string;
    mobile: string;
  }): Promise<void> {
    await this.fillTin(details.tin);
    await this.fillOrganizationName(details.organizationName);
    await this.fillMobile(details.mobile);
    await this.clickValidate();
  }

  async expectTinValidationError(message?: string | RegExp): Promise<void> {
    const pattern = message ?? ACCOUNT_SETUP_MESSAGES.tinInvalid;
    await expect(this.page.getByText(pattern).first()).toBeVisible({ timeout: 15_000 });
    await expect(this.tinInput).toHaveAttribute('aria-invalid', 'true');
  }

  async expectAddressSectionVisible(): Promise<void> {
    await expect(this.addressDetailsHeading).toBeVisible({ timeout: 30_000 });
    await expect(this.registeredAddressHeading).toBeVisible();
    await expect(this.registeredAddressLine1).toBeVisible();
  }

  async expectValidationSuccess(): Promise<void> {
    await this.expectAddressSectionVisible();
    await expect(this.tinInput).toBeDisabled();
    await expect(this.validateButton).toBeDisabled();
  }

  async selectMuiOption(combobox: Locator, optionName: string | RegExp): Promise<void> {
    await combobox.click();
    const option = this.page.getByRole('option', { name: optionName });
    await expect(option.first()).toBeVisible({ timeout: 10_000 });
    await option.first().click();
  }

  async fillRegisteredAddress(address: AccountSetupAddress = REGISTERED_ADDRESS): Promise<void> {
    await this.registeredAddressLine1.fill(address.addressLine1);
    await this.registeredAddressLine2.fill(address.addressLine2);
    await this.registeredAddressLine3.fill(address.addressLine3);
    await this.registeredPostalCode.fill(address.postalCode);
    await this.registeredCity.fill(address.city);
    await this.selectMuiOption(this.registeredCountry, new RegExp(address.country, 'i'));
    await this.selectMuiOption(this.registeredState, new RegExp(address.state, 'i'));
  }

  async checkSameAsRegisteredAddress(): Promise<void> {
    const box = this.sameAsRegisteredCheckbox;
    const label = this.page.getByText('Same as Registered Address', { exact: true });
    if (await label.isVisible().catch(() => false)) {
      if (!(await box.isChecked().catch(() => false))) {
        await label.click();
      }
    } else {
      await box.check({ force: true });
    }
    await expect(box).toBeChecked({ timeout: envConfig.defaultTimeout });
  }

  async uncheckSameAsRegisteredAddress(): Promise<void> {
    const box = this.sameAsRegisteredCheckbox;
    const label = this.page.getByText('Same as Registered Address', { exact: true });
    if (await box.isChecked().catch(() => false)) {
      if (await label.isVisible().catch(() => false)) {
        await label.click();
      } else {
        await box.uncheck({ force: true });
      }
    }
  }

  async expectBusinessAddressMatches(address: AccountSetupAddress): Promise<void> {
    await expect(this.businessAddressLine1).toHaveValue(address.addressLine1);
    await expect(this.businessAddressLine2).toHaveValue(address.addressLine2);
    await expect(this.businessAddressLine3).toHaveValue(address.addressLine3);
    await expect(this.businessPostalCode).toHaveValue(address.postalCode);
    await expect(this.businessCity).toHaveValue(address.city);
    // MUI autocomplete may store display value on input
    await expect(this.businessCountry).toHaveValue(new RegExp(address.country, 'i'));
    await expect(this.businessState).toHaveValue(new RegExp(address.state, 'i'));
  }

  async expectEInvoiceProductVisible(): Promise<void> {
    await expect(this.productDetailsHeading).toBeVisible();
    await expect(this.eInvoiceHeading).toBeVisible();
  }

  async fillAndVerifyPartnerCode(code: string = PARTNER_RESELLER_CODE): Promise<void> {
    await this.partnerCodeInput.fill('');
    await this.partnerCodeInput.fill(code);
    await this.verifyPartnerButton.click();
  }

  async expectPartnerVerified(): Promise<void> {
    // Live UI shows partner name heading after successful verify
    await expect(
      this.page.getByRole('heading', { name: /Partner Name/i }).or(
        this.page.getByText(/partner.*verif|valid|success/i)
      ).first()
    ).toBeVisible({ timeout: 20_000 });
  }

  async clickSubmitForActivation(): Promise<void> {
    await this.submitForActivationButton.scrollIntoViewIfNeeded();
    await this.submitForActivationButton.click();
  }

  async clickStartFreeTrial(): Promise<void> {
    await this.startFreeTrialButton.scrollIntoViewIfNeeded();
    await this.startFreeTrialButton.click();
  }

  async clickClearAll(): Promise<void> {
    if (await this.clearAllButton.isVisible().catch(() => false)) {
      await this.clearAllButton.click();
      await expect(this.billingHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
    }
  }

  async clickCancelOrClear(): Promise<void> {
    if (await this.cancelButton.isVisible().catch(() => false)) {
      await this.cancelButton.click();
      return;
    }
    // Live Oman UI exposes Clear All (Cancel not present in current build).
    await this.clickClearAll();
  }

  async expectFieldHelperOrInvalid(field: Locator, message?: string | RegExp): Promise<void> {
    const ariaInvalid = await field.getAttribute('aria-invalid');
    const className = (await field.getAttribute('class')) ?? '';
    const hasInvalid =
      ariaInvalid === 'true' || className.includes('Mui-error') || className.includes('error');

    if (message) {
      const locator =
        typeof message === 'string'
          ? this.page.getByText(message, { exact: false })
          : this.page.getByText(message);
      const msgVisible = await locator.first().isVisible().catch(() => false);
      expect(
        hasInvalid || msgVisible,
        `Expected validation for field. aria-invalid=${ariaInvalid}, messageVisible=${msgVisible}`
      ).toBeTruthy();
      if (msgVisible) {
        await expect(locator.first()).toBeVisible();
      }
      return;
    }

    expect(hasInvalid, `Expected field invalid. aria-invalid=${ariaInvalid}`).toBeTruthy();
  }

  async captureVisibleHelperTexts(): Promise<string[]> {
    const helpers = this.page.locator('.MuiFormHelperText-root, [class*="error"], [class*="helper"]');
    const count = await helpers.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const t = (await helpers.nth(i).innerText().catch(() => '')).trim();
      if (t) texts.push(t);
    }
    return texts;
  }
}
