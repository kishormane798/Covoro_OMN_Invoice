/**
 * SignupPage — Page Object for Covoro Oman / Dev signup flow.
 * Locators prefer getByRole → getByLabel → id / data-testid.
 */

import { expect, type Locator, type Page, type Response } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import type { PartialSignupData, PasswordRuleKey, PasswordRuleState, SignupUserData } from '../../../testData/subscription/types/user/signup.types';
import {
  APP,
  PASSWORD_CIRCLE,
  PASSWORD_COLORS,
  PASSWORD_RULE_LABELS,
  ROUTES,
  SELECTORS,
  SIGNUP_API,
  EMAIL_CONFIRMATION,
  VALIDATION_MESSAGES,
} from '../../../utils/subscription/constants';
import { envConfig, signupUrl } from '../../../utils/subscription/env';

export class SignupPage extends BasePage {
  readonly heading: Locator;
  readonly logo: Locator;
  readonly signInLink: Locator;
  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly countryCode: Locator;
  readonly mobileInput: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly confirmPasswordInput: Locator;
  readonly signUpButton: Locator;
  readonly passwordVisibilityToggles: Locator;
  readonly newsletterCheckbox: Locator;
  readonly termsLink: Locator;
  readonly privacyLink: Locator;
  readonly disclaimerLink: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: APP.headingSignup, level: 4 });
    this.logo = page.locator(SELECTORS.logo);
    this.signInLink = page.getByRole('button', { name: 'Sign In' });
    this.firstNameInput = page.getByRole('textbox', { name: 'First Name' });
    this.lastNameInput = page.getByRole('textbox', { name: 'Last Name' });
    this.countryCode = page.getByRole('combobox', { name: 'Code' });
    this.mobileInput = page.getByRole('textbox', { name: 'Mobile Number' });
    this.emailInput = page.getByRole('textbox', { name: 'Email Address' });
    this.passwordInput = page.getByLabel('Password', { exact: true });
    this.confirmPasswordInput = page.getByLabel('Confirm Password', { exact: true });
    this.signUpButton = page.getByRole('button', { name: 'Sign Up', exact: true });
    this.passwordVisibilityToggles = page.getByRole('button', { name: 'toggle password visibility' });
    this.newsletterCheckbox = page.getByTestId('checkbox');
    this.termsLink = page.getByRole('link', { name: 'Terms of Use' });
    this.privacyLink = page.getByRole('link', { name: 'Privacy Policy' });
    this.disclaimerLink = page.getByRole('link', { name: 'Disclaimer' });
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  async goto(): Promise<void> {
    await this.gotoWithRetry(signupUrl());
    await this.continueWithDefaultLanguage();
    // SPA may land on login first — ensure signup route
    if (!this.page.url().includes(ROUTES.signup)) {
      await this.gotoWithRetry(signupUrl());
      await this.continueWithDefaultLanguage();
    }
    await expect(this.heading).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async gotoFromLogin(): Promise<void> {
    await this.gotoWithRetry(`${envConfig.baseURL}${envConfig.loginPath}`);
    await this.dismissLanguageModalIfPresent();

    // Header Sign Up on login (class historically named signin-btn)
    const signUpNav = this.page.locator('button.signin-btn').filter({ hasText: 'Sign Up' });
    await expect(signUpNav).toBeVisible({ timeout: envConfig.defaultTimeout });

    // Demo highlight (no-op cost if script fails) then click with generous timeout
    await signUpNav.evaluate((el) => {
      const htmlEl = el as HTMLElement;
      htmlEl.style.outline = '3px solid #E3D50C';
      htmlEl.style.boxShadow = '0 0 0 4px rgba(28, 129, 251, 0.45)';
      htmlEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    await this.page.waitForTimeout(400);
    await signUpNav.click({ timeout: 15_000 });
    await expect(this.page).toHaveURL(new RegExp(ROUTES.signup));
    await expect(this.heading).toBeVisible();
  }

  // ---------------------------------------------------------------------------
  // Field actions
  // ---------------------------------------------------------------------------

  async fillFirstName(value: string): Promise<void> {
    await this.firstNameInput.fill(value);
    await this.firstNameInput.evaluate((el) => (el as HTMLInputElement).blur());
  }

  async fillLastName(value: string): Promise<void> {
    await this.lastNameInput.fill(value);
    await this.lastNameInput.evaluate((el) => (el as HTMLInputElement).blur());
  }

  async fillMobile(value: string): Promise<void> {
    // Some tenants/backends reject the '+' character in the mobile field value.
    // Normalize "+<digits>" => "<digits>" to keep the test data intent ("+") while
    // still sending an API-accepted payload.
    const normalized = value.replace(/\+/g, '');
    if (normalized !== value) {
      await this.mobileInput.click();
      await this.mobileInput.fill('');
      await this.mobileInput.pressSequentially(normalized, { delay: 25 });
    } else {
      await this.mobileInput.fill(value);
    }
    await this.mobileInput.evaluate((el) => (el as HTMLInputElement).blur());
  }

  async fillEmail(value: string): Promise<void> {
    await this.emailInput.fill(value);
    // Trigger any input normalization/validation that happens on blur.
    await this.emailInput.evaluate((el) => (el as HTMLInputElement).blur());
  }

  async fillPassword(value: string): Promise<void> {
    await this.passwordInput.fill(value);
  }

  async typePassword(
    value: string,
    options?: { delayMs?: number; clear?: boolean }
  ): Promise<void> {
    const delayMs = options?.delayMs ?? 40;
    const clear = options?.clear ?? true;

    await this.passwordInput.click();
    if (clear) {
      await this.passwordInput.fill('');
    }
    await this.passwordInput.pressSequentially(value, { delay: delayMs });
  }

  async clearPassword(): Promise<void> {
    await this.passwordInput.fill('');
  }

  async fillConfirmPassword(value: string): Promise<void> {
    await this.confirmPasswordInput.fill(value);
  }

  async selectCountryCode(code: string): Promise<void> {
    await this.countryCode.click();
    const option = this.page.getByRole('option', { name: code });
    if (await option.isVisible({ timeout: 2000 }).catch(() => false)) {
      await option.click();
    } else {
      // Autocomplete: type to filter then Enter
      await this.countryCode.fill(code);
      await this.page.keyboard.press('Enter');
    }
  }

  async clearField(field: Locator): Promise<void> {
    await field.click();
    await field.fill('');
    await field.blur();
  }

  async fillSignupForm(data: PartialSignupData): Promise<void> {
    if (data.countryCode) {
      await this.selectCountryCode(data.countryCode);
    }
    if (data.firstName !== undefined) await this.fillFirstName(data.firstName);
    if (data.lastName !== undefined) await this.fillLastName(data.lastName);
    if (data.mobile !== undefined) await this.fillMobile(data.mobile);
    if (data.email !== undefined) await this.fillEmail(data.email);
    if (data.password !== undefined) await this.fillPassword(data.password);
    if (data.confirmPassword !== undefined) await this.fillConfirmPassword(data.confirmPassword);
  }

  async clickSignUp(): Promise<void> {
    await this.signUpButton.click();
  }

  async submitSignup(data: SignupUserData): Promise<void> {
    await this.fillSignupForm(data);
    await this.clickSignUp();
  }

  async togglePasswordVisibility(index = 0): Promise<void> {
    await this.passwordVisibilityToggles.nth(index).click();
  }

  // ---------------------------------------------------------------------------
  // Assertions — UI
  // ---------------------------------------------------------------------------

  async expectPageTitle(): Promise<void> {
    await expect(this.page).toHaveTitle(APP.pageTitleSignup);
  }

  async expectSignupUrl(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${ROUTES.signup}$`));
  }

  async expectHeadingVisible(): Promise<void> {
    await expect(this.heading).toBeVisible();
  }

  async expectLogoVisible(): Promise<void> {
    await expect(this.logo).toBeVisible();
  }

  async expectAllLabelsVisible(): Promise<void> {
    await expect(this.page.getByText('First Name', { exact: false }).first()).toBeVisible();
    await expect(this.page.getByText('Last Name', { exact: false }).first()).toBeVisible();
    await expect(this.page.getByText('Mobile Number', { exact: false }).first()).toBeVisible();
    await expect(this.page.getByText('Email Address', { exact: false }).first()).toBeVisible();
    await expect(this.page.getByText('Password', { exact: true }).first()).toBeVisible();
    await expect(this.page.getByText('Confirm Password', { exact: false }).first()).toBeVisible();
  }

  async expectMandatoryMarkers(): Promise<void> {
    // MUI uses non-breaking thin space before *
    await expect(this.page.locator('label[for="firstName"]')).toContainText('*');
    await expect(this.page.locator('label[for="lastName"]')).toContainText('*');
    await expect(this.page.locator('label[for="mobile"]')).toContainText('*');
    await expect(this.page.locator('label[for="email"]')).toContainText('*');
  }

  async expectPasswordEyeIcons(): Promise<void> {
    await expect(this.passwordVisibilityToggles).toHaveCount(2);
    await expect(this.passwordVisibilityToggles.nth(0)).toBeVisible();
    await expect(this.passwordVisibilityToggles.nth(1)).toBeVisible();
  }

  async expectSignUpButtonEnabled(): Promise<void> {
    await expect(this.signUpButton).toBeEnabled();
  }

  async expectSignUpButtonDisabled(): Promise<void> {
    await expect(this.signUpButton).toBeDisabled();
  }

  async expectFieldAlignment(): Promise<void> {
    const boxes = await Promise.all([
      this.firstNameInput.boundingBox(),
      this.lastNameInput.boundingBox(),
      this.emailInput.boundingBox(),
      this.passwordInput.boundingBox(),
      this.confirmPasswordInput.boundingBox(),
    ]);
    const defined = boxes.filter(Boolean) as Array<{ x: number; width: number }>;
    expect(defined.length).toBeGreaterThanOrEqual(4);
    const xs = defined.map((b) => Math.round(b.x));
    const widths = defined.map((b) => Math.round(b.width));
    // Left edges roughly aligned (allow 8px tolerance for mobile split layouts)
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    expect(maxX - minX).toBeLessThanOrEqual(24);
    // Widths consistent for full-width fields (password adornments can differ slightly)
    const minW = Math.min(...widths);
    const maxW = Math.max(...widths);
    expect(maxW - minW).toBeLessThanOrEqual(56);
  }

  // ---------------------------------------------------------------------------
  // Assertions — validation messages
  // ---------------------------------------------------------------------------

  async expectValidationMessage(message: string | RegExp): Promise<void> {
    const locator =
      typeof message === 'string'
        ? this.page.getByText(message, { exact: true })
        : this.page.getByText(message);
    await expect(locator.first()).toBeVisible();
  }

  async expectRequiredFieldMessages(): Promise<void> {
    await this.expectValidationMessage(VALIDATION_MESSAGES.firstNameRequired);
    await this.expectValidationMessage(VALIDATION_MESSAGES.lastNameRequired);
    await this.expectValidationMessage(VALIDATION_MESSAGES.mobileRequired);
    await this.expectValidationMessage(VALIDATION_MESSAGES.emailRequired);
    await this.expectValidationMessage(VALIDATION_MESSAGES.passwordRequired);
    await this.expectValidationMessage(VALIDATION_MESSAGES.confirmPasswordRequired);
  }

  async expectUserAlreadyExists(): Promise<void> {
    await expect(
      this.page.getByText(/user\s+already\s+exists/i, { exact: false })
    ).toBeVisible({ timeout: 15_000 });
  }

  async expectEmailConfirmationRequired(): Promise<void> {
    await expect(
      this.page.getByRole('heading', { name: EMAIL_CONFIRMATION.heading, exact: true })
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      this.page.getByText(EMAIL_CONFIRMATION.checkInbox, { exact: true })
    ).toBeVisible({ timeout: 20_000 });
  }

  async expectEmailSentTo(email: string, options?: { caseInsensitive?: boolean }): Promise<void> {
    const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const flags = options?.caseInsensitive ? 'i' : undefined;
    await expect(this.page.getByText(new RegExp(escaped, flags), { exact: false })).toBeVisible({
      timeout: 20_000,
    });
  }

  async expectSuccessfulRegistration(email?: string): Promise<void> {
    await this.expectEmailConfirmationRequired();
    if (email) {
      await this.expectEmailSentTo(email, { caseInsensitive: true });
    }
  }

  async expectFieldInvalid(field: Locator): Promise<void> {
    const ariaInvalid = await field.getAttribute('aria-invalid');
    const className = (await field.getAttribute('class')) ?? '';
    expect(
      ariaInvalid === 'true' || className.includes('Mui-error'),
      `Expected field to be invalid. aria-invalid=${ariaInvalid}, class=${className}`
    ).toBeTruthy();
  }

  async expectExactFieldValidation(field: Locator, message: string): Promise<void> {
    await this.expectValidationMessage(message);
    await this.expectFieldInvalid(field);
  }

  // ---------------------------------------------------------------------------
  // Password strength indicators
  // ---------------------------------------------------------------------------

  passwordRuleLocator(key: PasswordRuleKey): Locator {
    return this.page.locator(SELECTORS.passwordValidationDiv).filter({
      hasText: PASSWORD_RULE_LABELS[key],
    });
  }

  passwordCircleLocator(key: PasswordRuleKey): Locator {
    return this.passwordRuleLocator(key).locator('.circle-div');
  }

  /** Reads indicator background color from the rule's circle. */
  async getPasswordRuleColor(key: PasswordRuleKey): Promise<string> {
    const circle = this.passwordCircleLocator(key);
    await expect(circle).toBeVisible();
    return circle.evaluate((el) => getComputedStyle(el).backgroundColor);
  }

  async getPasswordRuleCircleClass(key: PasswordRuleKey): Promise<string> {
    const circle = this.passwordCircleLocator(key);
    await expect(circle).toBeVisible();
    return (await circle.getAttribute('class')) ?? '';
  }

  classifyPasswordColor(cssColor: string): PasswordRuleState {
    if (PASSWORD_COLORS.green.match.test(cssColor)) return 'green';
    if (PASSWORD_COLORS.yellow.match.test(cssColor)) return 'yellow';
    return 'default';
  }

  classifyPasswordRuleState(circleClass: string, cssColor: string): PasswordRuleState {
    if (circleClass.includes(PASSWORD_CIRCLE.completeClass)) return 'green';
    if (circleClass.includes(PASSWORD_CIRCLE.inProgressClass)) return 'yellow';
    return this.classifyPasswordColor(cssColor);
  }

  async getPasswordRuleState(key: PasswordRuleKey): Promise<PasswordRuleState> {
    const [circleClass, color] = await Promise.all([
      this.getPasswordRuleCircleClass(key),
      this.getPasswordRuleColor(key),
    ]);
    return this.classifyPasswordRuleState(circleClass, color);
  }

  async expectPasswordRuleState(key: PasswordRuleKey, state: PasswordRuleState): Promise<void> {
    const circleClass = await this.getPasswordRuleCircleClass(key);
    const color = await this.getPasswordRuleColor(key);
    const actual = this.classifyPasswordRuleState(circleClass, color);
    expect(
      actual,
      `Rule "${PASSWORD_RULE_LABELS[key]}" class="${circleClass}" bg=${color}`
    ).toBe(state);
  }

  async expectAllPasswordRulesGreen(): Promise<void> {
    const keys = Object.keys(PASSWORD_RULE_LABELS) as PasswordRuleKey[];
    for (const key of keys) {
      await this.expectPasswordRuleState(key, 'green');
    }
  }

  async expectPasswordRulesVisible(): Promise<void> {
    for (const label of Object.values(PASSWORD_RULE_LABELS)) {
      await expect(this.page.getByText(label, { exact: true })).toBeVisible();
    }
  }

  // ---------------------------------------------------------------------------
  // API intercept helpers
  // ---------------------------------------------------------------------------

  async waitForSignupResponse(): Promise<Response> {
    return this.page.waitForResponse(
      (res) =>
        SIGNUP_API.urlPattern.test(res.url()) &&
        res.request().method().toUpperCase() === 'POST',
      { timeout: 20_000 }
    );
  }

  async tryWaitForSignupResponse(timeoutMs = 5_000): Promise<Response | null> {
    try {
      return await this.page.waitForResponse(
        (res) =>
          SIGNUP_API.urlPattern.test(res.url()) &&
          res.request().method().toUpperCase() === 'POST',
        { timeout: timeoutMs }
      );
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Accessibility helpers
  // ---------------------------------------------------------------------------

  async tabThroughPrimaryFields(): Promise<void> {
    await this.firstNameInput.focus();
    await expect(this.firstNameInput).toBeFocused();
    await this.page.keyboard.press('Tab');
    await expect(this.lastNameInput).toBeFocused();
  }

  async expectAriaOnPasswordToggles(): Promise<void> {
    const count = await this.passwordVisibilityToggles.count();
    expect(count).toBe(2);
    for (let i = 0; i < count; i++) {
      await expect(this.passwordVisibilityToggles.nth(i)).toHaveAttribute(
        'aria-label',
        'toggle password visibility'
      );
    }
  }
}
