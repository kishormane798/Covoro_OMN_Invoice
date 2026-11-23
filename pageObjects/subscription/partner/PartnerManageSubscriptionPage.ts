/**
 * PartnerManageSubscriptionPage — Oman Partner Manage Subscriptions:
 * Pending Subscription → search TIN → Create Subscription → Activate.
 * Used by Bulk Deal Lead automation only. Does not change existing Partner pages.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import { PartnerAddLeadPage } from './PartnerAddLeadPage';
import { envConfig } from '../../../utils/subscription/env';
import {
  OMAN_BULK_DEAL_SUBSCRIPTION_DEFAULTS,
  OMAN_BULK_DEAL_SUBSCRIPTION_UPDATES,
  OMAN_LEAD_ROUTES,
  OMAN_LEAD_UI,
} from '../../../testData/subscription/partner/omanBulkDealLeadTestData';

export class PartnerManageSubscriptionPage extends BasePage {
  readonly manageSubscriptionsNav: Locator;
  readonly pendingTab: Locator;
  readonly searchInput: Locator;
  readonly createSubscriptionAction: Locator;
  readonly productSummaryTable: Locator;
  readonly planField: Locator;
  readonly businessField: Locator;
  readonly userField: Locator;
  readonly apiField: Locator;
  readonly activateButton: Locator;

  constructor(page: Page) {
    super(page);
    this.manageSubscriptionsNav = page.getByRole('link', {
      name: OMAN_LEAD_UI.manageSubscriptions,
    });
    this.pendingTab = page
      .getByRole('tab', { name: OMAN_LEAD_UI.pendingSubscription })
      .or(page.getByRole('button', { name: OMAN_LEAD_UI.pendingSubscription }))
      .or(page.getByText(OMAN_LEAD_UI.pendingSubscription).first());
    this.searchInput = page
      .getByPlaceholder(/search/i)
      .or(page.getByRole('searchbox', { name: /search/i }))
      .or(page.locator('input[type="search"]'))
      .first();
    this.createSubscriptionAction = page
      .getByRole('link', { name: OMAN_LEAD_UI.createSubscription })
      .or(page.getByRole('button', { name: OMAN_LEAD_UI.createSubscription }))
      .or(page.getByText(OMAN_LEAD_UI.createSubscription));
    this.productSummaryTable = page
      .locator('table')
      .filter({ has: page.getByRole('columnheader', { name: /^Business Unit$/i }) })
      .first();
    this.planField = this.productSummaryTable.getByRole('combobox', { name: /plan/i });
    this.businessField = this.productSummaryTable.getByRole('textbox', {
      name: /business unit/i,
    });
    this.userField = this.productSummaryTable.getByRole('textbox', {
      name: /user counts?/i,
    });
    this.apiField = this.productSummaryTable.getByRole('textbox', {
      name: /api count/i,
    });
    this.activateButton = page.getByRole('button', {
      name: /^Activate Subscription$/i,
    });
  }

  async openManageSubscriptions(): Promise<void> {
    const addLeadPage = new PartnerAddLeadPage(this.page);
    await addLeadPage.selectEnglishLanguage();
    await addLeadPage.openSettingsMenu();
    await expect(this.manageSubscriptionsNav.first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
    await this.manageSubscriptionsNav.first().click();
    await this.page.waitForURL(OMAN_LEAD_ROUTES.manageSubscriptions, {
      timeout: envConfig.navigationTimeout,
    });
    await this.waitForAppLoaderToClear();
    await expect(
      this.page.getByRole('heading', { name: /manage subscription/i }).first()
    ).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async expectPendingSubscriptionTabActive(): Promise<void> {
    const tab = this.pendingTab.first();
    await expect(tab).toBeVisible({ timeout: envConfig.defaultTimeout });
    const selected =
      (await tab.getAttribute('aria-selected').catch(() => null)) === 'true' ||
      (await tab.getAttribute('aria-current').catch(() => null)) === 'page' ||
      /active|selected/i.test((await tab.getAttribute('class').catch(() => '')) ?? '');
    if (!selected) {
      await tab.click();
      await this.waitForAppLoaderToClear();
    }
    await expect(tab).toBeVisible();
  }

  private tinRow(tin: string): Locator {
    return this.page.locator('tr, [role="row"]').filter({ hasText: tin }).first();
  }

  async searchPendingByTin(tin: string): Promise<void> {
    await this.expectPendingSubscriptionTabActive();
    await expect(this.searchInput).toBeVisible({ timeout: envConfig.defaultTimeout });

    await expect
      .poll(
        async () => {
          await this.searchInput.fill('');
          await this.searchInput.fill(tin);
          return this.tinRow(tin).isVisible().catch(() => false);
        },
        { timeout: 90_000 }
      )
      .toBeTruthy();

    await expect(this.tinRow(tin)).toContainText(tin);
  }

  async openCreateSubscriptionForTin(tin: string): Promise<void> {
    const row = this.tinRow(tin);
    await expect(row).toBeVisible({ timeout: envConfig.defaultTimeout });

    const inRow = row
      .getByRole('link', { name: OMAN_LEAD_UI.createSubscription })
      .or(row.getByRole('button', { name: OMAN_LEAD_UI.createSubscription }))
      .or(row.getByText(OMAN_LEAD_UI.createSubscription));

    if (await inRow.first().isVisible().catch(() => false)) {
      await inRow.first().click();
    } else {
      const options = row.getByRole('button', { name: /options/i });
      if (await options.isVisible().catch(() => false)) {
        await options.click();
      }
      await this.createSubscriptionAction.first().click();
    }

    await this.waitForAppLoaderToClear();
    await this.page
      .waitForURL(OMAN_LEAD_ROUTES.subscriptionSummary, {
        timeout: envConfig.navigationTimeout,
      })
      .catch(() => undefined);
    await expect(
      this.page.getByRole('heading', { name: /subscription summary|product summary/i }).first()
    ).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.productSummaryTable).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.planField).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.activateButton).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.page.getByText(tin, { exact: true }).first()).toBeVisible();
  }

  private async planDisplayValue(): Promise<string> {
    const text = ((await this.planField.textContent()) ?? '').trim();
    const value = (await this.planField.inputValue().catch(() => '')).trim();
    return `${text} ${value}`.trim();
  }

  async expectDefaultSubscriptionValues(): Promise<void> {
    expect(await this.planDisplayValue(), 'Plan should default to Essential').toMatch(
      OMAN_BULK_DEAL_SUBSCRIPTION_DEFAULTS.plan
    );
    await expect(this.businessField, 'Default Business count should be 1').toHaveValue(
      OMAN_BULK_DEAL_SUBSCRIPTION_DEFAULTS.business
    );
    await expect(this.userField, 'Default User count should be 1').toHaveValue(
      OMAN_BULK_DEAL_SUBSCRIPTION_DEFAULTS.user
    );
    await expect(this.apiField, 'Default API count should be 1000').toHaveValue(
      OMAN_BULK_DEAL_SUBSCRIPTION_DEFAULTS.api
    );
  }

  async updateBusinessAndUserCounts(): Promise<void> {
    await expect(this.businessField).toBeEditable();
    await this.businessField.fill('');
    await this.businessField.fill(OMAN_BULK_DEAL_SUBSCRIPTION_UPDATES.business);
    await expect(this.userField).toBeEditable();
    await this.userField.fill('');
    await this.userField.fill(OMAN_BULK_DEAL_SUBSCRIPTION_UPDATES.user);
  }

  async expectUpdatedSubscriptionValues(): Promise<void> {
    expect(await this.planDisplayValue()).toMatch(OMAN_BULK_DEAL_SUBSCRIPTION_DEFAULTS.plan);
    await expect(this.businessField).toHaveValue(OMAN_BULK_DEAL_SUBSCRIPTION_UPDATES.business);
    await expect(this.userField).toHaveValue(OMAN_BULK_DEAL_SUBSCRIPTION_UPDATES.user);
    await expect(this.apiField).toHaveValue(OMAN_BULK_DEAL_SUBSCRIPTION_UPDATES.api);
  }

  async activateSubscription(): Promise<void> {
    await expect(this.activateButton).toBeVisible({ timeout: envConfig.defaultTimeout });
    await this.activateButton.click();
    await this.waitForAppLoaderToClear();

    const confirm = this.page.getByRole('button', { name: /^(yes|confirm|ok|activate)$/i });
    if (await confirm.first().isVisible().catch(() => false)) {
      await confirm.first().click();
      await this.waitForAppLoaderToClear();
    }

    const success = this.page.getByText(
      /subscription (activated|active)|activated successfully|successfully activated/i
    );

    await expect
      .poll(
        async () => {
          const toast = await success.first().isVisible().catch(() => false);
          const leftSummary = !OMAN_LEAD_ROUTES.subscriptionSummary.test(this.page.url());
          const activateGone = await this.activateButton.isHidden().catch(() => false);
          const onManage = OMAN_LEAD_ROUTES.manageSubscriptions.test(this.page.url());
          return toast || leftSummary || activateGone || onManage;
        },
        { timeout: envConfig.navigationTimeout }
      )
      .toBeTruthy();
  }
}
