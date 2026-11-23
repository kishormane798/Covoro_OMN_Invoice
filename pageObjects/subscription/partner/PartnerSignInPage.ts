/**
 * PartnerSignInPage — POM for Partner UAE Login + Partner Dashboard.
 * Reuses shared PARTNER_* routes/URLs from partner signup test data.
 */

import { expect, type Locator, type Page, type Response } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import {
  PARTNER_DASHBOARD,
  PARTNER_LOGIN_API,
  PARTNER_ROUTES,
  PARTNER_SIGNIN_MESSAGES,
  PARTNER_UI,
  PARTNER_URLS,
  type PartnerSignInCredentials,
  validPartnerCredentials,
} from '../../../testData/subscription/partner/partnerSigninTestData';
import { envConfig } from '../../../utils/subscription/env';

export class PartnerSignInPage extends BasePage {
  readonly loginHeading: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly signInButton: Locator;
  readonly forgotPasswordButton: Locator;
  readonly signUpNavButton: Locator;
  readonly passwordVisibilityToggle: Locator;
  readonly fieldHelpers: Locator;
  readonly dashboardHeading: Locator;
  readonly signOutControl: Locator;

  constructor(page: Page) {
    super(page);
    this.loginHeading = page.getByRole('heading', { name: PARTNER_UI.loginHeading, level: 4 });
    this.emailInput = page.locator('input[name="email"]');
    this.passwordInput = page.locator('input[name="password"]');
    this.signInButton = page.getByRole('button', { name: 'Sign In', exact: true });
    this.forgotPasswordButton = page
      .locator('#forgot-password')
      .or(page.getByRole('button', { name: /Forgot Password/i }));
    this.signUpNavButton = page.getByRole('button', { name: PARTNER_UI.signUpNavLabel });
    this.passwordVisibilityToggle = page.getByRole('button', {
      name: 'toggle password visibility',
    });
    this.fieldHelpers = page.locator('.MuiFormHelperText-root');
    this.dashboardHeading = page.getByRole('heading', {
      name: PARTNER_DASHBOARD.heading,
    });
    this.signOutControl = page.locator('.sign-out').filter({ hasText: PARTNER_DASHBOARD.signOut });
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  async gotoLogin(): Promise<void> {
    await this.gotoWithRetry(PARTNER_URLS.login);
    await this.dismissLanguageModalIfPresent();
    await expect(this.loginHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.page).toHaveURL(new RegExp(PARTNER_ROUTES.login));
  }

  async expectLoginPageDisplayed(): Promise<void> {
    await expect(this.loginHeading).toBeVisible();
    await expect(this.emailInput).toBeVisible();
    await expect(this.passwordInput).toBeVisible();
    await expect(this.signInButton).toBeVisible();
  }

  async expectLoginUiElements(): Promise<void> {
    await this.expectLoginPageDisplayed();
    await expect(this.forgotPasswordButton).toBeVisible();
    await expect(this.signUpNavButton).toBeVisible();
    await expect(this.passwordVisibilityToggle).toBeVisible();
  }

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  async fillEmail(email: string): Promise<void> {
    await this.emailInput.click();
    await this.emailInput.fill(email);
  }

  async fillPassword(password: string): Promise<void> {
    await this.passwordInput.click();
    await this.passwordInput.fill(password);
  }

  async clearCredentials(): Promise<void> {
    await this.emailInput.fill('');
    await this.passwordInput.fill('');
  }

  async clickSignIn(): Promise<void> {
    await expect(this.signInButton).toBeEnabled();
    await this.signInButton.click();
  }

  async login(
    credentials: PartnerSignInCredentials = validPartnerCredentials()
  ): Promise<Response> {
    await this.fillEmail(credentials.email);
    await this.fillPassword(credentials.password);
    const responsePromise = this.page.waitForResponse(
      (res) => PARTNER_LOGIN_API.pattern.test(res.url()) && res.request().method() === 'POST',
      { timeout: 25_000 }
    );
    await this.clickSignIn();
    return responsePromise;
  }

  async loginExpectingClientValidation(
    credentials: Partial<PartnerSignInCredentials>
  ): Promise<void> {
    await this.clearCredentials();
    if (credentials.email !== undefined) await this.fillEmail(credentials.email);
    if (credentials.password !== undefined) await this.fillPassword(credentials.password);
    await this.clickSignIn();
  }

  async togglePasswordVisibility(): Promise<void> {
    await this.passwordVisibilityToggle.click();
  }

  async openForgotPassword(): Promise<void> {
    await this.forgotPasswordButton.click();
    await expect(this.page.getByRole('heading', { name: /Forgot Password/i })).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  async openSignUp(): Promise<void> {
    await this.signUpNavButton.click();
    await expect(this.page).toHaveURL(new RegExp(PARTNER_ROUTES.signup));
  }

  async logout(): Promise<void> {
    await expect(this.signOutControl.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
    // Native click can be flaky on role=presentation; DOM click is reliable on this control.
    await this.signOutControl.first().evaluate((el: HTMLElement) => el.click());
    await this.page.waitForURL(new RegExp(PARTNER_ROUTES.login), {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.loginHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  // ---------------------------------------------------------------------------
  // Assertions
  // ---------------------------------------------------------------------------

  async expectHelper(message: string | RegExp): Promise<void> {
    await expect(this.fieldHelpers.filter({ hasText: message }).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  async expectEmailRequired(): Promise<void> {
    await this.expectHelper(PARTNER_SIGNIN_MESSAGES.emailRequired);
  }

  async expectPasswordRequired(): Promise<void> {
    await this.expectHelper(PARTNER_SIGNIN_MESSAGES.passwordRequired);
  }

  async expectInvalidEmailFormat(): Promise<void> {
    await this.expectHelper(PARTNER_SIGNIN_MESSAGES.invalidEmail);
  }

  async expectInvalidCredentialsError(): Promise<void> {
    await expect(
      this.page.getByText(PARTNER_SIGNIN_MESSAGES.invalidCredentialsToast, { exact: false }).first()
    ).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.page).toHaveURL(new RegExp(PARTNER_ROUTES.login));
  }

  async expectPasswordMasked(): Promise<void> {
    await expect(this.passwordInput).toHaveAttribute('type', 'password');
  }

  async expectPasswordVisible(): Promise<void> {
    await expect(this.passwordInput).toHaveAttribute('type', 'text');
  }

  async expectPartnerDashboard(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(PARTNER_ROUTES.dashboard), {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.dashboardHeading.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.signOutControl.first()).toBeVisible();
  }

  async expectStillOnLogin(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(PARTNER_ROUTES.login));
    await expect(this.loginHeading).toBeVisible();
  }

  /** After logout, protected dashboard must not remain authenticated. */
  async expectProtectedDashboardRequiresLogin(): Promise<void> {
    await this.gotoWithRetry(PARTNER_DASHBOARD.url);
    // Prefer redirect to login; otherwise assert authenticated chrome is gone.
    await Promise.race([
      this.page.waitForURL(new RegExp(PARTNER_ROUTES.login), { timeout: envConfig.navigationTimeout }),
      this.loginHeading.waitFor({ state: 'visible', timeout: envConfig.navigationTimeout }),
    ]).catch(() => undefined);

    if (/login/i.test(this.page.url())) {
      await expect(this.loginHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
      return;
    }

    const dashVisible = await this.dashboardHeading.first().isVisible().catch(() => false);
    const signOutVisible = await this.signOutControl.first().isVisible().catch(() => false);
    expect(
      !(dashVisible && signOutVisible),
      'Protected dashboard still shows authenticated Partner session after logout'
    ).toBeTruthy();
  }
}
