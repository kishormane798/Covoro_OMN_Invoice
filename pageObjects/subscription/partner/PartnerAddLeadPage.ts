/**
 * PartnerAddLeadPage — Oman Partner Manage Leads / Add New Lead.
 * Reuses PartnerSignInPage for authentication. Does not change UAE Partner pages.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import { PartnerSignInPage } from './PartnerSignInPage';
import { envConfig } from '../../../utils/subscription/env';
import {
  OMAN_LEAD_ROUTES,
  OMAN_LEAD_UI,
  omanBulkDealPartnerCredentials,
  omanPartnerLoginUrl,
  type OmanBulkDealLead,
} from '../../../testData/subscription/partner/omanBulkDealLeadTestData';
import { omanCaseToCasePartnerCredentials } from '../../../testData/subscription/partner/omanCaseToCaseLeadTestData';

export class PartnerAddLeadPage extends BasePage {
  readonly partnerSignIn: PartnerSignInPage;

  readonly manageLeadMenu: Locator;
  readonly settingsMenuButton: Locator;
  readonly addLeadButton: Locator;
  readonly manageLeadsHeading: Locator;
  readonly addNewLeadHeading: Locator;
  readonly leadTypeControl: Locator;
  readonly tinInput: Locator;
  readonly organizationInput: Locator;
  readonly statusDropdown: Locator;
  readonly countryDropdown: Locator;
  readonly currencyDropdown: Locator;
  readonly industryInput: Locator;
  readonly remarkInput: Locator;
  readonly contactNameInput: Locator;
  readonly mobileInput: Locator;
  readonly contactEmailInput: Locator;
  readonly submitButton: Locator;
  readonly searchInput: Locator;
  readonly successToast: Locator;

  constructor(page: Page) {
    super(page);
    this.partnerSignIn = new PartnerSignInPage(page);

    this.manageLeadMenu = page.getByRole('link', { name: /^Manage Leads$/i });
    this.settingsMenuButton = page
      .locator('[data-testid="menu-wrapper"]')
      .filter({ hasNot: page.locator('#language, .change-language') })
      .filter({ hasNotText: /MTEV/i })
      .locator('button[data-testid="menu-btn"], button')
      .first();
    this.addLeadButton = page
      .locator('#Plus_Icon')
      .or(page.getByRole('button', { name: /Add New Lead/i }));
    this.manageLeadsHeading = page.getByRole('heading', { name: OMAN_LEAD_UI.manageLeads });
    this.addNewLeadHeading = page.getByRole('heading', { name: OMAN_LEAD_UI.addNewLead });
    this.leadTypeControl = page
      .locator('#leadType, #lead-type, #dealType, [name="leadType"]')
      .or(page.getByLabel(/lead type/i))
      .or(page.getByRole('combobox', { name: /lead type/i }));
    this.tinInput = page.locator('#tin').or(page.getByRole('textbox', { name: /^TIN$/i }));
    this.organizationInput = page
      .locator('#organization')
      .or(page.getByRole('textbox', { name: /Organization Name/i }));
    this.statusDropdown = page
      .locator('#status-select')
      .or(page.getByRole('combobox', { name: /Status/i }));
    this.countryDropdown = page
      .locator('#country-select')
      .or(page.getByRole('combobox', { name: /Country/i }));
    this.currencyDropdown = page.locator('#currency-select, #currency');
    this.industryInput = page.locator('#industry').or(page.getByRole('textbox', { name: /Industry/i }));
    this.remarkInput = page
      .locator('#remark')
      .or(page.getByRole('textbox', { name: /Remark/i }));
    this.contactNameInput = page
      .locator('[id="custDetails[0].customerName"]')
      .or(page.getByRole('textbox', { name: /^Name$/i }));
    this.mobileInput = page
      .locator('[id="custDetails[0].customerPhone"]')
      .or(page.getByRole('textbox', { name: /Mobile No/i }));
    this.contactEmailInput = page
      .locator('[id="custDetails[0].customerEmail"]')
      .or(page.getByRole('textbox', { name: 'Email Address' }).nth(1));
    this.submitButton = page.getByRole('button', { name: 'Submit', exact: true });
    this.searchInput = page.getByPlaceholder('Search');
    this.successToast = page.getByText(OMAN_LEAD_UI.successMessage).first();
  }

  async gotoOmanPartnerLogin(): Promise<void> {
    await this.gotoWithRetry(omanPartnerLoginUrl());
    await this.dismissLanguageModalIfPresent();
    await this.partnerSignIn.expectLoginPageDisplayed();
    await expect(this.page).toHaveURL(OMAN_LEAD_ROUTES.login);
  }

  async loginAsOmanCaseToCasePartner(): Promise<void> {
    const credentials = omanCaseToCasePartnerCredentials();
    await this.partnerSignIn.login(credentials);
    await expect(this.page).toHaveURL(OMAN_LEAD_ROUTES.dashboard, {
      timeout: envConfig.navigationTimeout,
    });
    await this.waitForAppLoaderToClear();
    await this.dismissReleaseNotesIfPresent();
    await this.partnerSignIn.expectPartnerDashboard();
  }

  /**
   * Optional Latest Update / Release Note popup after Partner login.
   * Click Cancel when shown; continue when absent. Do not fail.
   * Overlay uses role=button, so a DOM click is required (same as PartnerAddOnPage).
   */
  async dismissReleaseNotesIfPresent(releaseNotesWaitMs = 12_000): Promise<void> {
    const latestUpdateHeading = this.page.getByRole('heading', { name: /^Latest Update$/i });
    const releaseNotesHeading = this.page.getByRole('heading', { name: /release notes?/i });
    const shown = await latestUpdateHeading
      .or(releaseNotesHeading)
      .first()
      .waitFor({ state: 'visible', timeout: releaseNotesWaitMs })
      .then(() => true)
      .catch(() => false);

    if (!shown) {
      return;
    }

    const cancelBtn = this.page
      .locator('.latest-update-modal')
      .getByRole('button', { name: 'Cancel', exact: true })
      .or(this.page.getByRole('button', { name: 'Cancel', exact: true }))
      .last();

    await cancelBtn
      .evaluate((el: HTMLElement) => el.click())
      .catch(async () => {
        await cancelBtn.click({ force: true });
      });

    await latestUpdateHeading.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => undefined);
    await this.page
      .locator('.latest-update-modal .modal')
      .waitFor({ state: 'hidden', timeout: 5_000 })
      .catch(() => undefined);
  }

  async expectAddLeadPageDisplayed(): Promise<void> {
    await expect(this.page).toHaveURL(OMAN_LEAD_ROUTES.addNewLead, {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.addNewLeadHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  /** Header Eng/Ar toggle can sit over Manage Leads — select Eng so it does not block. */
  async selectEnglishLanguage(): Promise<void> {
    const languageToggle = this.page.locator('#language, button.change-language').first();
    const eng = languageToggle
      .getByText(/^Eng$/i)
      .or(this.page.getByRole('button', { name: /^Eng\b/i }))
      .first();

    if (await eng.isVisible().catch(() => false)) {
      await eng.click({ force: true });
      await this.waitForAppLoaderToClear();
    }
  }

  /** Header Settings (gear) — sits after Eng/Ar and before the profile button. */
  async openSettingsMenu(): Promise<void> {
    const settingsButton = this.page
      .getByRole('navigation')
      .getByRole('button')
      .filter({ hasNotText: /Eng|Ar|MTEV|Partner Dashboard|controlled/i })
      .first();

    await expect(settingsButton).toBeVisible({ timeout: envConfig.defaultTimeout });
    await settingsButton.click();
    await expect(this.page.getByText(/General Settings/i).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  async openManageLeadsFromSettings(): Promise<void> {
    if (OMAN_LEAD_ROUTES.manageLead.test(this.page.url())) {
      await expect(this.manageLeadsHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
      return;
    }

    await this.selectEnglishLanguage();
    await this.openSettingsMenu();
    const manageLeads = this.page
      .getByRole('navigation')
      .getByRole('link', { name: /^Manage Leads$/i });
    await expect(manageLeads).toBeVisible({ timeout: envConfig.defaultTimeout });
    await manageLeads.click({ force: true });
    await this.page.waitForURL(OMAN_LEAD_ROUTES.manageLead, {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.manageLeadsHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async navigateToAddLead(): Promise<void> {
    await this.dismissReleaseNotesIfPresent(3_000);
    await this.openManageLeadsFromSettings();
    await this.addLeadButton.first().click();
    await this.expectAddLeadPageDisplayed();
  }

  async selectOrVerifyBulkDealLeadType(): Promise<void> {
    const radio = this.page.getByRole('radio', { name: /bulk deal/i });
    const typeVisible = await this.leadTypeControl
      .first()
      .isVisible()
      .catch(() => false);

    if (await radio.isVisible().catch(() => false)) {
      await radio.check({ force: true }).catch(async () => {
        await radio.click();
      });
      await expect(radio).toBeChecked();
      return;
    }

    if (typeVisible) {
      const current = (
        (await this.leadTypeControl.first().innerText().catch(() => '')) ||
        (await this.leadTypeControl.first().inputValue().catch(() => ''))
      ).trim();
      if (!/bulk deal/i.test(current)) {
        await this.selectMuiOption(this.leadTypeControl.first(), /Bulk Deal/i);
      }
      await expect(this.leadTypeControl.first()).toContainText(/Bulk Deal/i);
      return;
    }

    // Oman Bulk Deal partners have no Lead Type control on Add Lead —
    // deal type is the partner account. Verify the Oman Add Lead form instead.
    await this.expectAddLeadPageDisplayed();
    await expect(this.page.getByRole('heading', { name: 'Company Details' })).toBeVisible();
    await expect(this.page.getByRole('heading', { name: 'Customer Details' })).toBeVisible();
    await expect(this.page.getByRole('heading', { name: 'E-INVOICE' })).toBeVisible();
  }

  /**
   * Case-to-Case Add Lead. om1 has no Lead Type control (type is the partner
   * account). Select Case-to-Case when a radio/dropdown is present.
   */
  async expectCaseToCaseAddLeadFormDisplayed(): Promise<void> {
    await expect(this.page).toHaveURL(OMAN_LEAD_ROUTES.addNewLead, {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.tinInput).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.organizationInput).toBeVisible();
    await expect(this.contactNameInput).toBeVisible();
    await expect(this.contactEmailInput).toBeVisible();
    await expect(this.submitButton).toBeVisible();
  }

  async navigateToCaseToCaseAddLead(): Promise<void> {
    await this.dismissReleaseNotesIfPresent(3_000);
    await this.openManageLeadsFromSettings();
    await this.addLeadButton.first().click();
    await this.expectCaseToCaseAddLeadFormDisplayed();
  }

  async selectOrVerifyCaseToCaseLeadType(): Promise<void> {
    const radio = this.page.getByRole('radio', { name: /case[-\s]?to[-\s]?case/i });
    const typeVisible = await this.leadTypeControl
      .first()
      .isVisible()
      .catch(() => false);

    if (await radio.isVisible().catch(() => false)) {
      await radio.check({ force: true }).catch(async () => {
        await radio.click();
      });
      await expect(radio).toBeChecked();
      return;
    }

    if (typeVisible) {
      const current = (
        (await this.leadTypeControl.first().innerText().catch(() => '')) ||
        (await this.leadTypeControl.first().inputValue().catch(() => ''))
      ).trim();
      if (!/case[-\s]?to[-\s]?case/i.test(current)) {
        await this.selectMuiOption(this.leadTypeControl.first(), /Case[-\s]?to[-\s]?Case/i);
      }
      await expect(this.leadTypeControl.first()).toContainText(/Case[-\s]?to[-\s]?Case/i);
      return;
    }

    await this.expectCaseToCaseAddLeadFormDisplayed();
    await expect(this.page.getByText(/^TIN/i).first()).toBeVisible();
    await expect(this.page.getByText(/Organization Name/i).first()).toBeVisible();
  }

  /**
   * Case-to-Case TIN is required and editable on om1 Add Lead.
   * If the field is locked/hidden, skip fill rather than inventing a value.
   */
  async handleCaseToCaseTin(tin: string): Promise<'entered' | 'locked' | 'hidden'> {
    const visible = await this.tinInput.isVisible().catch(() => false);
    if (!visible) {
      return 'hidden';
    }
    if (await this.tinInput.isDisabled()) {
      return 'locked';
    }
    await this.tinInput.fill(tin);
    await expect(this.tinInput).toHaveValue(tin);
    return 'entered';
  }

  async fillCaseToCaseLeadForm(lead: OmanBulkDealLead): Promise<void> {
    const currentTin = await this.tinInput.inputValue().catch(() => '');
    if (currentTin !== lead.tin) {
      await this.handleCaseToCaseTin(lead.tin);
    }

    await this.organizationInput.fill(lead.organizationName);
    const companyEmail = this.page.locator('#email').first();
    if (
      (await companyEmail.isVisible().catch(() => false)) &&
      (await companyEmail.inputValue().catch(() => '')) === ''
    ) {
      await companyEmail.fill(lead.email);
    }

    const statusText = (await this.statusDropdown.innerText().catch(() => '')).trim();
    if (!statusText || /^status$/i.test(statusText)) {
      await this.selectFirstMuiOption(this.statusDropdown);
    }
    await this.selectCountryOman();
    await this.selectCurrencyOmrIfPresent();
    await this.industryInput.fill(lead.industry);
    await this.remarkInput.fill(lead.remark);
    await this.contactNameInput.fill(lead.customerName);
    await this.mobileInput.fill(lead.mobile);
    await this.contactEmailInput.fill(lead.email);
    await expect(this.contactEmailInput).toHaveValue(lead.email);
  }

  async expectLeadVisibleOnManageLeadsByEmail(email: string): Promise<void> {
    if (!OMAN_LEAD_ROUTES.manageLead.test(this.page.url())) {
      await this.openManageLeadsFromSettings();
    }
    await expect(this.searchInput).toBeVisible({ timeout: envConfig.defaultTimeout });
    await this.searchInput.fill(email);
    const row = this.page.locator('tr, [role="row"]').filter({ hasText: email }).first();
    await expect(row).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(row).toContainText(email);
  }

  async expectLeadStatusOnManageLeads(
    identifier: string,
    status: RegExp
  ): Promise<void> {
    if (!OMAN_LEAD_ROUTES.manageLead.test(this.page.url())) {
      await this.openManageLeadsFromSettings();
    }
    await expect(this.searchInput).toBeVisible({ timeout: envConfig.defaultTimeout });
    await this.searchInput.fill(identifier);
    const row = this.page.locator('tr, [role="row"]').filter({ hasText: identifier }).first();
    await expect(row).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(row).toContainText(status);
  }

  async fillOmanLeadForm(lead: OmanBulkDealLead): Promise<void> {
    await this.tinInput.fill(lead.tin);
    await expect(this.tinInput).toHaveValue(lead.tin);

    await this.organizationInput.fill(lead.organizationName);
    const statusText = (await this.statusDropdown.innerText().catch(() => '')).trim();
    if (!statusText || /status/i.test(statusText)) {
      await this.selectFirstMuiOption(this.statusDropdown);
    }
    await this.selectCountryOman();
    await this.selectCurrencyOmrIfPresent();
    await this.industryInput.fill(lead.industry);
    await this.remarkInput.fill(lead.remark);
    await this.contactNameInput.fill(lead.customerName);
    await this.mobileInput.fill(lead.mobile);
    await this.contactEmailInput.fill(lead.email);
    await expect(this.contactEmailInput).toHaveValue(lead.email);
  }

  async expectLeadDetailsEntered(lead: OmanBulkDealLead): Promise<void> {
    await expect(this.tinInput).toHaveValue(lead.tin);
    await expect(this.contactEmailInput).toHaveValue(lead.email);
    await expect(this.organizationInput).not.toHaveValue('');
    await expect(this.contactNameInput).not.toHaveValue('');
    await expect(this.mobileInput).not.toHaveValue('');
  }

  async submitAndExpectSuccess(): Promise<string> {
    await expect(this.submitButton).toBeEnabled();
    await this.submitButton.click();

    await Promise.race([
      this.page.waitForURL(OMAN_LEAD_ROUTES.manageLead, {
        timeout: envConfig.navigationTimeout,
      }),
      this.successToast.waitFor({ state: 'visible', timeout: envConfig.navigationTimeout }),
    ]);

    const toastVisible = await this.successToast.isVisible().catch(() => false);
    const onManageLead = OMAN_LEAD_ROUTES.manageLead.test(this.page.url());
    expect(
      toastVisible || onManageLead,
      `Lead creation did not succeed. URL: ${this.page.url()}`
    ).toBeTruthy();

    if (onManageLead) {
      await expect(this.manageLeadsHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
    }

    return toastVisible ? (await this.successToast.innerText()).trim() : 'Lead added successfully';
  }

  async expectLeadVisibleOnManageLeads(tin: string): Promise<void> {
    if (!OMAN_LEAD_ROUTES.manageLead.test(this.page.url())) {
      await this.openManageLeadsFromSettings();
    }

    await expect(this.searchInput).toBeVisible({ timeout: envConfig.defaultTimeout });
    await this.searchInput.fill(tin);
    const row = this.page.locator('tr, [role="row"]').filter({ hasText: tin }).first();
    await expect(row).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(row).toContainText(tin);
  }

  private async selectCountryOman(): Promise<void> {
    if (!(await this.countryDropdown.isVisible().catch(() => false))) {
      return;
    }
    const current = (await this.countryDropdown.innerText().catch(() => '')).trim();
    if (/oman/i.test(current)) {
      return;
    }
    await this.selectMuiOption(this.countryDropdown, 'Oman');
    await expect(this.countryDropdown).toContainText('Oman', { exact: false });
  }

  private async selectCurrencyOmrIfPresent(): Promise<void> {
    const visible = await this.currencyDropdown
      .first()
      .isVisible()
      .catch(() => false);
    if (!visible) {
      return;
    }
    const current = (await this.currencyDropdown.first().innerText().catch(() => '')).trim();
    if (/omr/i.test(current)) {
      return;
    }
    await this.selectMuiOption(this.currencyDropdown.first(), /OMR/i);
    await expect(this.currencyDropdown.first()).not.toContainText(/AED/i);
  }

  private async selectFirstMuiOption(dropdown: Locator): Promise<void> {
    await dropdown.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });
    await dropdown.click();
    const listbox = this.page.getByRole('listbox').last();
    await expect(listbox).toBeVisible({ timeout: envConfig.defaultTimeout });
    await listbox.getByRole('option').first().click();
  }

  private async selectMuiOption(dropdown: Locator, optionName: string | RegExp): Promise<void> {
    await dropdown.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });
    await dropdown.click();
    const listbox = this.page.getByRole('listbox').last();
    await expect(listbox).toBeVisible({ timeout: envConfig.defaultTimeout });
    const option =
      typeof optionName === 'string'
        ? listbox.getByRole('option', { name: optionName, exact: true })
        : listbox.getByRole('option', { name: optionName });
    await option.click();
  }
}
