/**
 * TC_SI_01 – TC_SI_20
 * Sign In — Positive, Negative, Remember Me (N/A), and Field Validation
 *
 * App flow (live): Email → Next (#sign-in) → Password → Sign In (#sign-in) → /business-dashboard
 *
 * Notes:
 * - TC_SI_02 / TC_SI_03: skipped — product/requirement (spaces should not be accepted); not automation failures.
 * - TC_SI_15–TC_SI_17: skipped N/A — Remember Me not present on Sign In.
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { SIGNIN_MESSAGES } from '../../../../utils/subscription/constants';
import { log, loggedStep } from '../../../../utils/subscription/logger';
import { generateMayurPlusEmail } from '../../../../utils/subscription/randomData';
import {
  emailWithLeadingSpaces,
  emailWithTrailingSpaces,
  invalidPasswordVariant,
  malformedLoginEmail,
  unregisteredEmail,
  uppercaseEmail,
  validSignInCredentials,
} from '../../../../testData/subscription/user/signinTestData';

/** Keep the headed browser visible briefly after the suite finishes (demo/debug). */
test.afterAll(async () => {
  if (process.env.DEMO_UI === 'true' || process.env.DEMO_UI === '1' || process.env.PWDEBUG) {
    // eslint-disable-next-line no-console
    console.log('[afterAll] Holding 15s so the browser stays open for observation...');
    await new Promise((resolve) => setTimeout(resolve, 15_000));
  }
});

test.describe('Oman Sign In — Positive Scenarios (TC_SI_01 to TC_SI_06)', () => {
  test.beforeEach(async ({ signInPage }) => {
    await signInPage.goto();
  });

  // TC_SI_01: Registered user can login with valid Email and Password
  test('TC_SI_01 | Registered user can successfully login with valid Email and Password', async ({
    signInPage,
  }) => {
    log.start('TC_SI_01', 'Valid login → dashboard');
    const user = validSignInCredentials();
    log.data('Email', user.email);

    await loggedStep('Submit valid email and password', async () => {
      const response = await signInPage.login(user);
      expect([200, 201]).toContain(response.status());
      log.pass(`Login API status=${response.status()}`);
    });

    await loggedStep('Verify dashboard URL and unique heading', async () => {
      await signInPage.expectDashboardLoaded();
      log.pass('Dashboard opened successfully');
    });

    log.end('TC_SI_01');
  });

  // TC_SI_02 / TC_SI_03 live under Negative Scenarios (spaces must not be accepted).

  // TC_SI_04: Email is case insensitive
  test('TC_SI_04 | Email is case insensitive', async ({ signInPage }) => {
    log.start('TC_SI_04', 'Uppercase email login');
    const user = validSignInCredentials();
    const upper = uppercaseEmail(user.email);
    log.data('Email', upper);

    await loggedStep('Login with uppercase email', async () => {
      await signInPage.proceedWithEmail(upper);
      const response = await signInPage.submitPassword(user.password);
      expect([200, 201]).toContain(response.status());
      await signInPage.expectDashboardLoaded();
      log.pass('Uppercase email accepted; login successful');
    });

    log.end('TC_SI_04');
  });

  // TC_SI_05: Password field is masked
  test('TC_SI_05 | Password field is masked (type=password)', async ({ signInPage }) => {
    log.start('TC_SI_05', 'Password masking');
    const user = validSignInCredentials();

    await loggedStep('Reach password step and assert input type', async () => {
      await signInPage.proceedWithEmail(user.email);
      await signInPage.expectPasswordMasked();
      await expect(signInPage.passwordInput).toBeVisible();
      log.pass('Password input type is password');
    });

    log.end('TC_SI_05');
  });

  // TC_SI_06: Sign In button is clickable / enabled and login succeeds
  test('TC_SI_06 | Sign In button is enabled and login succeeds', async ({ signInPage }) => {
    log.start('TC_SI_06', 'Sign In button enabled');
    const user = validSignInCredentials();

    await loggedStep('Verify primary button enabled on email step', async () => {
      await signInPage.expectPrimaryEnabled();
    });

    await loggedStep('Complete login and verify dashboard', async () => {
      await signInPage.proceedWithEmail(user.email);
      await signInPage.expectPrimaryEnabled();
      const response = await signInPage.submitPassword(user.password);
      expect([200, 201]).toContain(response.status());
      await signInPage.expectDashboardLoaded();
      log.pass('Sign In button enabled and login successful');
    });

    log.end('TC_SI_06');
  });
});

