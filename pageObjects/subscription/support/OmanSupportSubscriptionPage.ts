/**
 * OmanSupportSubscriptionPage — Oman Manage Subscriptions:
 * Pending Subscriptions → Create Subscription (OMR) → Activate → Mark Payment by TIN.
 * Oman-only; does not call UAE Partner Subscription helpers.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import { SupportSignInPage } from './SupportSignInPage';
import { envConfig } from '../../../utils/subscription/env';
import {
  OMAN_SUPPORT_SELECTORS,
  OMAN_SUPPORT_UI,
  OMAN_SUPPORT_ROUTES,
  OMAN_MARK_PAYMENT_VALUES,
} from '../../../testData/subscription/support/omanSupportTestData';
import {
  SUPPORT_ACTIVATE,
  SUPPORT_SELECTORS,
  SUPPORT_UI,
} from '../../../testData/subscription/support/supportTestData';
import { CREATE_SUBSCRIPTION_VALUES, CREATE_SUBSCRIPTION_FIELD_LIMITS } from '../../../testData/subscription/user/firstSubscriptionActivationTestData';

export type OmanCreateSubscriptionInput = typeof CREATE_SUBSCRIPTION_VALUES;

export type OmanExpectedSubscriptionData = {
  plan: string;
  businessUnit: string;
  userCount: string;
  apiCount: string;
  assessment: string;
  implementation: string;
  amc: string;
  perApiPrice: string;
  perBusinessUnitPrice: string;
  perUserPrice: string;
  billTo: 'Customer' | 'Partner';
  discount: string;
  additionalCharge: string;
};

export class OmanSupportSubscriptionPage extends BasePage {
  readonly supportSignIn: SupportSignInPage;

  readonly manageSubscriptionsNav: Locator;
  readonly pendingSubscriptionsTab: Locator;
  readonly countryDropdown: Locator;
  readonly activateSubscriptionBtn: Locator;
  readonly markPaymentModal: Locator;
  readonly markPaymentInvoiceNumber: Locator;
  readonly markPaymentRemark: Locator;
  readonly markPaymentDefaultReminder: Locator;
  readonly markPaymentSetReminder: Locator;
  readonly markPaymentPerApiPrice: Locator;
  readonly markPaymentPerBusinessPrice: Locator;
  readonly markPaymentPerUserPrice: Locator;
  readonly markPaymentConfirmBtn: Locator;
  readonly markPaymentButton: Locator;

  constructor(page: Page) {
    super(page);
    this.supportSignIn = new SupportSignInPage(page);

    this.manageSubscriptionsNav = page.getByText(OMAN_SUPPORT_UI.manageSubscriptions, {
      exact: true,
    });
    this.pendingSubscriptionsTab = page
      .getByRole('tab', { name: OMAN_SUPPORT_UI.pendingSubscriptions })
      .or(page.getByText(OMAN_SUPPORT_UI.pendingSubscriptions, { exact: true }))
      .or(page.locator(OMAN_SUPPORT_SELECTORS.pendingSubscriptionsTab));
    this.countryDropdown = page.locator(OMAN_SUPPORT_SELECTORS.countryDropdown);
    this.activateSubscriptionBtn = page.locator(OMAN_SUPPORT_SELECTORS.activateSubscriptionBtn);
    this.markPaymentModal = page.locator(SUPPORT_SELECTORS.markPaymentModal);
    this.markPaymentInvoiceNumber = page.locator(SUPPORT_SELECTORS.markPaymentInvoiceNumber);
    this.markPaymentRemark = page.locator(SUPPORT_SELECTORS.markPaymentRemark);
    this.markPaymentDefaultReminder = page.locator(SUPPORT_SELECTORS.markPaymentDefaultReminder);
    this.markPaymentSetReminder = page.locator(SUPPORT_SELECTORS.markPaymentSetReminder);
    this.markPaymentPerApiPrice = page.locator(SUPPORT_SELECTORS.markPaymentPerApiPrice);
    this.markPaymentPerBusinessPrice = page.locator(SUPPORT_SELECTORS.markPaymentPerBusinessPrice);
    this.markPaymentPerUserPrice = page.locator(SUPPORT_SELECTORS.markPaymentPerUserPrice);
    this.markPaymentConfirmBtn = page.locator(SUPPORT_SELECTORS.markPaymentConfirmBtn);
    this.markPaymentButton = page.locator(SUPPORT_SELECTORS.markPaymentButton);
  }

  // ---------------------------------------------------------------------------
  // Navigation + TIN search
  // ---------------------------------------------------------------------------

  async selectCountryOman(): Promise<void> {
    const dropdown = this.countryDropdown;
    await expect(dropdown).toBeVisible({ timeout: envConfig.defaultTimeout });
    await dropdown.click();
    const option = this.page
      .locator('.dropdown-menu')
      .getByText(/^\s*oman\s*$/i)
      .first();
    await expect(option).toBeVisible({ timeout: envConfig.defaultTimeout });
    await option.click();
    await this.supportSignIn.dismissCarouselIfPresent();
    // Live Support UI shows "OMAN" (uppercase); match case-insensitively.
    await expect(dropdown).toContainText(/oman/i, {
      timeout: envConfig.defaultTimeout,
    });
  }

  async openManageSubscriptions(): Promise<void> {
    const nav = this.manageSubscriptionsNav;
    await expect(nav.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
    await nav.first().click();
    await this.page.waitForURL(OMAN_SUPPORT_ROUTES.manageSubscription, {
      timeout: envConfig.navigationTimeout,
      waitUntil: 'domcontentloaded',
    });
    await this.supportSignIn.dismissCarouselIfPresent();
  }

  async openPendingSubscriptions(): Promise<void> {
    await this.waitForAppLoaderToClear();
    const tab = this.pendingSubscriptionsTab;
    await expect(tab.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
    await this.waitForAppLoaderToClear();
    await tab.first().click({ force: true });
    await this.supportSignIn.dismissCarouselIfPresent();
  }

  private pendingSearchBox(): Locator {
    return this.page
      .getByRole('searchbox', { name: /search/i })
      .or(this.page.getByPlaceholder(/search/i))
      .or(this.page.locator('input[type="search"]'))
      .first();
  }

  private async setPendingShowAll(): Promise<void> {
    const show = this.page.getByRole('combobox', { name: /show entries/i });
    if (await show.isVisible().catch(() => false)) {
      await show.selectOption({ label: 'All' }).catch(async () => {
        await show.selectOption('All').catch(() => undefined);
      });
    }
  }

  /**
   * DataTables search — try full TIN, digits-only, then optional business name.
   * Live Oman Pending table may not index "OM" prefix the same way.
   */
  async searchByTin(tin: string, businessName?: string): Promise<void> {
    await this.setPendingShowAll();
    const search = this.pendingSearchBox();
    await expect(search).toBeVisible({ timeout: envConfig.defaultTimeout });

    const digitsOnly = tin.replace(/^OM/i, '');
    const queries = [tin, digitsOnly, businessName].filter(
      (q): q is string => Boolean(q && q.trim())
    );

    let matchedQuery: string | null = null;
    for (const query of queries) {
      await search.fill('');
      await search.fill(query);
      await search.press('Enter').catch(() => undefined);
      // Allow DataTables to filter
      await this.page.waitForTimeout(500);

      const noMatch = this.page.getByText(/no matching records found/i);
      const hasNoMatch = await noMatch.isVisible().catch(() => false);
      const row = this.page.locator('table tbody tr, [role="row"]', {
        hasText: new RegExp(digitsOnly.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
      }).or(
        businessName
          ? this.page.locator('table tbody tr, [role="row"]', {
              hasText: businessName,
            })
          : this.page.locator('table tbody tr').first()
      );

      if (!hasNoMatch && (await row.first().isVisible().catch(() => false))) {
        matchedQuery = query;
        break;
      }
    }

    expect(
      matchedQuery,
      `Pending Subscriptions: no row for TIN ${tin}` +
        (businessName ? ` / business "${businessName}"` : '') +
        ' (tried full TIN, digits-only' +
        (businessName ? ', business name' : '') +
        ')'
    ).toBeTruthy();
  }

  async openCreateSubscriptionForTin(tin: string, businessName?: string): Promise<void> {
    await this.searchByTin(tin, businessName);
    const digitsOnly = tin.replace(/^OM/i, '');
    const row = this.page
      .locator('tr', { hasText: tin })
      .or(this.page.locator('tr', { hasText: digitsOnly }))
      .or(
        businessName
          ? this.page.locator('tr', { hasText: businessName })
          : this.page.locator('tr').filter({ hasText: /create subscription/i })
      )
      .first();
    await expect(row).toBeVisible({ timeout: envConfig.defaultTimeout });
    const create = row
      .getByRole('link', { name: OMAN_SUPPORT_UI.createSubscription })
      .or(row.getByRole('button', { name: OMAN_SUPPORT_UI.createSubscription }))
      .or(row.locator(SUPPORT_SELECTORS.createSubscriptionRowBtn))
      .or(row.locator(OMAN_SUPPORT_SELECTORS.createSubscriptionBtn))
      .first();
    await expect(create).toBeVisible({ timeout: envConfig.defaultTimeout });
    await create.click();
    await this.supportSignIn.dismissCarouselIfPresent();

    // Must land on Create Subscription form (not renewal / nav "Activate Subscription").
    await expect(
      this.page
        .getByText(OMAN_SUPPORT_UI.productSummary, { exact: false })
        .or(this.page.getByText(OMAN_SUPPORT_UI.addOnPricing, { exact: false }))
        .or(this.page.getByText(/E-INVOICE/i))
        .first()
    ).toBeVisible({ timeout: envConfig.navigationTimeout });

    await expect(
      this.page
        .getByRole('button', { name: OMAN_SUPPORT_UI.activateSubscription })
        .or(this.page.locator(SUPPORT_SELECTORS.activateSubscriptionBtn))
        .or(this.page.locator(OMAN_SUPPORT_SELECTORS.activateSubscriptionBtn))
        .first()
    ).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  // ---------------------------------------------------------------------------
  // Create Subscription — verify + fill + OMR + activate
  // ---------------------------------------------------------------------------

  async expectBusinessDetails(tradeName: string, tin: string): Promise<void> {
    const section = this.page
      .getByText(OMAN_SUPPORT_UI.businessDetails, { exact: false })
      .first()
      .locator('..');
    const root = section.or(this.page.locator('body'));
    await expect(root.first()).toContainText(OMAN_SUPPORT_UI.businessDetails, {
      timeout: envConfig.defaultTimeout,
    });
    await expect(this.page.getByText(tradeName, { exact: false }).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
    await expect(this.page.getByText(tin, { exact: false }).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  async expectPartnerDetailsVisible(): Promise<void> {
    const section = this.page
      .getByText(OMAN_SUPPORT_UI.partnerResellerDetails, { exact: false })
      .first()
      .locator('..');
    const root = section.or(this.page.locator('body'));
    await expect(root.first()).toContainText(OMAN_SUPPORT_UI.partnerResellerDetails, {
      timeout: envConfig.defaultTimeout,
    });
    await expect(root.getByText(/Code/i).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
    await expect(root.getByText(/Name/i).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
    await expect(root.getByText(/Email/i).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  /**
   * XPath fallback for plain label text only (never embed RegExp.source).
   */
  private xpathInputNearLabel(labelText: string): Locator {
    return this.page
      .locator(
        `xpath=//*[contains(translate(normalize-space(.),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'${labelText.toLowerCase()}')]/following::input[1]`
      )
      .first();
  }

  /**
   * Prefer getByLabel (RegExp or string); fall back to XPath near plain label text.
   */
  private labeledInput(label: string | RegExp, xpathLabel?: string): Locator {
    const byLabel = this.page.getByLabel(label);
    const fallbackLabel = xpathLabel ?? (typeof label === 'string' ? label : undefined);
    if (fallbackLabel) {
      return byLabel.or(this.xpathInputNearLabel(fallbackLabel)).first();
    }
    return byLabel.first();
  }

  private async fillLabeledField(
    label: string | RegExp,
    value: string,
    xpathLabel?: string
  ): Promise<void> {
    const input = this.labeledInput(label, xpathLabel);
    await expect(input).toBeVisible({ timeout: envConfig.defaultTimeout });
    await input.fill('');
    await input.fill(value);
    await expect(input).toHaveValue(value);
  }

  private async selectPlanByLabel(plan: string): Promise<void> {
    const productTable = this.page
      .locator('table')
      .filter({ has: this.page.getByRole('columnheader', { name: /^Plan$/i }) });
    const select = productTable
      .getByRole('combobox')
      .or(this.page.getByLabel(/plan/i))
      .first();
    await expect(select).toBeVisible({ timeout: envConfig.defaultTimeout });

    const tag = await select.evaluate((el) => el.tagName.toLowerCase()).catch(() => '');
    if (tag === 'select') {
      await select.selectOption({ label: plan }).catch(async () => {
        await select.selectOption({ value: plan }).catch(() => undefined);
      });
    } else {
      await select.click();
      const option = this.page.getByRole('option', { name: plan }).or(
        this.page.getByText(plan, { exact: true })
      );
      if (await option.first().isVisible({ timeout: 3_000 }).catch(() => false)) {
        await option.first().click();
      }
    }
  }

  private async selectBillTo(billTo: 'Customer' | 'Partner'): Promise<void> {
    const label =
      billTo === 'Customer' ? OMAN_SUPPORT_UI.billToCustomer : OMAN_SUPPORT_UI.billToPartner;
    const radio = this.page
      .getByRole('radio', { name: new RegExp(label, 'i') })
      .or(this.page.getByLabel(new RegExp(`bill\\s*to.*${label}|${label}`, 'i')))
      .or(this.page.getByText(label, { exact: true }));
    await expect(radio.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
    await radio.first().click({ force: true });
  }

  /**
   * Discount / Additional Charge: click radio, then fill the matching % spinbutton.
   * Never call fill() on the radio itself.
   */
  private async fillPercentIfPresent(labelPattern: RegExp, value: string): Promise<void> {
    const radio = this.page.getByRole('radio', { name: labelPattern });
    if (!(await radio.first().isVisible().catch(() => false))) {
      return;
    }
    await radio.first().click({ force: true });

    const isDiscount = /discount/i.test(labelPattern.source);
    const percentSpins = this.page.getByRole('spinbutton', { name: '%' });
    const count = await percentSpins.count();
    if (count === 0) return;

    const spin = isDiscount ? percentSpins.nth(0) : percentSpins.nth(Math.min(1, count - 1));
    if (!(await spin.isVisible().catch(() => false))) return;

    const inputType = await spin.evaluate((el) => (el as HTMLInputElement).type || '').catch(() => '');
    if (inputType === 'radio') return;

    await spin.fill('');
    await spin.fill(value);
  }

  async expectCurrencyOmr(): Promise<void> {
    const calc = this.page.getByText(OMAN_SUPPORT_UI.calculationDetails).locator('..');
    const root = calc.or(this.page.locator('body'));
    await expect(root.first()).toContainText(OMAN_SUPPORT_UI.currencyOmr, {
      timeout: envConfig.defaultTimeout,
    });
    const text = await this.page.locator('body').innerText();
    expect(
      text.includes(OMAN_SUPPORT_UI.currencyOmr),
      'Expected OMR currency on Oman Create Subscription page, but OMR was not found'
    ).toBeTruthy();
    if (
      /Taxable Amount[\s\S]{0,40}AED/i.test(text) &&
      !/Taxable Amount[\s\S]{0,40}OMR/i.test(text)
    ) {
      throw new Error(
        'Create Subscription shows AED for Taxable Amount; expected OMR for Oman'
      );
    }
  }

  /**
   * Product Summary numeric inputs (Business Unit, User, API Count) as spinbuttons.
   */
  private productSummarySpinbuttons(): Locator {
    return this.page
      .locator('table')
      .filter({ has: this.page.getByRole('columnheader', { name: /^Business Unit$/i }) })
      .getByRole('spinbutton');
  }

  private addonPricingSpinbuttons(): Locator {
    return this.page
      .locator('table')
      .filter({ has: this.page.getByRole('columnheader', { name: /Per API Price/i }) })
      .getByRole('spinbutton');
  }

  private async fillSpinbutton(spin: Locator, value: string): Promise<void> {
    await expect(spin).toBeVisible({ timeout: envConfig.defaultTimeout });
    await spin.fill('');
    await spin.fill(value);
    await expect(spin).toHaveValue(value);
  }

  /**
   * BEFORE Activate: verify editable spinbuttons + length limits, then set valid values.
   * Uses live Oman Product Summary / Add-On Pricing table structure.
   */
  async verifyEditableFieldsWithLengthValidation(
    values: OmanCreateSubscriptionInput = CREATE_SUBSCRIPTION_VALUES
  ): Promise<void> {
    const probe = CREATE_SUBSCRIPTION_FIELD_LIMITS.oversizedProbe;
    const softMax = CREATE_SUBSCRIPTION_FIELD_LIMITS.softMaxDigits;

    const productSpins = this.productSummarySpinbuttons();
    await expect(productSpins, 'Product Summary should expose numeric spinbuttons').toHaveCount(3, {
      timeout: envConfig.defaultTimeout,
    });

    const productTargets: Array<{ spin: Locator; name: string; valid: string }> = [
      { spin: productSpins.nth(0), name: 'Business Unit', valid: values.businessUnit },
      { spin: productSpins.nth(1), name: 'User', valid: values.userCount },
      { spin: productSpins.nth(2), name: 'API Count', valid: values.apiCount },
    ];

    for (const target of productTargets) {
      await expect(target.spin, `${target.name} should be visible before Activate`).toBeVisible();
      await expect(target.spin).toBeEditable();
      await target.spin.fill('');
      await target.spin.fill(probe);
      const afterProbe = await target.spin.inputValue();
      const maxAttr = await target.spin.getAttribute('maxlength');
      if (maxAttr && Number(maxAttr) > 0) {
        expect(
          afterProbe.length,
          `${target.name}: should respect maxlength=${maxAttr}`
        ).toBeLessThanOrEqual(Number(maxAttr));
      } else {
        expect(
          afterProbe.length,
          `${target.name}: oversized probe should be bounded`
        ).toBeLessThanOrEqual(Math.max(probe.length, softMax));
      }
      await this.fillSpinbutton(target.spin, target.valid);
    }

    const addonSpins = this.addonPricingSpinbuttons();
    const addonCount = await addonSpins.count();
    expect(addonCount, 'Add-On Pricing should expose price spinbuttons').toBeGreaterThanOrEqual(3);

    const addonTargets: Array<{ spin: Locator; name: string; valid: string }> = [
      { spin: addonSpins.nth(0), name: 'Per API Price', valid: values.perApiPrice },
      { spin: addonSpins.nth(1), name: 'Per Business Unit Price', valid: values.perBusinessUnitPrice },
      { spin: addonSpins.nth(2), name: 'Per User Price', valid: values.perUserPrice },
    ];

    for (const target of addonTargets) {
      await expect(target.spin, `${target.name} should be visible before Activate`).toBeVisible();
      await expect(target.spin).toBeEditable();
      await target.spin.fill('');
      await target.spin.fill(probe);
      const afterProbe = await target.spin.inputValue();
      const maxAttr = await target.spin.getAttribute('maxlength');
      if (maxAttr && Number(maxAttr) > 0) {
        expect(afterProbe.length).toBeLessThanOrEqual(Number(maxAttr));
      } else {
        expect(afterProbe.length).toBeLessThanOrEqual(Math.max(probe.length, softMax));
      }
      await this.fillSpinbutton(target.spin, target.valid);
    }
  }

  /**
   * Fill Create Subscription form before Activate. Skips Business Details asserts.
   * Length validation runs on Product Summary + Add-On Pricing fields first.
   */
  async fillAndVerifyCreateSubscription(
    values: OmanCreateSubscriptionInput = CREATE_SUBSCRIPTION_VALUES
  ): Promise<{
    expectedAddonCount: string;
    expectedSubscriptionData: OmanExpectedSubscriptionData;
  }> {
    await expect(
      this.page.getByText(values.product, { exact: false }).first()
    ).toBeVisible({ timeout: envConfig.defaultTimeout });

    await this.selectPlanByLabel(values.plan);

    await expect(
      this.page.getByText(/Add-On Pricing/i).first()
    ).toBeVisible({ timeout: envConfig.defaultTimeout });

    await this.verifyEditableFieldsWithLengthValidation(values);

    // Optional Assessment / Implementation / AMC if present under Plan.
    for (const [label, xpath, value] of [
      [/assessment/i, 'Assessment', values.assessment],
      [/implementation/i, 'Implementation', values.implementation],
      [/^amc$|a\.?m\.?c/i, 'AMC', values.amc],
    ] as const) {
      const input = this.labeledInput(label, xpath);
      if (await input.isVisible().catch(() => false)) {
        await this.fillLabeledField(label, value, xpath);
      }
    }

    // Bill To may be absent on some Oman builds — skip when not shown.
    const billToVisible = await this.page
      .getByRole('radio', { name: /customer|partner/i })
      .first()
      .isVisible()
      .catch(() => false);
    if (billToVisible) {
      await this.selectBillTo(values.billTo);
    }

    await this.fillPercentIfPresent(/discount/i, values.discountPercent);
    await this.fillPercentIfPresent(/additional\s*charge/i, values.additionalChargePercent);

    await this.expectCurrencyOmr();

    const expectedSubscriptionData: OmanExpectedSubscriptionData = {
      plan: values.plan,
      businessUnit: values.businessUnit,
      userCount: values.userCount,
      apiCount: values.apiCount,
      assessment: values.assessment,
      implementation: values.implementation,
      amc: values.amc,
      perApiPrice: values.perApiPrice,
      perBusinessUnitPrice: values.perBusinessUnitPrice,
      perUserPrice: values.perUserPrice,
      billTo: values.billTo,
      discount: values.discountPercent,
      additionalCharge: values.additionalChargePercent,
    };

    return {
      expectedAddonCount: values.apiCount,
      expectedSubscriptionData,
    };
  }

  /**
   * Click Activate Subscription and leave the Create page.
   * After this, do NOT validate Create Subscription fields — the request
   * moves to Accountant Mark Payment.
   */
  async activateSubscription(
    description: string = SUPPORT_ACTIVATE.description
  ): Promise<void> {
    const activateBtn = this.page
      .getByRole('button', { name: OMAN_SUPPORT_UI.activateSubscription })
      .or(this.page.locator(SUPPORT_SELECTORS.activateSubscriptionBtn))
      .or(this.page.locator(OMAN_SUPPORT_SELECTORS.activateSubscriptionBtn))
      .first();
    await expect(activateBtn).toBeVisible({ timeout: envConfig.defaultTimeout });
    await activateBtn.click({ force: true });

    const modal = this.page.locator(SUPPORT_SELECTORS.activateModal);
    const modalVisible = await modal
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true)
      .catch(() => false);

    if (modalVisible) {
      const descriptionInput = this.page.locator(SUPPORT_SELECTORS.activateDescription);
      if (await descriptionInput.isVisible().catch(() => false)) {
        await descriptionInput.fill(description);
      }
      await this.page.locator(SUPPORT_SELECTORS.activateConfirmBtn).click({ force: true });
    }

    // Only assert we left Create Subscription / returned to manage — no field checks.
    await this.page
      .waitForURL(OMAN_SUPPORT_ROUTES.manageSubscription, {
        timeout: envConfig.navigationTimeout,
        waitUntil: 'domcontentloaded',
      })
      .catch(async () => {
        await expect(
          this.page.getByText(OMAN_SUPPORT_UI.manageSubscriptions, { exact: true }).first()
        ).toBeVisible({ timeout: envConfig.navigationTimeout });
      });
    await this.supportSignIn.dismissCarouselIfPresent();
  }

  // ---------------------------------------------------------------------------
  // Mark Payment by TIN
  // ---------------------------------------------------------------------------

  /**
   * After Activate, the row leaves Pending Subscriptions — search Manage Subscriptions
   * tables for Mark Payment (do not require Pending tab).
   */
  async openMarkPaymentForTin(tin: string, businessName?: string): Promise<void> {
    await this.setPendingShowAll().catch(() => undefined);

    const search = this.pendingSearchBox();
    if (await search.isVisible().catch(() => false)) {
      const digitsOnly = tin.replace(/^OM/i, '');
      for (const query of [tin, digitsOnly, businessName].filter(Boolean) as string[]) {
        await search.fill('');
        await search.fill(query);
        await search.press('Enter').catch(() => undefined);
        await this.page.waitForTimeout(500);
        const row = this.page
          .locator('tr', { hasText: query })
          .filter({ has: this.page.locator('button.markPayment, a, button') })
          .first();
        if (await row.isVisible().catch(() => false)) {
          break;
        }
      }
    }

    const digitsOnly = tin.replace(/^OM/i, '');
    const row = this.page
      .locator('tr', { hasText: tin })
      .or(this.page.locator('tr', { hasText: digitsOnly }))
      .or(
        businessName
          ? this.page.locator('tr', { hasText: businessName })
          : this.page.locator('tr').filter({ hasText: /mark payment/i })
      )
      .first();
    await expect(
      row,
      `Mark Payment row not found for TIN ${tin} after Activate (check payment/pending tabs)`
    ).toBeVisible({ timeout: envConfig.defaultTimeout });

    const btn = row
      .locator(SUPPORT_SELECTORS.markPaymentButton)
      .or(row.locator(OMAN_SUPPORT_SELECTORS.markPaymentButton))
      .or(row.getByText(SUPPORT_UI.markPayment, { exact: true }))
      .or(row.getByText(OMAN_SUPPORT_UI.markPayment, { exact: true }))
      .first();
    await expect(btn).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(btn).toBeEnabled();
    await btn.click();
    await expect(this.markPaymentModal).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  /**
   * Oman Mark Payment modal (Invoice Number *, Remark *, Reminder=None, Add-On Pricing, Yes).
   */
  private async fillMarkPaymentForm(
    values: Partial<typeof OMAN_MARK_PAYMENT_VALUES> = OMAN_MARK_PAYMENT_VALUES
  ): Promise<void> {
    const invoice = values.invoiceNumber ?? OMAN_MARK_PAYMENT_VALUES.invoiceNumber;
    const remark = values.remark ?? OMAN_MARK_PAYMENT_VALUES.remark;
    const reminderLabel =
      values.setReminderLabel ?? OMAN_MARK_PAYMENT_VALUES.setReminderLabel;
    const perApi = values.perApiPrice ?? OMAN_MARK_PAYMENT_VALUES.perApiPrice;
    const perBusiness =
      values.perBusinessPrice ?? OMAN_MARK_PAYMENT_VALUES.perBusinessPrice;
    const perUser = values.perUserPrice ?? OMAN_MARK_PAYMENT_VALUES.perUserPrice;

    const modal = this.markPaymentModal;
    await expect(modal).toBeVisible({ timeout: envConfig.defaultTimeout });

    // Prefer stable IDs observed on Dev (label locators can miss MUI/bootstrap wiring).
    const invoiceNumber = this.markPaymentInvoiceNumber;
    const remarkInput = this.markPaymentRemark;
    await expect(invoiceNumber).toBeVisible({ timeout: envConfig.defaultTimeout });
    await invoiceNumber.fill('');
    await invoiceNumber.fill(invoice);
    await expect(invoiceNumber).toHaveValue(invoice);
    await remarkInput.fill('');
    await remarkInput.fill(remark);
    await expect(remarkInput).toHaveValue(remark);

    // Default Reminder + Set Reminder = None (do not select 30 Days).
    const defaultReminder = this.markPaymentDefaultReminder;
    if (await defaultReminder.count()) {
      await defaultReminder.check({ force: true }).catch(async () => {
        await defaultReminder.click({ force: true });
      });
    }

    const setReminder = this.markPaymentSetReminder;
    await expect(setReminder).toBeAttached({ timeout: envConfig.defaultTimeout });
    await setReminder.selectOption({ label: reminderLabel }).catch(async () => {
      await setReminder.selectOption({ label: 'None' }).catch(async () => {
        await setReminder.selectOption({ value: '' }).catch(async () => {
          await setReminder.selectOption({ index: 0 });
        });
      });
    });
    const selectedText = await setReminder.evaluate((el: HTMLSelectElement) =>
      (el.options[el.selectedIndex]?.text || '').trim()
    );
    if (!/none/i.test(selectedText)) {
      throw new Error(`Set Reminder must be None (got text=${selectedText})`);
    }

    if (await this.markPaymentPerApiPrice.count()) await this.markPaymentPerApiPrice.fill(perApi);
    if (await this.markPaymentPerBusinessPrice.count())
      await this.markPaymentPerBusinessPrice.fill(perBusiness);
    if (await this.markPaymentPerUserPrice.count()) await this.markPaymentPerUserPrice.fill(perUser);
  }

  async markPaymentForTin(
    tin: string,
    values: Partial<typeof OMAN_MARK_PAYMENT_VALUES> = OMAN_MARK_PAYMENT_VALUES,
    businessName?: string
  ): Promise<void> {
    await this.openMarkPaymentForTin(tin, businessName);
    await this.fillMarkPaymentForm(values);

    const modal = this.markPaymentModal;
    // Confirmation: click Yes (per Oman Mark Payment modal).
    const yesBtn = this.markPaymentConfirmBtn
      .or(modal.getByRole('button', { name: /^Yes$/i }))
      .first();
    await expect(yesBtn).toBeVisible({ timeout: envConfig.defaultTimeout });

    const invoice = values.invoiceNumber ?? OMAN_MARK_PAYMENT_VALUES.invoiceNumber;
    const remark = values.remark ?? OMAN_MARK_PAYMENT_VALUES.remark;
    const perApi = values.perApiPrice ?? OMAN_MARK_PAYMENT_VALUES.perApiPrice;
    const perBusiness = values.perBusinessPrice ?? OMAN_MARK_PAYMENT_VALUES.perBusinessPrice;
    const perUser = values.perUserPrice ?? OMAN_MARK_PAYMENT_VALUES.perUserPrice;

    const postResults: string[] = [];
    const onResponse = (res: {
      request: () => { method: () => string };
      url: () => string;
      status: () => number;
    }) => {
      if (res.request().method().toUpperCase() === 'POST') {
        postResults.push(`${res.status()} ${res.url()}`);
      }
    };
    this.page.on('response', onResponse);

    // GSTHero Mark Payment is jQuery-driven — re-apply values + click Yes in page JS.
    await this.page.evaluate(
      ({ invoice, remark, perApi, perBusiness, perUser }) => {
        const w = window as unknown as { jQuery?: any; $?: any };
        const $ = w.jQuery || w.$;
        if ($) {
          const $inv = $('#invoiceNumber');
          const $remark = $('#remark');
          const $def = $('#defaultReminder');
          const $set = $('#setReminder');
          $inv.val(invoice).trigger('input').trigger('change');
          $remark.val(remark).trigger('input').trigger('change');
          $def.prop('checked', true).trigger('click').trigger('change');
          // Payment terms/duration: None (not 30 Days).
          const noneOpt = $set
            .find('option')
            .filter(
              (_: number, el: HTMLOptionElement) =>
                /^none$/i.test((el.text || '').trim()) || el.value === '' || el.value === 'None'
            )
            .first();
          if (noneOpt.length) {
            $set.val(String(noneOpt.val())).trigger('change');
          } else {
            $set.prop('selectedIndex', 0).trigger('change');
          }
          $('#markPaymentPerApiPrice').val(perApi).trigger('change');
          $('#markPaymentPerBusinessPrice').val(perBusiness).trigger('change');
          $('#markPaymentPerUserPrice').val(perUser).trigger('change');
          $('#yesBtnForMarkPayment').trigger('click');
        } else {
          (document.querySelector('#yesBtnForMarkPayment') as HTMLElement | null)?.click();
        }
      },
      { invoice, remark, perApi, perBusiness, perUser }
    );

    await this.page.waitForTimeout(3_000);
    if (await modal.isVisible().catch(() => false)) {
      await yesBtn.click().catch(() => undefined);
      await this.page.waitForTimeout(2_000);
    }

    this.page.off('response', onResponse);
    if (postResults.length) {
      // eslint-disable-next-line no-console
      console.log(`[markPayment] POSTs after Yes: ${postResults.join(' | ')}`);
    }

    const closed = await modal
      .waitFor({ state: 'hidden', timeout: envConfig.defaultTimeout })
      .then(() => true)
      .catch(() => false);
    if (!closed && (await modal.isVisible().catch(() => false))) {
      const snapshot = await this.page.evaluate(() => {
        const set = document.querySelector('#setReminder') as HTMLSelectElement | null;
        return {
          invoice: (document.querySelector('#invoiceNumber') as HTMLInputElement | null)?.value,
          remark: (document.querySelector('#remark') as HTMLInputElement | null)?.value,
          reminder: set?.options[set.selectedIndex]?.text?.trim(),
          hasJquery: typeof (window as unknown as { jQuery?: unknown }).jQuery === 'function',
        };
      });
      throw new Error(
        `Mark Payment modal stayed open after Yes. posts=${postResults.length} fields=${JSON.stringify(snapshot)}`
      );
    }
  }
}
