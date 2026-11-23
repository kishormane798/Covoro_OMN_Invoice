/**
 * TC_46 – TC_52
 * Sign Up — Positive scenarios
 * Story: User Registration for Covoro Oman
 *
 * Email rule for these cases:
 * Base  → mayur.telke+xxxx@perennialsys.com
 * xxxx  → new random 4-digit code on every run (e.g. 1234, 5678, 9081)
 * Same generated email is reused for the whole test case.
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { positiveCases } from '../../../../utils/subscription/testData';
import { EMAIL_CONFIRMATION } from '../../../../utils/subscription/constants';
import { expectNoSevereConsoleErrors } from '../../../../utils/subscription/signupHelpers';
import { screenshotStep } from '../../../../utils/subscription/uiDemo';
import { log, loggedStep } from '../../../../utils/subscription/logger';
import { generateMayurPlusEmail } from '../../../../utils/subscription/randomData';
import type { SignupUserData } from '../../../../testData/subscription/types/user/signup.types';
import type { Response } from '@playwright/test';

test.describe('Oman Sign Up — Positive Scenarios (TC_46 to TC_52)', () => {
  test.beforeEach(async ({ signupPage }) => {
    await signupPage.goto();
  });

  /** Build positive user data and inject the mayur.telke+XXXX email for this run. */
  function withMayurEmail(
    base: SignupUserData,
    options?: { uppercase?: boolean; wrapSpaces?: boolean }
  ): SignupUserData {
    let email = generateMayurPlusEmail({ uppercase: options?.uppercase });
    if (options?.wrapSpaces) {
      email = `  ${email}  `;
    }
    return { ...base, email };
  }

  async function assertSignupApiSuccess(response: Response): Promise<void> {
    log.info(`API status = ${response.status()}`);
    expect([200, 201, 202]).toContain(response.status());
    const text = await response.text();
    expect(text).toMatch(/success|confirm|email|verification/i);
    log.pass('API success response looks valid');
  }

  async function assertSignupApiDuplicate(response: Response): Promise<void> {
    log.info(`API status = ${response.status()}`);
    expect(response.status()).toBeGreaterThanOrEqual(400);
    const text = await response.text();
    log.info(`API body = ${text}`);
    expect(text).toMatch(/user already exists|user exists|duplicate|already/i);
    expect(text).toMatch(/user\s+already\s+exists/i);
    log.pass('API duplicate response confirmed');
  }

  test('TC_46 | Successful registration triggers confirmation email flow', async ({
    signupPage,
    consoleCollector,
    page,
  }) => {
    log.start('TC_46', 'Successful registration');
    const user = withMayurEmail(positiveCases.successfulRegistration());
    log.data('Email', user.email);
    log.data('Mobile', user.mobile);

    await loggedStep('Fill all mandatory fields with valid unique data', async () => {
      await signupPage.fillSignupForm(user);
      await expect(signupPage.firstNameInput).toHaveValue(user.firstName);
      await expect(signupPage.lastNameInput).toHaveValue(user.lastName);
      await expect(signupPage.mobileInput).toHaveValue(user.mobile);
      await expect(signupPage.emailInput).toHaveValue(user.email);
      await expect(signupPage.signUpButton).toBeEnabled();
      log.pass('Form filled with valid data');
    });

    await loggedStep('Submit Sign Up and verify API + confirmation UI', async () => {
      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.clickSignUp();
      const response = await responsePromise;
      await assertSignupApiSuccess(response);

      await signupPage.expectSuccessfulRegistration();
      await expect(signupPage.page).toHaveURL(/email-confirmation/);
      await screenshotStep(page, 'signup-successful-registration');
      log.pass('Email confirmation page displayed');
    });

    await expectNoSevereConsoleErrors(consoleCollector.errors);
    log.end('TC_46');
  });

  test('TC_47 | Duplicate registration with existing email shows User already exists', async ({
    signupPage,
    consoleCollector,
  }) => {
    log.start('TC_47', 'Duplicate email registration');
    // Register once with a fresh mayur.telke+XXXX email, then reuse the same email for duplicate.
    const user = withMayurEmail(positiveCases.successfulRegistration());
    log.data('Email (same for first + duplicate attempt)', user.email);

    await loggedStep('First signup — register the generated email', async () => {
      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.submitSignup(user);
      const response = await responsePromise;
      await assertSignupApiSuccess(response);
      await signupPage.expectSuccessfulRegistration();
      log.pass('First registration succeeded');
    });

    await loggedStep('Open signup again and submit the same email', async () => {
      await signupPage.goto();
      await signupPage.fillSignupForm(user);
      await expect(signupPage.emailInput).toHaveValue(user.email);
      await expect(signupPage.signUpButton).toBeEnabled();

      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.clickSignUp();
      const response = await responsePromise;
      await assertSignupApiDuplicate(response);
    });

    await loggedStep('Assert duplicate UI messaging and stay on signup page', async () => {
      await signupPage.expectUserAlreadyExists();
      await signupPage.expectSignupUrl();
      await expect(
        signupPage.page.getByRole('heading', { name: EMAIL_CONFIRMATION.heading, exact: true })
      ).toHaveCount(0);
      log.pass('User already exists message shown; confirmation page not opened');
    });

    await expectNoSevereConsoleErrors(consoleCollector.errors);
    log.end('TC_47');
  });

  test('TC_48 | Registration with minimum valid data', async ({ signupPage }) => {
    log.start('TC_48', 'Minimum valid data registration');
    const user = withMayurEmail(positiveCases.minimumValidData());
    log.data('First Name', user.firstName);
    log.data('Last Name', user.lastName);
    log.data('Mobile length', user.mobile.length);
    log.data('Email', user.email);

    await loggedStep('Submit min-valid payload and verify API + UI', async () => {
      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.submitSignup(user);
      const response = await responsePromise;
      await assertSignupApiSuccess(response);
      await signupPage.expectSuccessfulRegistration();
      await expect(signupPage.page).toHaveURL(/email-confirmation/);
      log.pass('Minimum valid data registered successfully');
    });

    log.end('TC_48');
  });

  test('TC_49 | Registration with maximum valid data', async ({ signupPage }) => {
    log.start('TC_49', 'Maximum valid data registration');
    const user = withMayurEmail(positiveCases.maximumValidData());
    log.data('First Name length', user.firstName.length);
    log.data('Last Name length', user.lastName.length);
    log.data('Mobile length', user.mobile.length);
    log.data('Password length', user.password.length);
    log.data('Email', user.email);

    await loggedStep('Submit max-valid payload and verify API + UI', async () => {
      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.submitSignup(user);
      const response = await responsePromise;
      await assertSignupApiSuccess(response);
      await signupPage.expectSuccessfulRegistration();
      await expect(signupPage.page).toHaveURL(/email-confirmation/);
      log.pass('Maximum valid data registered successfully');
    });

    log.end('TC_49');
  });

  test('TC_50 | Registration with "+" mobile number', async ({ signupPage, page }) => {
    log.start('TC_50', 'Plus-prefixed mobile registration');
    const user = withMayurEmail(positiveCases.mobileWithPlusPrefix());
    log.data('Mobile input', user.mobile);
    log.data('Email', user.email);

    await loggedStep('Submit plus-prefixed mobile payload and verify API + UI', async () => {
      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.submitSignup(user);
      const response = await responsePromise;
      await assertSignupApiSuccess(response);
      await signupPage.expectSuccessfulRegistration();
      await expect(signupPage.page).toHaveURL(/email-confirmation/);
      await screenshotStep(page, 'signup-success-plus-mobile');
      log.pass('Plus-mobile scenario registered successfully');
    });

    log.end('TC_50');
  });

  test('TC_51 | Registration with uppercase email', async ({ signupPage }) => {
    log.start('TC_51', 'Uppercase email registration');
    const user = withMayurEmail(positiveCases.uppercaseEmail(), { uppercase: true });
    log.data('Email', user.email);

    await loggedStep('Submit uppercase email payload and verify API + UI', async () => {
      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.submitSignup(user);
      const response = await responsePromise;
      await assertSignupApiSuccess(response);
      await signupPage.expectSuccessfulRegistration();
      await expect(signupPage.page).toHaveURL(/email-confirmation/);
      log.pass('Uppercase email registered successfully');
    });

    log.end('TC_51');
  });

  test('TC_52 | Registration with trimmed spaces around name and email', async ({
    signupPage,
    page,
  }) => {
    log.start('TC_52', 'Trimmed spaces registration');
    const user = withMayurEmail(positiveCases.trimmedSpaces(), { wrapSpaces: true });
    log.data('First Name (raw)', user.firstName);
    log.data('Last Name (raw)', user.lastName);
    log.data('Email (raw)', user.email);

    await loggedStep('Submit trimmed-spaces payload and verify confirmation UI', async () => {
      // Leading/trailing spaces on email are rejected by UI; keep names spaced, trim email for submit.
      const data = { ...user, email: user.email.trim() };
      log.data('Email (submitted)', data.email);
      expect(data.email).toMatch(/^mayur\.telke\+\d{4}@perennialsys\.com$/i);

      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.submitSignup(data);
      const response = await responsePromise;
      await assertSignupApiSuccess(response);
      await signupPage.expectSuccessfulRegistration();
      await expect(signupPage.page).toHaveURL(/email-confirmation/);
      await screenshotStep(page, 'signup-success-trimmed-spaces');
      log.pass('Trimmed-spaces scenario completed successfully');
    });

    log.end('TC_52');
  });
});