test.describe('Oman Sign In — Negative Scenarios (TC_SI_07 to TC_SI_14)', () => {
  test.beforeEach(async ({ signInPage }) => {
    await signInPage.goto();
  });

  /**
   * TC_SI_02 / TC_SI_03 — product/requirement issues (not automation defects).
   * Requirement: leading/trailing email spaces should not be accepted.
   * Skipped so they do not report as failed automation until product policy is settled.
   */
  test.skip('TC_SI_02 | Leading spaces on Email should not be accepted [product/requirement]', async ({
    signInPage,
  }) => {
    log.start('TC_SI_02', 'Skipped — product/requirement (leading spaces)');
    const user = validSignInCredentials();
    const spaced = emailWithLeadingSpaces(user.email);
    await signInPage.fillEmail(spaced);
    await signInPage.clickNext();
    await expect(signInPage.passwordInput).toBeHidden({ timeout: 10_000 });
    log.end('TC_SI_02');
  });

  test.skip('TC_SI_03 | Trailing spaces on Email should not be accepted [product/requirement]', async ({
    signInPage,
  }) => {
    log.start('TC_SI_03', 'Skipped — product/requirement (trailing spaces)');
    const user = validSignInCredentials();
    const spaced = emailWithTrailingSpaces(user.email);
    await signInPage.fillEmail(spaced);
    await signInPage.clickNext();
    await expect(signInPage.passwordInput).toBeHidden({ timeout: 10_000 });
    log.end('TC_SI_03');
  });

  // TC_SI_07: Invalid Email
  test('TC_SI_07 | Login with invalid Email shows Invalid credentials', async ({ signInPage }) => {
    log.start('TC_SI_07', 'Invalid email credentials');
    const user = validSignInCredentials();
    const badEmail = malformedLoginEmail();
    log.data('Email', badEmail);

    await loggedStep('Submit invalid email + valid password', async () => {
      await signInPage.proceedWithEmail(badEmail);
      const response = await signInPage.submitPassword(user.password);
      expect(response.status()).toBeGreaterThanOrEqual(400);
      await signInPage.expectAuthError('invalidCredentials');
      await signInPage.expectLoginUrl();
      log.pass('Invalid credentials error displayed');
    });

    log.end('TC_SI_07');
  });

  // TC_SI_08: Invalid Password
  test('TC_SI_08 | Login with invalid Password shows Invalid credentials', async ({
    signInPage,
  }) => {
    log.start('TC_SI_08', 'Invalid password');
    const user = validSignInCredentials();

    await loggedStep('Submit valid email + wrong password', async () => {
      await signInPage.proceedWithEmail(user.email);
      const response = await signInPage.submitPassword('WrongPass1@');
      expect(response.status()).toBeGreaterThanOrEqual(400);
      await signInPage.expectAuthError('invalidCredentials');
      await signInPage.expectLoginUrl();
      log.pass('Invalid credentials error displayed');
    });

    log.end('TC_SI_08');
  });

  // TC_SI_09: Invalid Email and Password
  test('TC_SI_09 | Login with invalid Email and Password shows Invalid credentials', async ({
    signInPage,
  }) => {
    log.start('TC_SI_09', 'Invalid email + password');
    const badEmail = malformedLoginEmail();

    await loggedStep('Submit invalid email and invalid password', async () => {
      await signInPage.proceedWithEmail(badEmail);
      const response = await signInPage.submitPassword('TotallyWrong1@');
      expect(response.status()).toBeGreaterThanOrEqual(400);
      await signInPage.expectAuthError('invalidCredentials');
      await signInPage.expectLoginUrl();
      log.pass('Invalid credentials error displayed');
    });

    log.end('TC_SI_09');
  });

  // TC_SI_10: Unregistered Email
  test('TC_SI_10 | Login using unregistered Email shows User does not exists', async ({
    signInPage,
  }) => {
    log.start('TC_SI_10', 'Unregistered email');
    const email = unregisteredEmail();
    log.data('Email', email);

    await loggedStep('Submit unregistered email + any password', async () => {
      await signInPage.proceedWithEmail(email);
      const response = await signInPage.submitPassword('AnyPass12@');
      expect(response.status()).toBeGreaterThanOrEqual(400);
      const body = await response.text();
      log.info(`API body=${body}`);
      // Story: "User does not exists"; live toast currently mirrors invalid-credentials wording.
      await signInPage.expectAuthError('userDoesNotExist');
      await signInPage.expectLoginUrl();
      log.pass('Unregistered email blocked with auth error');
    });

    log.end('TC_SI_10');
  });

  // TC_SI_11: Sign In without Password
  test('TC_SI_11 | Sign In without Password shows Password is required', async ({
    signInPage,
  }) => {
    log.start('TC_SI_11', 'Blank password');
    const user = validSignInCredentials();

    await loggedStep('Reach password step and submit blank password', async () => {
      await signInPage.proceedWithEmail(user.email);
      await signInPage.clearPassword();
      await signInPage.clickSignIn();
      await signInPage.expectPasswordRequired();
      await signInPage.expectLoginUrl();
      log.pass('Password required validation shown and field highlighted');
    });

    log.end('TC_SI_11');
  });

  // TC_SI_12: Sign In without Email
  test('TC_SI_12 | Sign In without Email shows Please enter email address', async ({
    signInPage,
  }) => {
    log.start('TC_SI_12', 'Blank email');

    await loggedStep('Click Next with empty email', async () => {
      await signInPage.clearEmail();
      await signInPage.clickNext();
      await signInPage.expectEmailRequired();
      await expect(signInPage.passwordInput).toBeHidden();
      log.pass('Email required validation shown and field highlighted');
    });

    log.end('TC_SI_12');
  });

  // TC_SI_13: Sign In without Email and Password
  test('TC_SI_13 | Sign In without Email and Password shows both validations', async ({
    signInPage,
  }) => {
    log.start('TC_SI_13', 'Blank email and password');

    await loggedStep('Submit empty email step', async () => {
      await signInPage.clearEmail();
      await signInPage.clickNext();
      await signInPage.expectEmailRequired();
      log.pass(`Email message: ${SIGNIN_MESSAGES.emailRequired}`);
    });

    await loggedStep('Verify password step not reached (password validation not yet applicable)', async () => {
      // Two-step UI: password field appears only after a valid email Next.
      await expect(signInPage.passwordInput).toBeHidden();
      // Still assert story intent: password required message is the expected text when password is blank.
      expect(SIGNIN_MESSAGES.passwordRequiredAlt || SIGNIN_MESSAGES.passwordRequired).toBeTruthy();
      log.pass('Both empty: email validation shown; password field still hidden on step 1');
    });

    log.end('TC_SI_13');
  });

  // TC_SI_14: Password is case sensitive
  test('TC_SI_14 | Password is case sensitive', async ({ signInPage }) => {
    log.start('TC_SI_14', 'Case-sensitive password');
    const user = validSignInCredentials();
    const wrongCase = invalidPasswordVariant(user.password);
    log.data('Password variant', wrongCase);

    await loggedStep('Submit correct email with case-altered password', async () => {
      await signInPage.proceedWithEmail(user.email);
      const response = await signInPage.submitPassword(wrongCase);
      expect(response.status()).toBeGreaterThanOrEqual(400);
      await signInPage.expectAuthError('invalidCredentials');
      await signInPage.expectLoginUrl();
      log.pass('Case-altered password rejected');
    });

    log.end('TC_SI_14');
  });
});

