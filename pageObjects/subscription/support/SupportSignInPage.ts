/**
 * SupportSignInPage — GSTHero Support Portal login / logout / dashboard.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import {
  SUPPORT_ROUTES,
  SUPPORT_SELECTORS,
  SUPPORT_UI,
  SUPPORT_URLS,
  supportEnv,
} from '../../../testData/subscription/support/supportTestData';
import { envConfig } from '../../../utils/subscription/env';

export type SupportCredentials = { email: string; password: string };

export class SupportSignInPage extends BasePage {
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly loginSubmit: Locator;
  readonly signOutControl: Locator;
  readonly manageSubscriptionsNav: Locator;

  constructor(page: Page) {
    super(page);
    this.emailInput = page.locator(SUPPORT_SELECTORS.email);
    this.passwordInput = page.locator(SUPPORT_SELECTORS.password);
    this.loginSubmit = page.locator(SUPPORT_SELECTORS.loginSubmit);
    this.signOutControl = page.locator(SUPPORT_SELECTORS.signOut);
    this.manageSubscriptionsNav = page.getByText(SUPPORT_UI.manageSubscriptions, { exact: true });
  }

  async gotoLogin(): Promise<void> {
    await this.gotoWithRetry(SUPPORT_URLS.login);
    await expect(this.emailInput).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.page).toHaveURL(SUPPORT_ROUTES.login);
  }

  async dismissCarouselIfPresent(): Promise<void> {
    await this.page
      .locator(SUPPORT_SELECTORS.carouselSkip)
      .click({ timeout: 3_000 })
      .catch(() => undefined);
  }

  async login(credentials: SupportCredentials): Promise<void> {
    await this.gotoLogin();
    await this.emailInput.fill(credentials.email);
    await this.passwordInput.fill(credentials.password);

    const invalidCred = this.page.getByText(/Invalid Email Address or password/i);
    const nav = Promise.race([
      this.page
        .waitForURL(SUPPORT_ROUTES.dashboard, {
          timeout: envConfig.navigationTimeout,
          waitUntil: 'domcontentloaded',
        })
        .then(() => 'ok' as const),
      invalidCred
        .waitFor({ state: 'visible', timeout: envConfig.navigationTimeout })
        .then(() => 'invalid' as const),
    ]);

    await this.loginSubmit.click();
    const landed = await nav.catch(() => 'timeout' as const);

    if (landed === 'invalid') {
      throw new Error(
        `Support login failed for ${credentials.email}: Invalid Email Address or password`
      );
    }
    if (landed === 'timeout' && !SUPPORT_ROUTES.dashboard.test(this.page.url())) {
      // Retry once — GSTHero sometimes stays on login after first Continue.
      await this.loginSubmit.click().catch(() => undefined);
      await this.page
        .waitForURL(SUPPORT_ROUTES.dashboard, {
          timeout: envConfig.navigationTimeout,
          waitUntil: 'domcontentloaded',
        })
        .catch(() => undefined);
      if (!SUPPORT_ROUTES.dashboard.test(this.page.url())) {
        throw new Error(
          `Support login did not reach dashboard for ${credentials.email}. URL=${this.page.url()}`
        );
      }
    }

    await this.dismissCarouselIfPresent();
    await this.expectDashboardLoaded();
  }

  async expectDashboardLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(SUPPORT_ROUTES.dashboard, {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.manageSubscriptionsNav.first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
    // #signOut lives inside a collapsed user dropdown — assert attached, not visible.
    await expect(this.signOutControl).toBeAttached();
  }

  async expectLoginSuccessful(): Promise<void> {
    await this.expectDashboardLoaded();
  }

  /** Open the header user menu so Sign out becomes visible. */
  async openUserMenu(): Promise<void> {
    const userMenuToggle = this.page.locator(
      'li.NavigationItem.dropdown.user.user-menu > a.dropdown-toggle'
    );
    await userMenuToggle.click();
    await expect(this.signOutControl).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  /**
   * Logout Support user and land on login.
   * Prefer fresh browser context between Support users when possible.
   */
  async logout(): Promise<void> {
    await this.openUserMenu();
    await this.signOutControl.evaluate((el: HTMLElement) => el.click());
    await this.page
      .waitForURL(SUPPORT_ROUTES.login, {
        timeout: envConfig.navigationTimeout,
        waitUntil: 'domcontentloaded',
      })
      .catch(async () => {
        await this.gotoLogin();
      });
    await expect(this.emailInput).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async expectLogoutSuccessful(): Promise<void> {
    await expect(this.page).toHaveURL(SUPPORT_ROUTES.login);
    await expect(this.emailInput).toBeVisible();
  }

  /** Convenience: login as Activate Subscription support user. */
  async loginAsActivateUser(): Promise<void> {
    await this.login({
      email: supportEnv.activateEmail,
      password: supportEnv.activatePassword,
    });
  }

  /** Convenience: login as Mark Payment support user. */
  async loginAsMarkPaymentUser(): Promise<void> {
    await this.login({
      email: supportEnv.markPaymentEmail,
      password: supportEnv.markPaymentPassword,
    });
  }
}
