/**
 * PartnerSignupPage — POM for Covoro Partner UAE Sign Up
 * (https://dev.covoro.ai/partner/uae/login → /partner/uae/signup).
 */

import { expect, type Locator, type Page, type Response } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import type { PartnerSignupUserData, PartialPartnerSignupData } from '../../../testData/subscription/types/partner/partnerSignup.types';
import {
  PARTNER_MESSAGES,
  PARTNER_ROUTES,
  PARTNER_UI,
  PARTNER_URLS,
  buildPartnerSignupData,
} from '../../../testData/subscription/partner/partnerSignupTestData';
import { envConfig } from '../../../utils/subscription/env';

export class PartnerSignupPage extends BasePage {
  readonly loginHeading: Locator;
  readonly signupHeading: Locator;
  readonly signUpNavButton: Locator;
  readonly signInNavButton: Locator;

  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly countryCode: Locator;
  readonly mobileInput: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly confirmPasswordInput: Locator;
  readonly newsletterCheckbox: Locator;
  readonly signUpButton: Locator;
  readonly passwordVisibilityToggles: Locator;
  readonly termsLink: Locator;
  readonly privacyLink: Locator;
  readonly disclaimerLink: Locator;
  readonly fieldHelpers: Locator;
  readonly emailConfirmationHeading: Locator;