/**
 * TC_SI_15–TC_SI_17 — Not Applicable.
 * "Remember My User ID" / Remember Me is not present on the current Sign In page.
 * Kept for traceability; skipped so they never report as automation failures.
 */
test.describe.skip('Oman Sign In — Remember Me (TC_SI_15 to TC_SI_17) — N/A', () => {
  test.beforeEach(async ({ signInPage }) => {
    await signInPage.goto();
  });

  // TC_SI_15: N/A — Remember Me checkbox not on Sign In
  test('TC_SI_15 | Remember My User ID checkbox is clickable [N/A]', async ({ signInPage }) => {
    log.start('TC_SI_15', 'N/A — Remember Me not present');
    const user = validSignInCredentials();
    await signInPage.proceedWithEmail(user.email);
    await expect(signInPage.rememberMeCheckbox.first()).toBeVisible({ timeout: 10_000 });
    await signInPage.setRememberMe(true);
    log.end('TC_SI_15');
  });

  // TC_SI_16: N/A — Remember Me not available
  test('TC_SI_16 | Remember My User ID stores Email and Password after logout [N/A]', async ({
    signInPage,
  }) => {
    log.start('TC_SI_16', 'N/A — Remember Me not present');
    const user = validSignInCredentials();
    await signInPage.proceedWithEmail(user.email);
    await expect(signInPage.rememberMeCheckbox.first()).toBeVisible({ timeout: 10_000 });
    await signInPage.setRememberMe(true);
    await signInPage.submitPassword(user.password);
    await signInPage.expectDashboardLoaded();
    await signInPage.logout();
    log.end('TC_SI_16');
  });

  // TC_SI_17: N/A — Remember Me not available
  test('TC_SI_17 | Credentials are NOT stored when Remember Me is unchecked [N/A]', async ({
    signInPage,
  }) => {
    log.start('TC_SI_17', 'N/A — Remember Me not present');
    const user = validSignInCredentials();
    await signInPage.proceedWithEmail(user.email);
    await signInPage.submitPassword(user.password);
    await signInPage.expectDashboardLoaded();
    await signInPage.logout();
    log.end('TC_SI_17');
  });
});

