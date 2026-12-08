/**
 * ForgotPasswordPage — Page Object for Covoro Forgot Password popup (Sign In only).
 * Scope: popup open / cancel / submit / messages. No email inbox or reset-password page.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import {
  FORGOT_PASSWORD_MESSAGES,
  FORGOT_PASSWORD_UI,
  registeredEmail,
} from '../../../testData/subscription/user/forgotPasswordTestData';
import { envConfig, loginUrl } from '../../../utils/subscription/env';

export class ForgotPasswordPage extends BasePage {
  readonly signInHeading: Locator;
  readonly signInEmailInput: Locator;
  readonly forgotPasswordButton: Locator;

  readonly modal: Locator;
  readonly modalTitle: Locator;
  readonly emailInput: Locator;
  readonly submitButton: Locator;
  readonly cancelButton: Locator;
  readonly closeButton: Locator;
  readonly fieldHelper: Locator;
  readonly toastMessage: Locator;

  constructor(page: Page) {
    super(page);

    this.signInHeading = page.getByRole('heading', {
      name: FORGOT_PASSWORD_UI.signInHeading,
      level: 4,
    });
    this.signInEmailInput = page.locator('input[name="email"]').first();
    this.forgotPasswordButton = page.locator('#forgot-password');

    this.modal = page.getByTestId('modalBody').or(page.locator('.forgot-password-modal .modal'));
    this.modalTitle = page.getByRole('heading', {
      name: FORGOT_PASSWORD_UI.popupTitle,
      exact: true,
    });
    this.emailInput = this.modal.locator('input').first();
    this.submitButton = this.modal.getByRole('button', { name: FORGOT_PASSWORD_UI.submitLabel });
    this.cancelButton = this.modal.getByRole('button', { name: FORGOT_PASSWORD_UI.cancelLabel });
    this.closeButton = this.modal.locator('button').filter({ has: page.locator('img, svg') }).first();
    this.fieldHelper = this.modal.locator('.MuiFormHelperText-root');
    this.toastMessage = page
      .getByText(FORGOT_PASSWORD_MESSAGES.success, { exact: false })
      .or(page.getByText(FORGOT_PASSWORD_MESSAGES.unregistered, { exact: false }))
      .or(page.locator('.Toastify__toast-body, .MuiAlert-message, [role="status"]'));
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  /** Open Sign In (BASE_URL + LOGIN_PATH from env). */
  async gotoSignIn(): Promise<void> {
    await this.gotoWithRetry(loginUrl());
    await this.dismissLanguageModalIfPresent();
    await expect(this.signInHeading).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.forgotPasswordButton).toBeVisible();
  }

  // ---------------------------------------------------------------------------
  // Popup actions
  // ---------------------------------------------------------------------------

  /**
   * Live app validates Sign In email before opening the Forgot Password popup.
   * Fill a valid email on Sign In when needed, then open the popup.
   */
  async openForgotPasswordPopup(signInEmail: string = registeredEmail()): Promise<void> {
    const alreadyOpen = await this.modalTitle.isVisible().catch(() => false);
    if (alreadyOpen) return;

    const current = (await this.signInEmailInput.inputValue().catch(() => '')).trim();
    if (!current) {
      await this.signInEmailInput.click();
      await this.signInEmailInput.fill(signInEmail);
    }

    await this.forgotPasswordButton.click();
    await expect(this.modalTitle).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.emailInput).toBeVisible();
  }

  async fillPopupEmail(email: string): Promise<void> {
    await this.emailInput.waitFor({ state: 'visible', timeout: envConfig.defaultTimeout });
    await this.emailInput.click();
    await this.emailInput.fill('');
    await this.emailInput.fill(email);
  }

  async clearPopupEmail(): Promise<void> {
    await this.emailInput.click();
    await this.emailInput.fill('');
  }

  async clickSubmit(): Promise<void> {
    await expect(this.submitButton).toBeEnabled();
    await this.submitButton.click();
  }

  async clickCancel(): Promise<void> {
    await expect(this.cancelButton).toBeVisible();
    await expect(this.cancelButton).toBeEnabled();
    await this.cancelButton.click();
  }

  async submitEmail(email: string): Promise<void> {
    await this.fillPopupEmail(email);
    await this.clickSubmit();
  }

  // ---------------------------------------------------------------------------
  // Assertions
  // ---------------------------------------------------------------------------

  async expectForgotPasswordButtonVisible(): Promise<void> {
    await expect(this.forgotPasswordButton).toBeVisible();
    await expect(this.forgotPasswordButton).toBeEnabled();
  }

  async expectPopupOpen(): Promise<void> {
    await expect(this.modalTitle).toBeVisible({ timeout: envConfig.defaultTimeout });
    await expect(this.emailInput).toBeVisible();
    await expect(this.submitButton).toBeVisible();
    await expect(this.cancelButton).toBeVisible();
  }

  async expectPopupClosed(): Promise<void> {
    await expect(this.modalTitle).toBeHidden({ timeout: envConfig.defaultTimeout });
    await expect(this.signInHeading).toBeVisible();
    await expect(this.forgotPasswordButton).toBeVisible();
  }

  async expectEmailAndSubmitDisplayed(): Promise<void> {
    await expect(this.emailInput).toBeVisible();
    await expect(this.submitButton).toBeVisible();
    await expect(this.submitButton).toBeEnabled();
  }

  async expectCancelDisplayed(): Promise<void> {
    await expect(this.cancelButton).toBeVisible();
    await expect(this.cancelButton).toBeEnabled();
  }

  async expectFieldMessage(message: string): Promise<void> {
    await expect(this.fieldHelper.filter({ hasText: message })).toBeVisible({
      timeout: envConfig.defaultTimeout,
    });
  }

  async expectBlankEmailValidation(): Promise<void> {
    await this.expectFieldMessage(FORGOT_PASSWORD_MESSAGES.blankEmail);
  }

  async expectInvalidEmailValidation(): Promise<void> {
    await this.expectFieldMessage(FORGOT_PASSWORD_MESSAGES.invalidEmail);
  }

  async expectSuccessMessage(): Promise<void> {
    const success = this.page.getByText(FORGOT_PASSWORD_MESSAGES.success, { exact: false });
    const successAlt = this.page.getByText(FORGOT_PASSWORD_MESSAGES.successAlt, {
      exact: false,
    });
    await expect(success.or(successAlt)).toBeVisible({ timeout: envConfig.defaultTimeout });
  }

  async expectUnregisteredError(): Promise<void> {
    await expect(
      this.page.getByText(FORGOT_PASSWORD_MESSAGES.unregistered, { exact: false })
    ).toBeVisible({ timeout: envConfig.defaultTimeout });
  }
}
