/**
 * SignInPage — Page Object for Covoro login (two-step: Email → Next → Password → Sign In).
 * Locators prefer getByRole / getByLabel / name / id (avoid XPath).
 */

import { expect, type Locator, type Page, type Response } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import {
  APP,
  DASHBOARD,
  ROUTES,
  SELECTORS,
  SIGNIN_API,
  SIGNIN_MESSAGES,
} from '../../../utils/subscription/constants';
import { envConfig, loginUrl } from '../../../utils/subscription/env';
import type { SignInAuthErrorKind, SignInCredentials } from '../../../testData/subscription/types/user/signin.types';

export class SignInPage extends BasePage {
  readonly heading: Locator;
  readonly logo: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly primaryButton: Locator;
  readonly forgotPasswordButton: Locator;
  readonly signUpNavButton: Locator;
  readonly rememberMeCheckbox: Locator;
  readonly passwordVisibilityToggle: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: APP.headingSignIn, level: 4 });
    this.logo = page.locator(SELECTORS.logo);
    this.emailInput = page.locator('input[name="email"]');
    this.passwordInput = page.locator('input[name="password"]');
    /** Same DOM node: label "Next" on step 1, "Sign In" on step 2. */
    this.primaryButton = page.locator('#sign-in');
    this.forgotPasswordButton = page.getByRole('button', { name: 'Forgot Password?' });
    this.signUpNavButton = page.locator('button.signin-btn').filter({ hasText: 'Sign Up' });
    this.rememberMeCheckbox = page
      .getByRole('checkbox', { name: /Remember My User ID|Remember Me/i })
      .or(page.getByLabel(/Remember My User ID|Remember Me/i))
      .or(page.locator('label').filter({ hasText: /Remember My User ID|Remember Me/i }));
    this.passwordVisibilityToggle = page.getByRole('button', {
      name: 'toggle password visibility',
    });
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  async goto(): Promise<void> {
    await this.gotoWithRetry(loginUrl());
    // English is default — only Continue on language modal (do not re-select English).
    await this.continueWithDefaultLanguage();
    await expect(this.heading).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.emailInput).toBeVisible();
  }

  // ---------------------------------------------------------------------------
  // Field actions
  // ---------------------------------------------------------------------------

  async fillEmail(email: string): Promise<void> {
    await this.typeValue(this.emailInput, email);
    await expect(this.emailInput).toHaveValue(email);
  }

  async clearEmail(): Promise<void> {
    await this.emailInput.fill('');
    await expect(this.emailInput).toHaveValue('');
  }

  async fillPassword(password: string): Promise<void> {
    await this.passwordInput.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });
    await this.typeValue(this.passwordInput, password);
  }

  async clearPassword(): Promise<void> {
    await this.passwordInput.fill('');
    await expect(this.passwordInput).toHaveValue('');
  }

  async clickPrimary(): Promise<void> {
    await this.dismissLanguageModalIfPresent();
    await this.primaryButton.click();
  }

  async clickNext(): Promise<void> {
    await this.clickPrimary();
  }

  async clickSignIn(): Promise<void> {
    await this.clickPrimary();
  }

  /** Step 1 only: submit email and wait for password field. */
  async proceedWithEmail(email: string): Promise<Response | null> {
    await this.fillEmail(email);
    const checkPromise = this.page
      .waitForResponse(
        (res) => SIGNIN_API.checkUsernamePattern.test(res.url()) && res.request().method() === 'POST',
        { timeout: 20_000 }
      )
      .catch(() => null);
    await this.clickNext();
    const response = await checkPromise;
    await this.passwordInput.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });
    await expect(this.passwordInput).toBeVisible();
    return response;
  }

  async submitPassword(password: string): Promise<Response> {
    await this.fillPassword(password);
    const loginPromise = this.page.waitForResponse(
      (res) => SIGNIN_API.loginPattern.test(res.url()) && res.request().method() === 'POST',
      { timeout: 25_000 }
    );
    await this.clickSignIn();
    return loginPromise;
  }

  /** Full happy-path login through to dashboard URL. */
  async login(credentials: SignInCredentials): Promise<Response> {
    // Ensure language modal is cleared (Continue only — English stays default).
    await this.continueWithDefaultLanguage();
    await this.proceedWithEmail(credentials.email);
    const response = await this.submitPassword(credentials.password);
    await this.page.waitForURL(new RegExp(`${ROUTES.dashboard}`), {
      timeout: envConfig.navigationTimeout,
    });
    await this.waitForAppLoaderToClear();
    return response;
  }

  /**
   * First login after Sign Up + email confirm — Continue only on language modal.
   * Lands on setup-account (new user) or business-dashboard.
   */
  async signInToSetupAccount(credentials: SignInCredentials): Promise<Response> {
    await this.gotoWithRetry(loginUrl());
    await this.dismissLanguageModalForRelogin();
    await expect(this.heading).toBeVisible({ timeout: envConfig.defaultTimeout });

    await this.emailInput.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });
    await this.dismissLanguageModalForRelogin();
    await this.emailInput.fill(credentials.email);
    await expect(this.emailInput).toHaveValue(credentials.email);

    const checkPromise = this.page
      .waitForResponse(
        (res) => SIGNIN_API.checkUsernamePattern.test(res.url()) && res.request().method() === 'POST',
        { timeout: 20_000 }
      )
      .catch(() => null);
    await this.dismissLanguageModalForRelogin();
    await this.primaryButton.click();
    await checkPromise;
    await this.passwordInput.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });

    await this.dismissLanguageModalForRelogin();
    await this.passwordInput.fill(credentials.password);
    const loginPromise = this.page.waitForResponse(
      (res) => SIGNIN_API.loginPattern.test(res.url()) && res.request().method() === 'POST',
      { timeout: 25_000 }
    );
    await this.dismissLanguageModalForRelogin();
    await this.primaryButton.click();
    const response = await loginPromise;

    await this.page.waitForURL(/setup-account|business-dashboard/, {
      timeout: envConfig.navigationTimeout,
    });
    await this.dismissLanguageModalForRelogin();
    await this.waitForAppLoaderToClear();
    return response;
  }

  /**
   * Fresh-context relogin after Mark Payment (cleared cookies / new browser context).
   * English is already selected — click Continue only; never re-select English.
   */
  async reloginAfterMarkPayment(credentials: SignInCredentials): Promise<Response> {
    await this.gotoWithRetry(loginUrl());
    await this.dismissLanguageModalForRelogin();
    await expect(this.heading).toBeVisible({ timeout: envConfig.defaultTimeout });

    await this.emailInput.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });
    await this.dismissLanguageModalForRelogin();
    await this.emailInput.fill(credentials.email);
    await expect(this.emailInput).toHaveValue(credentials.email);

    const checkPromise = this.page
      .waitForResponse(
        (res) => SIGNIN_API.checkUsernamePattern.test(res.url()) && res.request().method() === 'POST',
        { timeout: 20_000 }
      )
      .catch(() => null);
    await this.dismissLanguageModalForRelogin();
    await this.primaryButton.click();
    await checkPromise;
    await this.passwordInput.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });

    await this.dismissLanguageModalForRelogin();
    await this.passwordInput.fill(credentials.password);
    const loginPromise = this.page.waitForResponse(
      (res) => SIGNIN_API.loginPattern.test(res.url()) && res.request().method() === 'POST',
      { timeout: 25_000 }
    );
    await this.dismissLanguageModalForRelogin();
    await this.primaryButton.click();
    const response = await loginPromise;

    await this.page.waitForURL(new RegExp(`${ROUTES.dashboard}`), {
      timeout: envConfig.navigationTimeout,
    });
    await this.dismissLanguageModalForRelogin();
    await this.waitForAppLoaderToClear();
    return response;
  }

  /** Continue-only dismiss for post–Mark Payment relogin (English stays default). */
  private async dismissLanguageModalForRelogin(): Promise<void> {
    const continueBtn = this.page.getByRole('button', { name: 'Continue', exact: true });
    const modal = this.page.locator('.language-selection-modal');

    await this.page.waitForTimeout(700);

    for (let attempt = 0; attempt < 8; attempt++) {
      if (await continueBtn.first().isVisible().catch(() => false)) {
        await continueBtn.first().click({ force: true, timeout: 10_000 }).catch(async () => {
          await this.page.evaluate(() => {
            for (const btn of document.querySelectorAll('button')) {
              if (btn.textContent?.trim() === 'Continue') {
                btn.click();
                break;
              }
            }
          });
        });
        await continueBtn.first().waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => undefined);
        await modal.waitFor({ state: 'detached', timeout: 10_000 }).catch(() => undefined);
      }

      const signInReady = await this.primaryButton
        .click({ trial: true, timeout: 1_500 })
        .then(() => true)
        .catch(() => false);
      if (signInReady) {
        return;
      }
      await this.page.waitForTimeout(500);
    }
  }

  async setRememberMe(checked: boolean): Promise<void> {
    await this.rememberMeCheckbox.first().waitFor({ state: 'visible', timeout: 10_000 });
    const box = this.rememberMeCheckbox.first();
    const isChecked = await box.isChecked().catch(async () => {
      const aria = await box.getAttribute('aria-checked');
      return aria === 'true';
    });
    if (isChecked !== checked) {
      await box.click();
    }
  }

  // ---------------------------------------------------------------------------
  // Assertions
  // ---------------------------------------------------------------------------

  async expectLoginUrl(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${ROUTES.login}`));
  }

  async expectPasswordMasked(): Promise<void> {
    await expect(this.passwordInput).toHaveAttribute('type', 'password');
  }

  async expectPrimaryEnabled(): Promise<void> {
    await expect(this.primaryButton).toBeEnabled();
  }

  async expectFieldInvalid(field: Locator): Promise<void> {
    const ariaInvalid = await field.getAttribute('aria-invalid');
    const className = (await field.getAttribute('class')) ?? '';
    expect(
      ariaInvalid === 'true' || className.includes('Mui-error'),
      `Expected field invalid. aria-invalid=${ariaInvalid}`
    ).toBeTruthy();
  }

  async expectValidationMessage(message: string | RegExp): Promise<void> {
    const locator =
      typeof message === 'string'
        ? this.page.getByText(message, { exact: true })
        : this.page.getByText(message);
    await expect(locator.first()).toBeVisible({ timeout: 10_000 });
  }

  async expectValidationAbsent(message: string | RegExp): Promise<void> {
    const locator =
      typeof message === 'string'
        ? this.page.getByText(message, { exact: true })
        : this.page.getByText(message);
    await expect(locator).toHaveCount(0);
  }

  async expectEmailRequired(): Promise<void> {
    await this.expectValidationMessage(SIGNIN_MESSAGES.emailRequired);
    await this.expectFieldInvalid(this.emailInput);
  }

  async expectPasswordRequired(): Promise<void> {
    const helper = this.page.locator('.MuiFormHelperText-root').filter({
      hasText: /Password is required|Please enter password/i,
    });
    await expect(helper.first()).toBeVisible({ timeout: 10_000 });
    await this.expectFieldInvalid(this.passwordInput);
  }

  /**
   * Auth error toast. Live UI shows "Error : Invalid email address or password".
   * Story wording also includes "Invalid credentials" / "User does not exists".
   */
  async expectAuthError(kind: SignInAuthErrorKind = 'invalidCredentials'): Promise<void> {
    const pattern =
      kind === 'userDoesNotExist'
        ? /User does not exists|Invalid credentials|Invalid email address or password/i
        : /Invalid credentials|Invalid email address or password/i;

    await expect(this.page.getByText(pattern).first()).toBeVisible({ timeout: 15_000 });
  }

  /**
   * Dashboard readiness: URL + unique chrome (not document title — title lags / stays on Login).
   * Sign Out lives in the profile dropdown and is not visible until opened — assert attached only.
   */
  async expectDashboardLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${ROUTES.dashboard}`), {
      timeout: envConfig.navigationTimeout,
    });
    await this.waitForAppLoaderToClear();

    const myBusiness = this.page
      .getByRole('heading', { name: DASHBOARD.headingMyBusiness })
      .or(this.page.getByText(DASHBOARD.headingMyBusiness, { exact: true }))
      .first();
    await expect(myBusiness).toBeVisible({ timeout: envConfig.defaultTimeout });

    const signOut = this.page.locator('.sign-out, [class*="sign-out"]').filter({
      hasText: DASHBOARD.signOut,
    });
    await expect(signOut.first()).toBeAttached({ timeout: envConfig.defaultTimeout });
  }

  async openProfileMenu(): Promise<void> {
    const signOut = this.page.locator('.sign-out, [class*="sign-out"]').filter({
      hasText: DASHBOARD.signOut,
    });
    if (await signOut.first().isVisible().catch(() => false)) return;

    const profileTrigger = this.page
      .locator('button')
      .filter({ has: this.page.locator('.user-profile, [class*="user-profile"]') })
      .or(this.page.locator('[class*="user-profile"] button'))
      .or(this.page.getByRole('button', { name: /^[A-Z]{1,3}$/ }))
      .first();
    await profileTrigger.click();
    await expect(signOut.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async logout(): Promise<void> {
    await this.waitForAppLoaderToClear();
    await this.openProfileMenu();
    const signOut = this.page.locator('.sign-out, [class*="sign-out"]').filter({
      hasText: DASHBOARD.signOut,
    });
    await expect(signOut.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
    await signOut.first().click({ force: true });
    await this.page.waitForURL(new RegExp(`${ROUTES.login}`), {
      timeout: envConfig.navigationTimeout,
    });
    await this.dismissLanguageModalIfPresent();
  }
}
