/**
 * Partner UAE Login automation
 * Entry: https://dev.covoro.ai/partner/uae/login
 *
 * File: partner-signin.spec.ts (does not overwrite Oman tests/signin.spec.ts).
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { PartnerSignInPage } from '../../../../pageObjects/subscription/partner/PartnerSignInPage';
import {
  PARTNER_ROUTES,
  PARTNER_SIGNIN_MESSAGES,
  emailWithSpaces,
  incorrectEmail,
  incorrectPassword,
  invalidEmailFormat,
  passwordWithSpaces,
  validPartnerCredentials,
} from '../../../../testData/subscription/partner/partnerSigninTestData';

test.describe('Partner UAE — Sign In', () => {
  let partnerSignInPage: PartnerSignInPage;

  test.beforeEach(async ({ page }) => {
    partnerSignInPage = new PartnerSignInPage(page);
    await partnerSignInPage.gotoLogin();
  });

  // ---------------------------------------------------------------------------
  // Positive
  // ---------------------------------------------------------------------------

  test('TC_PSI_001 | Verify Login page is displayed', async () => {
    await test.step('Assert Sign In heading and credential fields', async () => {
      await partnerSignInPage.expectLoginPageDisplayed();
    });
  });

  test('TC_PSI_002 | Verify all login page UI elements', async () => {
    await test.step('Assert email, password, Sign In, Forgot Password, Sign up, eye toggle', async () => {
      await partnerSignInPage.expectLoginUiElements();
    });
  });

  test('TC_PSI_003 | Login with valid credentials and verify Partner Dashboard', async () => {
    const user = validPartnerCredentials();

    await test.step(`Submit valid login for ${user.email}`, async () => {
      const response = await partnerSignInPage.login(user);
      expect(response.status()).toBe(200);
    });

    await test.step('Verify Partner Dashboard is displayed', async () => {
      await partnerSignInPage.expectPartnerDashboard();
    });
  });

  test('TC_PSI_004 | Verify Logout functionality', async () => {
    const user = validPartnerCredentials();

    await test.step('Login successfully', async () => {
      await partnerSignInPage.login(user);
      await partnerSignInPage.expectPartnerDashboard();
    });

    await test.step('Click Sign Out and land on Partner login', async () => {
      await partnerSignInPage.logout();
      await partnerSignInPage.expectStillOnLogin();
    });
  });

  // ---------------------------------------------------------------------------
  // Negative
  // ---------------------------------------------------------------------------

  test('TC_PSI_010 | Empty Email shows mandatory validation', async () => {
    await partnerSignInPage.loginExpectingClientValidation({
      email: '',
      password: validPartnerCredentials().password,
    });
    await partnerSignInPage.expectEmailRequired();
    await partnerSignInPage.expectStillOnLogin();
  });

  test('TC_PSI_011 | Empty Password shows mandatory validation', async () => {
    await partnerSignInPage.loginExpectingClientValidation({
      email: validPartnerCredentials().email,
      password: '',
    });
    await partnerSignInPage.expectPasswordRequired();
    await partnerSignInPage.expectStillOnLogin();
  });

  test('TC_PSI_012 | Both fields empty shows email and password validations', async () => {
    await partnerSignInPage.loginExpectingClientValidation({ email: '', password: '' });
    await partnerSignInPage.expectEmailRequired();
    await partnerSignInPage.expectPasswordRequired();
    await partnerSignInPage.expectStillOnLogin();
  });

  test('TC_PSI_013 | Invalid Email format validation', async () => {
    await partnerSignInPage.loginExpectingClientValidation({
      email: invalidEmailFormat(),
      password: validPartnerCredentials().password,
    });
    await partnerSignInPage.expectInvalidEmailFormat();
    await partnerSignInPage.expectStillOnLogin();
  });

  test('TC_PSI_014 | Incorrect Email shows invalid credentials', async () => {
    await partnerSignInPage.fillEmail(incorrectEmail());
    await partnerSignInPage.fillPassword(validPartnerCredentials().password);
    await partnerSignInPage.clickSignIn();
    await partnerSignInPage.expectInvalidCredentialsError();
  });

  test('TC_PSI_015 | Incorrect Password shows invalid credentials', async () => {
    await partnerSignInPage.fillEmail(validPartnerCredentials().email);
    await partnerSignInPage.fillPassword(incorrectPassword());
    await partnerSignInPage.clickSignIn();
    await partnerSignInPage.expectInvalidCredentialsError();
  });

  test('TC_PSI_016 | Invalid Email and Password shows invalid credentials', async () => {
    await partnerSignInPage.fillEmail(incorrectEmail());
    await partnerSignInPage.fillPassword(incorrectPassword());
    await partnerSignInPage.clickSignIn();
    await partnerSignInPage.expectInvalidCredentialsError();
  });

  test('TC_PSI_017 | Email with spaces is not accepted', async () => {
    await partnerSignInPage.loginExpectingClientValidation({
      email: emailWithSpaces(),
      password: validPartnerCredentials().password,
    });
    await partnerSignInPage.expectInvalidEmailFormat();
    await partnerSignInPage.expectStillOnLogin();
  });

  test('TC_PSI_018 | Password with spaces is rejected', async () => {
    await partnerSignInPage.fillEmail(validPartnerCredentials().email);
    await partnerSignInPage.fillPassword(passwordWithSpaces());
    await partnerSignInPage.clickSignIn();
    await partnerSignInPage.expectInvalidCredentialsError();
  });

  // ---------------------------------------------------------------------------
  // Validations / navigation / session
  // ---------------------------------------------------------------------------

  test('TC_PSI_030 | Email mandatory validation message is exact', async () => {
    await partnerSignInPage.clearCredentials();
    await partnerSignInPage.clickSignIn();
    await expect(
      partnerSignInPage.fieldHelpers.filter({ hasText: PARTNER_SIGNIN_MESSAGES.emailRequired })
    ).toBeVisible();
  });

  test('TC_PSI_031 | Password mandatory validation message is exact', async () => {
    await partnerSignInPage.fillEmail(validPartnerCredentials().email);
    await partnerSignInPage.fillPassword('');
    await partnerSignInPage.clickSignIn();
    await expect(
      partnerSignInPage.fieldHelpers.filter({ hasText: PARTNER_SIGNIN_MESSAGES.passwordRequired })
    ).toBeVisible();
  });

  test('TC_PSI_032 | Password field is masked', async () => {
    await partnerSignInPage.fillPassword(validPartnerCredentials().password);
    await partnerSignInPage.expectPasswordMasked();
  });

  test('TC_PSI_033 | Show/Hide password functionality', async () => {
    await partnerSignInPage.fillPassword(validPartnerCredentials().password);
    await partnerSignInPage.expectPasswordMasked();
    await partnerSignInPage.togglePasswordVisibility();
    await partnerSignInPage.expectPasswordVisible();
    await partnerSignInPage.togglePasswordVisibility();
    await partnerSignInPage.expectPasswordMasked();
  });

  test('TC_PSI_034 | Forgot Password navigation opens popup', async () => {
    await partnerSignInPage.openForgotPassword();
    const modal = partnerSignInPage.page.getByTestId('modalBody');
    await expect(modal.getByRole('button', { name: 'Cancel' })).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Submit' })).toBeVisible();
    await partnerSignInPage.expectStillOnLogin();
  });

  test('TC_PSI_035 | Sign Up navigation opens Partner Sign Up', async () => {
    await partnerSignInPage.openSignUp();
    await expect(partnerSignInPage.page).toHaveURL(new RegExp(PARTNER_ROUTES.signup));
    await expect(
      partnerSignInPage.page.getByRole('heading', { name: 'Partner Sign Up', level: 4 })
    ).toBeVisible();
  });

  test('TC_PSI_036 | Browser Refresh keeps Login page', async () => {
    await partnerSignInPage.fillEmail(validPartnerCredentials().email);
    await partnerSignInPage.page.reload({ waitUntil: 'domcontentloaded' });
    await partnerSignInPage.expectLoginPageDisplayed();
  });

  test('TC_PSI_037 | Browser Back from Sign Up returns to Login', async () => {
    await partnerSignInPage.openSignUp();
    await partnerSignInPage.page.goBack({ waitUntil: 'domcontentloaded' });
    await partnerSignInPage.expectStillOnLogin();
  });

  test('TC_PSI_038 | Enter key submits login when credentials are valid', async () => {
    const user = validPartnerCredentials();
    await partnerSignInPage.fillEmail(user.email);
    await partnerSignInPage.fillPassword(user.password);
    await partnerSignInPage.passwordInput.focus();
    const responsePromise = partnerSignInPage.page.waitForResponse(
      (res) => /users\/login/i.test(res.url()) && res.request().method() === 'POST',
      { timeout: 25_000 }
    );
    await partnerSignInPage.page.keyboard.press('Enter');
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    await partnerSignInPage.expectPartnerDashboard();
  });

  test('TC_PSI_039 | Session validation — refresh keeps Partner Dashboard', async () => {
    await partnerSignInPage.login(validPartnerCredentials());
    await partnerSignInPage.expectPartnerDashboard();
    await partnerSignInPage.page.reload({ waitUntil: 'domcontentloaded' });
    await partnerSignInPage.expectPartnerDashboard();
  });

  test('TC_PSI_040 | Protected URL validation after logout', async () => {
    await partnerSignInPage.login(validPartnerCredentials());
    await partnerSignInPage.expectPartnerDashboard();
    await partnerSignInPage.logout();
    await partnerSignInPage.expectProtectedDashboardRequiresLogin();
  });
});
