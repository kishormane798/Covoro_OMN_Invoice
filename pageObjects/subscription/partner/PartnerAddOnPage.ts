/**
 * PartnerAddOnPage — Buy Now / Buy More add-on flows on Partner Dashboard.
 * Reuses PartnerSignInPage for authentication.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import { PartnerSignInPage } from './PartnerSignInPage';
import {
  ADDON_BUTTONS,
  ADDON_FIELDS,
  ADDON_MESSAGES,
  ADDON_SECTIONS,
  ADDON_TITLES,
  PARTNER_DASHBOARD,
  PARTNER_ROUTES,
} from '../../../testData/subscription/partner/partnerAddOnTestData';
import { validPartnerCredentials } from '../../../testData/subscription/partner/partnerSigninTestData';
import { envConfig } from '../../../utils/subscription/env';
import { PARTNER_AUTH_FILE, writePartnerSessionStorage } from '../../../utils/subscription/partnerAuth';

export type SubscriptionCounts = {
  essentialPlan?: string;
  apiPlan?: string;
  enterprisePlan?: string;
};

export class PartnerAddOnPage extends BasePage {
  readonly partnerSignIn: PartnerSignInPage;

  readonly dashboardHeading: Locator;
  readonly subscriptionSection: Locator;
  readonly apiCountSection: Locator;
  readonly userCountSection: Locator;
  readonly modal: Locator;
  readonly modalTitle: Locator;
  readonly submitButton: Locator;
  readonly cancelButton: Locator;
  readonly closeButton: Locator;
  readonly fieldHelpers: Locator;
  readonly pendingBanner: Locator;

  readonly essentialPlanInput: Locator;
  readonly apiPlanInput: Locator;
  readonly enterprisePlanInput: Locator;
  readonly countInput: Locator;

  constructor(page: Page) {
    super(page);
    this.partnerSignIn = new PartnerSignInPage(page);

    this.dashboardHeading = page.getByRole('heading', { name: PARTNER_DASHBOARD.heading });
    this.subscriptionSection = page.locator('.plan-section').filter({
      hasText: ADDON_SECTIONS.subscriptionPlans,
    });
    this.apiCountSection = page.locator('.plan-section').filter({
      hasText: ADDON_SECTIONS.totalApiCount,
    });
    this.userCountSection = page.locator('.plan-section').filter({
      hasText: ADDON_SECTIONS.totalUserCount,
    });

    this.modal = page.locator('.modal-body').first();
    this.modalTitle = this.modal.locator('h4.modal-title, h4').first();
    this.submitButton = this.modal.getByRole('button', { name: ADDON_BUTTONS.submit, exact: true });
    this.cancelButton = this.modal.getByRole('button', { name: ADDON_BUTTONS.cancel, exact: true });
    this.closeButton = this.modal.locator('[data-testid="modalCloseButton"], button.close-button').first();
    this.fieldHelpers = this.modal.locator('.MuiFormHelperText-root');
    this.pendingBanner = this.modal.getByText(ADDON_MESSAGES.pendingRequest, { exact: false });

    this.essentialPlanInput = this.modal.locator(`#${ADDON_FIELDS.essentialPlan}`);
    this.apiPlanInput = this.modal.locator(`#${ADDON_FIELDS.apiPlan}`);
    this.enterprisePlanInput = this.modal.locator(`#${ADDON_FIELDS.enterprisePlan}`);
    this.countInput = this.modal.locator(`#${ADDON_FIELDS.countInput}`);
  }

  // ---------------------------------------------------------------------------
  // Login / dashboard
  // ---------------------------------------------------------------------------

  /**
   * Full UI login (used by auth setup / recovery when storageState expired).
   * Prefer openDashboard() in authenticated Partner suites that load storageState.
   */
  async login(): Promise<void> {
    await this.partnerSignIn.gotoLogin();
    await this.partnerSignIn.login(validPartnerCredentials());
    await this.partnerSignIn.expectPartnerDashboard();
    await this.waitForAppLoaderToClear();
  }

  /**
   * Open Partner Dashboard using the persisted Partner session.
   * If redirected to login (expired session), re-authenticate once and refresh auth files.
   */
  async openDashboard(): Promise<void> {
    await this.gotoWithRetry(PARTNER_DASHBOARD.url);
    await this.dismissLanguageModalIfPresent();
    await this.waitForAppLoaderToClear();

    if (/\/partner\/(?:uae\/)?login/i.test(this.page.url())) {
      await this.login();
      const sessionStorageData = await this.page.evaluate(() => {
        const out: Record<string, string> = {};
        for (let i = 0; i < sessionStorage.length; i++) {
          const key = sessionStorage.key(i);
          if (!key) continue;
          out[key] = sessionStorage.getItem(key) ?? '';
        }
        return out;
      });
      writePartnerSessionStorage(sessionStorageData);
      await this.page.context().storageState({ path: PARTNER_AUTH_FILE });
      return;
    }

    await this.expectDashboardLoaded();
    await this.waitForAppLoaderToClear();
  }

  async expectDashboardLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(PARTNER_ROUTES.dashboard), {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.dashboardHeading.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async expectSubscriptionSectionVisible(): Promise<void> {
    await expect(this.subscriptionSection).toBeVisible();
    await expect(
      this.subscriptionSection.getByRole('button', { name: ADDON_BUTTONS.buyNow, exact: true })
    ).toBeVisible();
  }

  async expectApiCountSectionVisible(): Promise<void> {
    await expect(this.apiCountSection).toBeVisible();
    await expect(this.apiCountSection.getByText(/Total API Count/i)).toBeVisible();
    await expect(
      this.apiCountSection.getByRole('button', { name: ADDON_BUTTONS.buyMore, exact: true })
    ).toBeVisible();
  }

  async expectUserCountSectionVisible(): Promise<void> {
    await expect(this.userCountSection).toBeVisible();
    await expect(this.userCountSection.getByText(/Total User Count/i)).toBeVisible();
    await expect(
      this.userCountSection.getByRole('button', { name: ADDON_BUTTONS.buyMore, exact: true })
    ).toBeVisible();
  }

  // ---------------------------------------------------------------------------
  // Open flows
  // ---------------------------------------------------------------------------

  async clickSubscriptionBuyNow(): Promise<void> {
    await this.subscriptionSection.getByRole('button', { name: ADDON_BUTTONS.buyNow, exact: true }).click();
    await this.expectPopupOpen(ADDON_TITLES.subscription);
  }

  async clickApiBuyMore(): Promise<void> {
    await this.apiCountSection.getByRole('button', { name: ADDON_BUTTONS.buyMore, exact: true }).click();
    await this.expectPopupOpen(ADDON_TITLES.apiCount);
  }

  async clickUserBuyMore(): Promise<void> {
    await this.userCountSection.getByRole('button', { name: ADDON_BUTTONS.buyMore, exact: true }).click();
    await this.expectPopupOpen(ADDON_TITLES.userCount);
  }

  // ---------------------------------------------------------------------------
  // Popup chrome
  // ---------------------------------------------------------------------------

  async expectPopupOpen(title: string): Promise<void> {
    await expect(this.modal).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.modalTitle).toHaveText(title);
    await expect(this.submitButton).toBeVisible();
    await expect(this.cancelButton).toBeVisible();
    await expect(this.closeButton).toBeVisible();
  }

  /**
   * Submit Button Visibility — assert only (no click).
   * Call after the Buy More / Buy Now popup is open.
   */
  async expectSubmitButtonVisibleAndEnabled(): Promise<void> {
    await expect(this.submitButton).toBeVisible();
    await expect(this.submitButton).toBeEnabled();
  }

  async verifyPopup(title: string): Promise<void> {
    await this.expectPopupOpen(title);
  }

  async isPurchasePending(): Promise<boolean> {
    return this.pendingBanner.isVisible().catch(() => false);
  }

  async expectPendingRequestBanner(): Promise<void> {
    await expect(this.pendingBanner).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  /** True when count/plan inputs are editable (no blocking pending request). */
  async isFormEditable(): Promise<boolean> {
    if (await this.isPurchasePending()) return false;
    const countVisible = await this.countInput.isVisible().catch(() => false);
    if (countVisible) {
      return !(await this.countInput.isDisabled().catch(() => true));
    }
    const essentialVisible = await this.essentialPlanInput.isVisible().catch(() => false);
    if (essentialVisible) {
      return !(await this.essentialPlanInput.isDisabled().catch(() => true));
    }
    return false;
  }

  async expectSubscriptionFieldsVisible(): Promise<void> {
    await expect(this.essentialPlanInput).toBeVisible();
    await expect(this.apiPlanInput).toBeVisible();
    await expect(this.enterprisePlanInput).toBeVisible();
    await expect(this.modal.getByText('Essential Plan', { exact: true }).first()).toBeVisible();
    await expect(this.modal.getByText('Only API Plan', { exact: true }).first()).toBeVisible();
    await expect(this.modal.getByText('Enterprise Plan', { exact: true }).first()).toBeVisible();
    // TODO: No dropdowns were present on the live Request Subscription modal during probe.
  }

  async expectCountFieldVisible(): Promise<void> {
    await expect(this.countInput).toBeVisible();
    // TODO: No dropdowns were present on the live API Count / User Counts modals during probe.
  }

  // ---------------------------------------------------------------------------
  // Fill / submit
  // ---------------------------------------------------------------------------

  async fillSubscriptionForm(counts: SubscriptionCounts): Promise<void> {
    await expect(this.essentialPlanInput).toBeEnabled({ timeout: envConfig.defaultTimeout });
    if (counts.essentialPlan !== undefined) {
      await this.essentialPlanInput.fill(counts.essentialPlan);
    }
    if (counts.apiPlan !== undefined) {
      await this.apiPlanInput.fill(counts.apiPlan);
    }
    if (counts.enterprisePlan !== undefined) {
      await this.enterprisePlanInput.fill(counts.enterprisePlan);
    }
  }

  async fillApiForm(apiCount: string): Promise<void> {
    await expect(this.countInput).toBeEnabled({ timeout: envConfig.defaultTimeout });
    await this.countInput.fill('');
    await this.countInput.fill(apiCount);
  }

  async fillUserForm(userCount: string): Promise<void> {
    await expect(this.countInput).toBeEnabled({ timeout: envConfig.defaultTimeout });
    await this.countInput.fill('');
    await this.countInput.fill(userCount);
  }

  async submit(): Promise<void> {
    // Overlay (.modal[role=button]) can intercept normal clicks — DOM click is reliable.
    await this.submitButton.evaluate((el: HTMLElement) => el.click());
  }

  async cancel(): Promise<void> {
    await this.cancelButton.evaluate((el: HTMLElement) => el.click());
    await expect(this.modal).toBeHidden({ timeout: envConfig.defaultTimeout });
  }

  async closePopup(): Promise<void> {
    await this.closeButton.evaluate((el: HTMLElement) => el.click());
    await expect(this.modal).toBeHidden({ timeout: envConfig.defaultTimeout });
  }

  // ---------------------------------------------------------------------------
  // Assertions — validation / success
  // ---------------------------------------------------------------------------

  async verifyValidation(message: string | RegExp): Promise<void> {
    await expect(this.fieldHelpers.filter({ hasText: message }).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  async expectSubscriptionEmptyValidations(): Promise<void> {
    await this.verifyValidation(ADDON_MESSAGES.essentialPlanRequired);
    await this.verifyValidation(ADDON_MESSAGES.onlyApiPlanRequired);
    await this.verifyValidation(ADDON_MESSAGES.enterprisePlanRequired);
  }

  async expectSuccess(): Promise<void> {
    const toast = this.page.getByText(ADDON_MESSAGES.successToast, { exact: false }).or(
      this.page.getByText(ADDON_MESSAGES.successBody, { exact: false })
    );
    await expect(toast.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async expectPopupClosed(): Promise<void> {
    await expect(this.modal).toBeHidden({ timeout: envConfig.defaultTimeout });
  }

  async expectStillOnDashboard(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(PARTNER_ROUTES.dashboard));
    await expect(this.dashboardHeading.first()).toBeVisible();
  }

  /**
   * Submit a purchase when the form is editable; otherwise assert pending state.
   * Returns whether a new request was submitted.
   */
  async submitPurchaseOrAssertPending(fill: () => Promise<void>): Promise<'submitted' | 'pending'> {
    if (!(await this.isFormEditable())) {
      await this.expectPendingRequestBanner();
      return 'pending';
    }
    await fill();
    await this.submit();

    const successToast = this.page
      .getByText(ADDON_MESSAGES.successToast, { exact: false })
      .or(this.page.getByText(ADDON_MESSAGES.successBody, { exact: false }));

    const outcome = await Promise.race([
      successToast
        .first()
        .waitFor({ state: 'visible', timeout: envConfig.defaultTimeout })
        .then(() => 'submitted' as const),
      this.pendingBanner
        .waitFor({ state: 'visible', timeout: envConfig.defaultTimeout })
        .then(() => 'pending' as const),
      this.modal
        .waitFor({ state: 'hidden', timeout: envConfig.defaultTimeout })
        .then(() => 'submitted' as const),
    ]).catch(() => null);

    if (outcome === 'pending') {
      return 'pending';
    }
    if (outcome === 'submitted') {
      await this.expectPopupClosed().catch(() => undefined);
      return 'submitted';
    }

    await this.expectStillOnDashboard();
    if (await this.isPurchasePending()) {
      return 'pending';
    }
    throw new Error(
      'Add-On submit did not show success toast, pending banner, or close the popup'
    );
  }
}
