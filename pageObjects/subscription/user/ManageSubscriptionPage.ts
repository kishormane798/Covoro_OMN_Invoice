/**
 * ManageSubscriptionPage — OMAN User Manage Subscription view.
 * Settings → Manage Subscription → expand product → read Add-On counts.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import { envConfig } from '../../../utils/subscription/env';
import type { ManageSubscriptionAddonValues } from '../../../testData/subscription/types/user/manageSubscription.types';

export type { ManageSubscriptionAddonValues };

export class ManageSubscriptionPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  /** After Account Setup / Mark Payment, user may land on activation pending. */
  async dismissActivationPendingIfPresent(): Promise<void> {
    const continueBtn = this.page.getByRole('button', {
      name: /continue to business dashboard/i,
    });
    if (await continueBtn.isVisible().catch(() => false)) {
      await continueBtn.click();
      await this.page.waitForLoadState('domcontentloaded');
      await this.page
        .locator('.app-loader, [aria-label="Loading"]')
        .first()
        .waitFor({ state: 'hidden', timeout: envConfig.defaultTimeout })
        .catch(() => undefined);
    }
  }

  /** Release Notes may appear after login — wait for it, Cancel if shown; skip if absent. */
  async dismissReleaseNotesIfPresent(releaseNotesWaitMs: number = 15_000): Promise<void> {
    const releaseNotesPopup = this.page
      .locator('[role="dialog"], .modal, .modal-dialog, [class*="modal"]')
      .filter({ hasText: /release notes?/i })
      .first();

    const popupVisible = await releaseNotesPopup
      .waitFor({ state: 'visible', timeout: releaseNotesWaitMs })
      .then(() => true)
      .catch(() => false);

    if (!popupVisible) {
      return;
    }

    const cancelBtn = releaseNotesPopup.getByRole('button', { name: /^Cancel$/i });
    await cancelBtn.click({ timeout: 5_000 }).catch(() => undefined);
    await releaseNotesPopup.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => undefined);
  }

  /** Subscription card in main content — avoid matching sidebar "E-Invoice". */
  private activeSubscriptionCard(): Locator {
    return this.page
      .getByText(/Status:\s*Active(?:\s+Subscription)?/i)
      .or(this.page.getByText(/Active\s+Subscription/i))
      .first();
  }

  private manageSubscriptionHeading(): Locator {
    return this.page
      .getByRole('heading', { name: /manage subscription/i })
      .or(this.page.locator('h4, h3, h2').filter({ hasText: /manage subscription/i }))
      .first();
  }

  /** Step 2: Settings → Manage Subscription (sidebar link under General Settings). */
  async openViaSettings(): Promise<void> {
    await this.dismissActivationPendingIfPresent();

    if (/manage-subscription/i.test(this.page.url())) {
      await this.expectManageSubscriptionPageLoaded();
      return;
    }

    const manageLink = this.page.getByRole('link', { name: /^Manage Subscription$/i }).first();
    const href =
      (await manageLink.getAttribute('href').catch(() => null)) ??
      '/profile/manage-subscriptions';
    const targetUrl = href.startsWith('http') ? href : `${envConfig.baseURL}${href}`;
    await this.gotoWithRetry(targetUrl);

    await this.waitForLoader();
    await this.expectManageSubscriptionPageLoaded();
  }

  /** Backward-compatible alias — uses Settings navigation when possible. */
  async open(): Promise<void> {
    await this.openViaSettings();

    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (await this.activeSubscriptionCard().isVisible().catch(() => false)) {
        return;
      }
      await this.page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
      await this.page.waitForTimeout(5_000);
    }
    await expect(this.activeSubscriptionCard()).toBeVisible({ timeout: 5_000 });
  }

  async expectManageSubscriptionPageLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(/manage-subscription/i, {
      timeout: envConfig.navigationTimeout,
    });
    await expect(
      this.page
        .getByText(/^Subscriptions$/i)
        .or(this.manageSubscriptionHeading())
        .or(this.page.locator('.subscription-data').first())
        .first()
    ).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async expectStatusActive(): Promise<void> {
    await expect(this.activeSubscriptionCard()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  /**
   * Step 3: Expand product row (arrow / card click) and return displayed product name.
   */
  async expandProductDetails(productName: string = 'E-INVOICE'): Promise<string> {
    const productPattern = new RegExp(productName.replace(/[-\s]/g, '[-\\s]?'), 'i');
    const row = this.page.locator('.subscription-data').filter({ hasText: productPattern }).first();

    if (!(await row.isVisible().catch(() => false))) {
      const fallback = this.page
        .locator('a, button, [role="button"], [class*="card"], li, div')
        .filter({ hasText: productPattern })
        .first();
      await expect(fallback).toBeVisible({ timeout: envConfig.defaultTimeout });
      await fallback.click();
    } else {
      const nameEl = row.getByText(productPattern).first();
      const displayedName = ((await nameEl.innerText().catch(() => productName)) || productName).trim();
      const arrow = row.locator('svg, .nav-arrow, [class*="arrow"], button, [role="button"]').last();
      if (await arrow.isVisible().catch(() => false)) {
        await arrow.click();
      } else {
        await row.click();
      }
      await this.waitForLoader();
      await expect(
        this.page.getByText(/Subscription Details|Add-ons|Total API Count/i).first()
      ).toBeVisible({ timeout: envConfig.defaultTimeout });
      return displayedName;
    }

    await this.waitForLoader();
    await expect(
      this.page.getByText(/Subscription Details|Add-ons|Total API Count/i).first()
    ).toBeVisible({ timeout: envConfig.defaultTimeout });
    return productName;
  }

  /** @deprecated Use expandProductDetails — kept for existing callers. */
  async openSubscriptionDetail(): Promise<void> {
    await this.expandProductDetails('E-INVOICE');
  }

  private async waitForLoader(): Promise<void> {
    await this.page
      .locator('.app-loader, [aria-label="Loading"]')
      .first()
      .waitFor({ state: 'hidden', timeout: envConfig.defaultTimeout })
      .catch(() => undefined);
    await this.page.waitForLoadState('domcontentloaded');
  }

  private readTotalCount(body: string, label: string): string | null {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = body.match(new RegExp(`${escaped}[\\s\\S]{0,40}?(\\d[\\d,]*)`, 'i'));
    return match?.[1]?.replace(/,/g, '') ?? null;
  }

  /** Step 4: Read API / User / Business totals from expanded Manage Subscription view. */
  async getDisplayedAddonValues(): Promise<ManageSubscriptionAddonValues> {
    const body = await this.page.locator('body').innerText();

    // Use Total* labels only — avoid Consumed* / generic API Count (caused 1100 vs 100 mis-read).
    const apiCount = this.readTotalCount(body, 'Total API Count');
    const userCount = this.readTotalCount(body, 'Total Users');
    const businessUnit = this.readTotalCount(body, 'Total Business Units');

    expect(
      apiCount,
      'Could not locate API Count on Manage Subscription (field: apiCount)'
    ).toBeTruthy();
    expect(
      userCount,
      'Could not locate User Count on Manage Subscription (field: userCount)'
    ).toBeTruthy();
    expect(
      businessUnit,
      'Could not locate Business Count on Manage Subscription (field: businessUnit)'
    ).toBeTruthy();

    return { apiCount: apiCount!, userCount: userCount!, businessUnit: businessUnit! };
  }

  /**
   * Compare Create Subscription captured values with Manage Subscription displayed values.
   */
  async expectAddonValuesMatch(
    expected: ManageSubscriptionAddonValues
  ): Promise<ManageSubscriptionAddonValues> {
    const displayed = await this.getDisplayedAddonValues();

    const fields: Array<{ key: keyof ManageSubscriptionAddonValues; label: string }> = [
      { key: 'apiCount', label: 'API Count' },
      { key: 'userCount', label: 'User Count' },
      { key: 'businessUnit', label: 'Business Count' },
    ];

    for (const { key, label } of fields) {
      expect(
        displayed[key],
        `${label} mismatch — Create Subscription: ${expected[key]}, Manage Subscription: ${displayed[key]}`
      ).toBe(expected[key]);
    }

    return displayed;
  }

  /** Reads API count only — expands product first. */
  async getAddonOrApiCount(): Promise<string> {
    await this.expandProductDetails('E-INVOICE');
    return (await this.getDisplayedAddonValues()).apiCount;
  }
}
