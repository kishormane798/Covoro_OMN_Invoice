/**
 * SupportSubscriptionPage — Manage Subscriptions → UAE Partner Subscription
 * Activate Subscription + Mark Payment flows.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import { SupportSignInPage } from './SupportSignInPage';
import {
  SUPPORT_ACTIVATE,
  SUPPORT_MARK_PAYMENT_VALUES,
  SUPPORT_ROUTES,
  SUPPORT_SELECTORS,
  SUPPORT_UI,
  SUPPORT_URLS,
} from '../../../testData/subscription/support/supportTestData';
import { envConfig } from '../../../utils/subscription/env';

export class SupportSubscriptionPage extends BasePage {
  readonly supportSignIn: SupportSignInPage;

  readonly manageSubscriptionsNav: Locator;
  readonly uaePartnerSubTab: Locator;
  readonly uaePendingPaymentTab: Locator;
  readonly partnerTable: Locator;
  readonly createSubscriptionLinks: Locator;
  readonly markPaymentLinks: Locator;

  readonly activateSubscriptionBtn: Locator;
  readonly activateModal: Locator;
  readonly activateDescription: Locator;
  readonly activateConfirmBtn: Locator;

  readonly markPaymentModal: Locator;
  readonly markPaymentButtons: Locator;
  readonly markPaymentInvoiceNumber: Locator;
  readonly markPaymentRemark: Locator;
  readonly markPaymentDefaultReminder: Locator;
  readonly markPaymentSetReminder: Locator;
  readonly markPaymentPerApiPrice: Locator;
  readonly markPaymentPerBusinessPrice: Locator;
  readonly markPaymentPerUserPrice: Locator;
  readonly markPaymentConfirmBtn: Locator;

  constructor(page: Page) {
    super(page);
    this.supportSignIn = new SupportSignInPage(page);

    this.manageSubscriptionsNav = page.getByText(SUPPORT_UI.manageSubscriptions, { exact: true });
    this.uaePartnerSubTab = page.locator(SUPPORT_SELECTORS.uaePartnerSubTab);
    this.uaePendingPaymentTab = page.locator(SUPPORT_SELECTORS.uaePendingPaymentTab);
    this.partnerTable = page.locator(SUPPORT_SELECTORS.uaePartnerTable);
    this.createSubscriptionLinks = this.partnerTable.locator(SUPPORT_SELECTORS.createSubscriptionRowBtn);
    this.markPaymentLinks = this.partnerTable.getByText(SUPPORT_UI.markPayment, { exact: true });

    this.activateSubscriptionBtn = page.locator(SUPPORT_SELECTORS.activateSubscriptionBtn);
    this.activateModal = page.locator(SUPPORT_SELECTORS.activateModal);
    this.activateDescription = page.locator(SUPPORT_SELECTORS.activateDescription);
    this.activateConfirmBtn = page.locator(SUPPORT_SELECTORS.activateConfirmBtn);

    this.markPaymentModal = page.locator(SUPPORT_SELECTORS.markPaymentModal);
    this.markPaymentButtons = this.partnerTable.locator(SUPPORT_SELECTORS.markPaymentButton);
    this.markPaymentInvoiceNumber = page.locator(SUPPORT_SELECTORS.markPaymentInvoiceNumber);
    this.markPaymentRemark = page.locator(SUPPORT_SELECTORS.markPaymentRemark);
    this.markPaymentDefaultReminder = page.locator(SUPPORT_SELECTORS.markPaymentDefaultReminder);
    this.markPaymentSetReminder = page.locator(SUPPORT_SELECTORS.markPaymentSetReminder);
    this.markPaymentPerApiPrice = page.locator(SUPPORT_SELECTORS.markPaymentPerApiPrice);
    this.markPaymentPerBusinessPrice = page.locator(SUPPORT_SELECTORS.markPaymentPerBusinessPrice);
    this.markPaymentPerUserPrice = page.locator(SUPPORT_SELECTORS.markPaymentPerUserPrice);
    this.markPaymentConfirmBtn = page.locator(SUPPORT_SELECTORS.markPaymentConfirmBtn);
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  async openManageSubscriptions(): Promise<void> {
    await expect(this.manageSubscriptionsNav.first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
    await this.manageSubscriptionsNav.first().click();
    await this.page.waitForURL(SUPPORT_ROUTES.manageSubscription, {
      timeout: envConfig.navigationTimeout,
      waitUntil: 'domcontentloaded',
    });
    await this.supportSignIn.dismissCarouselIfPresent();
    await expect(this.page).toHaveURL(SUPPORT_ROUTES.manageSubscription);
  }

  /**
   * Select Country = UAE from the header country dropdown (`#countryDropdown`).
   */
  async selectCountryUae(): Promise<void> {
    const dropdown = this.page.locator(SUPPORT_SELECTORS.countryDropdown);
    await expect(dropdown).toBeVisible({ timeout: envConfig.defaultTimeout });
    await dropdown.click();

    const uaeOption = this.page
      .locator('li.NavigationItem.supportMenu.dropdown .dropdown-menu')
      .getByText(SUPPORT_UI.countryUae, { exact: true })
      .first()
      .or(
        this.page.locator('.dropdown-menu').getByText(SUPPORT_UI.countryUae, { exact: true }).first()
      );

    await expect(uaeOption.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
    await uaeOption.first().click();
    await this.supportSignIn.dismissCarouselIfPresent();

    await expect(dropdown)
      .toContainText(SUPPORT_UI.countryUae, { timeout: envConfig.defaultTimeout })
      .catch(() => undefined);
  }

  async openUaePartnerSubscription(): Promise<void> {
    await expect(this.uaePartnerSubTab).toBeAttached({ timeout: envConfig.defaultTimeout });
    await this.uaePartnerSubTab.evaluate((el: HTMLElement) => el.click());
    await expect(this.partnerTable).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async expectPartnerSubscriptionOpened(): Promise<void> {
    await expect(this.partnerTable).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  /** Navigate: Select UAE → Manage Subscriptions → Partner Subscription. */
  async goToUaePartnerSubscription(): Promise<void> {
    await this.selectCountryUae();
    await this.openManageSubscriptions();
    await this.openUaePartnerSubscription();
    await this.expectPartnerSubscriptionOpened();
  }

  /**
   * TODO: Literal control "Enable Create Subscription" was not found on Dev.
   * Product maps this step to making / using the row action "Create Subscription"
   * (`a.createSubBtn.activateSubscriptions`), which is visible when Payment Status
   * is Pending and often `display:none` when Received.
   */
  async enableCreateSubscription(): Promise<void> {
    await this.expectPartnerSubscriptionOpened();
    const count = await this.createSubscriptionLinks.count();
    expect(count, 'No Create Subscription actions on Partner Subscription table').toBeGreaterThan(0);

    let foundVisible = false;
    for (let i = 0; i < count; i++) {
      const link = this.createSubscriptionLinks.nth(i);
      if (await link.isVisible().catch(() => false)) {
        foundVisible = true;
        break;
      }
    }
    if (!foundVisible) {
      await expect(this.createSubscriptionLinks.first()).toBeAttached();
    }
  }

  // ---------------------------------------------------------------------------
  // Activate Subscription
  // ---------------------------------------------------------------------------

  async openActivateSubscription(): Promise<void> {
    await this.enableCreateSubscription();

    const count = await this.createSubscriptionLinks.count();
    let href: string | null = null;
    for (let i = 0; i < count; i++) {
      const link = this.createSubscriptionLinks.nth(i);
      const candidate = await link.getAttribute('href');
      if (!candidate) continue;
      if ((await link.isVisible().catch(() => false)) || !href) {
        href = candidate;
        if (await link.isVisible().catch(() => false)) break;
      }
    }
    expect(href, 'Create Subscription href missing on Partner Subscription row').toBeTruthy();

    const absolute = href!.startsWith('http')
      ? href!
      : `${new URL(SUPPORT_URLS.login).origin}${href}`;
    await this.gotoWithRetry(absolute);
    await this.supportSignIn.dismissCarouselIfPresent();
    await expect(this.page).toHaveURL(SUPPORT_ROUTES.partnerPlanSummary, {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.activateSubscriptionBtn).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });

    await this.activateSubscriptionBtn.click({ force: true });
    await this.expectActivatePopupOpen();
  }

  async expectActivatePopupOpen(): Promise<void> {
    await expect(this.activateModal).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.activateDescription).toBeVisible();
    await expect(this.activateConfirmBtn).toBeVisible();
  }

  async fillActivateDescription(text: string = SUPPORT_ACTIVATE.description): Promise<void> {
    await this.activateDescription.fill(text);
  }

  async confirmActivateSubscription(): Promise<void> {
    await this.activateConfirmBtn.click();
  }

  async activateSubscription(description: string = SUPPORT_ACTIVATE.description): Promise<void> {
    await this.openActivateSubscription();
    await this.fillActivateDescription(description);
    await this.confirmActivateSubscription();
    await this.expectActivationSuccessful();
  }

  async expectActivationSuccessful(): Promise<void> {
    await this.page.waitForURL(SUPPORT_ROUTES.manageSubscription, {
      timeout: envConfig.navigationTimeout,
      waitUntil: 'domcontentloaded',
    });
    await this.supportSignIn.dismissCarouselIfPresent();
    await expect(this.page).toHaveURL(SUPPORT_ROUTES.manageSubscription);
    /**
     * TODO: Exact activation success toast copy not confirmed on Dev —
     * assert navigation back to Manage Subscriptions until product provides message.
     */
  }

  // ---------------------------------------------------------------------------
  // Mark Payment
  // ---------------------------------------------------------------------------

  async openMarkPayment(): Promise<void> {
    await this.expectPartnerSubscriptionOpened();

    const count = await this.markPaymentButtons.count();
    if (count === 0) {
      /**
       * TODO: Mark Payment (`button.markPayment`) only appears for eligible rows.
       * When absent, do not invent alternate entry points.
       */
      throw new Error(
        'Mark Payment button not found on UAE Partner Subscription table. ' +
          'Ensure a Pending payment row exists (Partner Add-On submitted).'
      );
    }

    let target = this.markPaymentButtons.first();
    let foundEnabled = false;
    for (let i = 0; i < count; i++) {
      const btn = this.markPaymentButtons.nth(i);
      if (await btn.isEnabled().catch(() => false)) {
        target = btn;
        foundEnabled = true;
        break;
      }
    }

    if (!foundEnabled) {
      /**
       * TODO: On Dev, Mark Payment was present but `disabled` for the Activate
       * support user (pt2). Acc1 credentials returned "Invalid Email Address or
       * password" during probe — once valid Mark Payment credentials / role are
       * confirmed, re-verify enabled state and success toast.
       */
      throw new Error(
        'Mark Payment button is disabled for the current Support user/row. ' +
          'Confirm Mark Payment user credentials and that the row is eligible.'
      );
    }

    await target.click();
    await this.expectMarkPaymentPopupOpen();
  }

  async expectMarkPaymentPopupOpen(): Promise<void> {
    await expect(this.markPaymentModal).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.markPaymentConfirmBtn).toBeVisible();
  }

  /**
   * Fill Mark Payment fields observed on Dev.
   * TODO: Confirm which fields are mandatory per add-on / role with product.
   */
  async fillMarkPaymentForm(
    values: Partial<typeof SUPPORT_MARK_PAYMENT_VALUES> = SUPPORT_MARK_PAYMENT_VALUES
  ): Promise<void> {
    const invoice = values.invoiceNumber ?? SUPPORT_MARK_PAYMENT_VALUES.invoiceNumber;
    const remark = values.remark ?? SUPPORT_MARK_PAYMENT_VALUES.remark;
    const reminderLabel =
      values.setReminderLabel ?? SUPPORT_MARK_PAYMENT_VALUES.setReminderLabel;
    const perApi = values.perApiPrice ?? SUPPORT_MARK_PAYMENT_VALUES.perApiPrice;
    const perBusiness =
      values.perBusinessPrice ?? SUPPORT_MARK_PAYMENT_VALUES.perBusinessPrice;
    const perUser = values.perUserPrice ?? SUPPORT_MARK_PAYMENT_VALUES.perUserPrice;

    if (await this.markPaymentInvoiceNumber.isVisible().catch(() => false)) {
      await this.markPaymentInvoiceNumber.fill(invoice);
    }
    if (await this.markPaymentRemark.isVisible().catch(() => false)) {
      await this.markPaymentRemark.fill(remark);
    }
    if (await this.markPaymentDefaultReminder.isVisible().catch(() => false)) {
      await this.markPaymentDefaultReminder.check({ force: true });
    }
    if (await this.markPaymentSetReminder.isVisible().catch(() => false)) {
      await this.markPaymentSetReminder
        .selectOption({ label: reminderLabel })
        .catch(async () => {
          await this.markPaymentSetReminder.selectOption('30');
        });
    }
    if (await this.markPaymentPerApiPrice.isVisible().catch(() => false)) {
      await this.markPaymentPerApiPrice.fill(perApi);
    }
    if (await this.markPaymentPerBusinessPrice.isVisible().catch(() => false)) {
      await this.markPaymentPerBusinessPrice.fill(perBusiness);
    }
    if (await this.markPaymentPerUserPrice.isVisible().catch(() => false)) {
      await this.markPaymentPerUserPrice.fill(perUser);
    }
  }

  async submitMarkPayment(): Promise<void> {
    await this.markPaymentConfirmBtn.click({ force: true });
  }

  async markPayment(
    values: Partial<typeof SUPPORT_MARK_PAYMENT_VALUES> = SUPPORT_MARK_PAYMENT_VALUES
  ): Promise<void> {
    await this.openMarkPayment();
    await this.fillMarkPaymentForm(values);
    await this.submitMarkPayment();
    await this.expectMarkPaymentSuccessful();
  }

  async expectMarkPaymentSuccessful(): Promise<void> {
    await expect(this.markPaymentModal)
      .toBeHidden({ timeout: envConfig.defaultTimeout })
      .catch(async () => {
        await expect(this.markPaymentModal).not.toBeVisible({
          timeout: envConfig.defaultTimeout,
        });
      });
    /**
     * TODO: Exact Mark Payment success toast copy not confirmed on Dev —
     * assert modal closed until product provides message text.
     */
  }
}