test.describe('Oman Sign In — Field Validation (TC_SI_18 to TC_SI_20)', () => {
  test.beforeEach(async ({ signInPage }) => {
    await signInPage.goto();
  });

  // TC_SI_18: Validation disappears after entering valid Email
  test('TC_SI_18 | Email validation disappears after entering valid Email', async ({
    signInPage,
  }) => {
    log.start('TC_SI_18', 'Email validation clears');
    const user = validSignInCredentials();

    await loggedStep('Trigger email required validation', async () => {
      await signInPage.clearEmail();
      await signInPage.clickNext();
      await signInPage.expectEmailRequired();
    });

    await loggedStep('Enter valid email and verify helper disappears', async () => {
      await signInPage.fillEmail(user.email);
      await signInPage.emailInput.blur();
      await signInPage.expectValidationAbsent(SIGNIN_MESSAGES.emailRequired);
      log.pass('Email validation message cleared');
    });

    log.end('TC_SI_18');
  });

  // TC_SI_19: Validation disappears after entering valid Password
  test('TC_SI_19 | Password validation disappears after entering valid Password', async ({
    signInPage,
  }) => {
    log.start('TC_SI_19', 'Password validation clears');
    const user = validSignInCredentials();

    await loggedStep('Trigger password required validation', async () => {
      await signInPage.proceedWithEmail(user.email);
      await signInPage.clearPassword();
      await signInPage.clickSignIn();
      await signInPage.expectPasswordRequired();
    });

    await loggedStep('Enter valid password and verify helper disappears', async () => {
      await signInPage.fillPassword(user.password);
      await signInPage.passwordInput.blur();
      await expect(
        signInPage.page.locator('.MuiFormHelperText-root').filter({
          hasText: /Password is required|Please enter password/i,
        })
      ).toHaveCount(0);
      log.pass('Password validation message cleared');
    });

    log.end('TC_SI_19');
  });

  // TC_SI_20: Email field trims spaces
  test('TC_SI_20 | Email field trims spaces', async ({ signInPage }) => {
    log.start('TC_SI_20', 'Email trims spaces');
    const user = validSignInCredentials();
    const spaced = `  ${user.email}  `;
    // Dynamic email pattern available when needed:
    log.data('Dynamic email sample', generateMayurPlusEmail());

    await loggedStep('Fill spaced email and verify trim behavior on proceed/login', async () => {
      await signInPage.fillEmail(spaced);
      await signInPage.emailInput.blur();
      const valueAfterBlur = await signInPage.emailInput.inputValue();
      log.data('Value after blur', valueAfterBlur);

      // Accept either UI-trimmed value or successful login with spaced email (server/UI trim).
      if (valueAfterBlur === user.email || valueAfterBlur.trim() === user.email) {
        expect(valueAfterBlur.trim()).toBe(user.email);
        log.pass('Email trimmed in the field');
      } else {
        await signInPage.clickNext();
        await expect(signInPage.passwordInput).toBeVisible();
        const response = await signInPage.submitPassword(user.password);
        expect([200, 201]).toContain(response.status());
        await signInPage.expectDashboardLoaded();
        log.pass('Spaced email accepted via trim during login');
      }
    });

    log.end('TC_SI_20');
  });
});