  constructor(page: Page) {
    super(page);

    this.loginHeading = page.getByRole('heading', { name: PARTNER_UI.loginHeading, level: 4 });
    this.signupHeading = page.getByRole('heading', {
      name: PARTNER_UI.signupHeading,
      level: 4,
    });
    this.signUpNavButton = page.getByRole('button', { name: PARTNER_UI.signUpNavLabel });
    this.signInNavButton = page.getByRole('button', { name: PARTNER_UI.signInNavLabel, exact: true });

    this.firstNameInput = page.getByRole('textbox', { name: 'First Name' });
    this.lastNameInput = page.getByRole('textbox', { name: 'Last Name' });
    this.countryCode = page.getByRole('combobox', { name: 'Code' });
    this.mobileInput = page.getByRole('textbox', { name: 'Mobile Number' });
    this.emailInput = page.getByRole('textbox', { name: 'Email Address' });
    this.passwordInput = page.getByLabel('Password', { exact: true });
    this.confirmPasswordInput = page.getByLabel('Confirm Password', { exact: true });
    this.newsletterCheckbox = page.getByTestId('checkbox').or(page.locator('#weeklyUpdates'));
    this.signUpButton = page.getByRole('button', {
      name: PARTNER_UI.signUpButtonLabel,
      exact: true,
    });
    this.passwordVisibilityToggles = page.getByRole('button', {
      name: 'toggle password visibility',
    });
    this.termsLink = page.getByRole('link', { name: 'Terms of Use' });
    this.privacyLink = page.getByRole('link', { name: 'Privacy Policy' });
    this.disclaimerLink = page.getByRole('link', { name: 'Disclaimer' });
    this.fieldHelpers = page.locator('.MuiFormHelperText-root');
    this.emailConfirmationHeading = page.getByRole('heading', {
      name: PARTNER_UI.emailConfirmationHeading,
    });
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  async gotoLogin(): Promise<void> {
    await this.gotoWithRetry(PARTNER_URLS.login);
    await this.dismissLanguageModalIfPresent();
    await expect(this.loginHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.page).toHaveURL(new RegExp(`${PARTNER_ROUTES.login}$`));
  }

  async gotoSignup(): Promise<void> {
    await this.gotoWithRetry(PARTNER_URLS.signup);
    await this.dismissLanguageModalIfPresent();
    const headingVisible = await this.signupHeading
      .waitFor({ state: 'visible', timeout: envConfig.defaultTimeout })
      .then(() => true)
      .catch(() => false);
    if (!headingVisible) {
      // Fallback via login → Sign up when direct deep-link is flaky.
      await this.openSignupFromLogin();
    }
    await expect(this.signupHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async openSignupFromLogin(): Promise<void> {
    await this.gotoLogin();
    await expect(this.signUpNavButton).toBeVisible();
    await this.signUpNavButton.click();
    await expect(this.page).toHaveURL(new RegExp(`${PARTNER_ROUTES.signup}`));
    await expect(this.signupHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async clickSignInNav(): Promise<void> {
    await this.signInNavButton.click();
    await expect(this.page).toHaveURL(new RegExp(`${PARTNER_ROUTES.login}`));
    await expect(this.loginHeading).toBeVisible();
  }

  // ---------------------------------------------------------------------------
  // Form actions
  // ---------------------------------------------------------------------------

  async expectSignupFormVisible(): Promise<void> {
    await expect(this.signupHeading).toBeVisible();
    await expect(this.firstNameInput).toBeVisible();
    await expect(this.lastNameInput).toBeVisible();
    await expect(this.emailInput).toBeVisible();
    await expect(this.mobileInput).toBeVisible();
    await expect(this.countryCode).toBeVisible();
    await expect(this.passwordInput).toBeVisible();
    await expect(this.confirmPasswordInput).toBeVisible();
    await expect(this.signUpButton).toBeVisible();
    await expect(this.signInNavButton).toBeVisible();
    // Native checkbox input may be visually hidden; assert attached + label text.
    await expect(this.newsletterCheckbox).toBeAttached();
    await expect(
      this.page.getByText(/I would like to receive weekly Updates Newsletters/i)
    ).toBeVisible();
    await expect(this.termsLink).toBeVisible();
    await expect(this.privacyLink).toBeVisible();
    await expect(this.disclaimerLink).toBeVisible();
  }

  async fillSignupForm(data: PartnerSignupUserData): Promise<void> {
    await this.firstNameInput.fill(data.firstName);
    await this.lastNameInput.fill(data.lastName);
    await this.mobileInput.fill(data.mobile);
    await this.emailInput.fill(data.email);
    await this.passwordInput.fill(data.password);
    await this.confirmPasswordInput.fill(data.confirmPassword);
  }

  async clearAllFields(): Promise<void> {
    await this.firstNameInput.fill('');
    await this.lastNameInput.fill('');
    await this.mobileInput.fill('');
    await this.emailInput.fill('');
    await this.passwordInput.fill('');
    await this.confirmPasswordInput.fill('');
  }

  async clickSignUp(): Promise<void> {
    await expect(this.signUpButton).toBeVisible();
    await this.signUpButton.click();
  }

  /** Fill valid defaults with optional overrides, then submit. */
  async submitSignup(overrides: PartialPartnerSignupData = {}): Promise<{
    user: PartnerSignupUserData;
    response: Response | null;
  }> {
    const user = buildPartnerSignupData(overrides);
    await this.fillSignupForm(user);
    const responsePromise = this.page
      .waitForResponse(
        (res) =>
          /sign-up|signup/i.test(res.url()) && res.request().method() === 'POST',
        { timeout: 25_000 }
      )
      .catch(() => null);
    await this.clickSignUp();
    const response = await responsePromise;
    return { user, response };
  }

  async tryWaitForSignupResponse(timeoutMs = 5_000): Promise<Response | null> {
    return this.page
      .waitForResponse(
        (res) =>
          /sign-up|signup/i.test(res.url()) && res.request().method() === 'POST',
        { timeout: timeoutMs }
      )
      .catch(() => null);
  }

  async togglePasswordVisibility(index = 0): Promise<void> {
    await this.passwordVisibilityToggles.nth(index).click();
  }

  // ---------------------------------------------------------------------------
  // Assertions
  // ---------------------------------------------------------------------------

  async expectStillOnSignup(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${PARTNER_ROUTES.signup}`));
    await expect(this.signupHeading).toBeVisible();
  }

  async expectExactFieldValidation(_field: Locator, message: string | RegExp): Promise<void> {
    await expect(this.fieldHelpers.filter({ hasText: message }).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
    await expect(this.emailConfirmationHeading).toHaveCount(0);
  }

  async expectHelperVisible(message: string | RegExp): Promise<void> {
    await expect(this.fieldHelpers.filter({ hasText: message }).first()).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  async expectPasswordMasked(): Promise<void> {
    await expect(this.passwordInput).toHaveAttribute('type', 'password');
  }

  async expectConfirmPasswordMasked(): Promise<void> {
    await expect(this.confirmPasswordInput).toHaveAttribute('type', 'password');
  }

  async expectSuccessfulRegistration(email?: string): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${PARTNER_ROUTES.emailConfirmation}`), {
      timeout: envConfig.navigationTimeout,
    });
    await expect(this.emailConfirmationHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.page.getByText(PARTNER_MESSAGES.checkInbox)).toBeVisible();
    if (email) {
      await expect(this.page.getByText(email, { exact: false })).toBeVisible();
    }
    await expect(
      this.page.getByText(PARTNER_MESSAGES.registrationSuccessToast, { exact: false })
    ).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async expectDuplicateEmailError(): Promise<void> {
    await this.expectStillOnSignup();
    await expect(
      this.page.getByText(PARTNER_MESSAGES.userAlreadyExistsToast, { exact: false }).first()
    ).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async expectMandatoryIndicators(): Promise<void> {
    await expect(this.page.getByText('First Name').first()).toBeVisible();
    await expect(this.page.getByText('Last Name').first()).toBeVisible();
    await expect(this.page.getByText('Mobile Number').first()).toBeVisible();
    await expect(this.page.getByText('Email Address').first()).toBeVisible();
    // Asterisks rendered next to labels
    await expect(this.page.locator('text=*').first()).toBeVisible();
  }
}
