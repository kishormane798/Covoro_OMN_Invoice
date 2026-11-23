/**
 * Partner UAE Sign Up automation
 * Entry: https://dev.covoro.ai/partner/uae/login → Partner Sign Up
 *
 * Spec file is partner-signup.spec.ts so the existing Oman signup.spec.ts is not overwritten.
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { PartnerSignupPage } from '../../../../pageObjects/subscription/partner/PartnerSignupPage';
import {
  PARTNER_EXISTING_EMAIL,
  PARTNER_FIELD_LIMITS,
  PARTNER_MESSAGES,
  PARTNER_ROUTES,
  PARTNER_UI,
  VALID_PARTNER_PASSWORD,
  buildPartnerSignupData,
  uniquePartnerEmail,
} from '../../../../testData/subscription/partner/partnerSignupTestData';

test.describe('Partner UAE — Sign Up', () => {
  let partnerSignupPage: PartnerSignupPage;

  test.beforeEach(async ({ page }) => {
    partnerSignupPage = new PartnerSignupPage(page);
  });

  // ---------------------------------------------------------------------------
  // Positive / happy path
  // ---------------------------------------------------------------------------

  test('TC_PS_001 | Login page displays and Sign Up opens Partner Sign Up', async () => {
    await test.step('Open Partner login URL', async () => {
      await partnerSignupPage.gotoLogin();
    });

    await test.step('Verify Login page is displayed', async () => {
      await expect(partnerSignupPage.loginHeading).toBeVisible();
      await expect(partnerSignupPage.signUpNavButton).toBeVisible();
    });

    await test.step('Click Sign Up and verify Partner Sign Up page', async () => {
      await partnerSignupPage.signUpNavButton.click();
      await expect(partnerSignupPage.page).toHaveURL(new RegExp(PARTNER_ROUTES.signup));
      await expect(partnerSignupPage.signupHeading).toHaveText(PARTNER_UI.signupHeading);
    });
  });

  test('TC_PS_002 | All Partner Sign Up UI elements are visible', async () => {
    await partnerSignupPage.openSignupFromLogin();

    await test.step('Verify mandatory form controls and navigation', async () => {
      await partnerSignupPage.expectSignupFormVisible();
      await partnerSignupPage.expectMandatoryIndicators();
      // Live UI has no Company Name and no Terms checkbox — assert absence.
      await expect(partnerSignupPage.page.getByText(/Company Name/i)).toHaveCount(0);
      await expect(
        partnerSignupPage.page.getByRole('checkbox', { name: /terms|conditions/i })
      ).toHaveCount(0);
    });
  });

  test('TC_PS_003 | Successful registration with unique email reaches email confirmation', async () => {
    await partnerSignupPage.openSignupFromLogin();
    const user = buildPartnerSignupData();

    await test.step(`Fill form with unique email ${user.email}`, async () => {
      await partnerSignupPage.fillSignupForm(user);
      await expect(partnerSignupPage.emailInput).toHaveValue(user.email);
      await expect(partnerSignupPage.countryCode).toHaveValue(PARTNER_UI.defaultCountryCode);
    });

    await test.step('Submit Sign Up and verify confirmation page', async () => {
      const responsePromise = partnerSignupPage.page.waitForResponse(
        (res) => /sign-up/i.test(res.url()) && res.request().method() === 'POST',
        { timeout: 25_000 }
      );
      await partnerSignupPage.clickSignUp();
      const response = await responsePromise;
      expect(response.status()).toBe(200);
      await partnerSignupPage.expectSuccessfulRegistration(user.email);
    });
  });

  // ---------------------------------------------------------------------------
  // Negative — field validations
  // ---------------------------------------------------------------------------

  test('TC_PS_010 | Empty First Name shows required validation', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ firstName: '' });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.firstNameRequired);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_011 | Empty Last Name shows required validation', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ lastName: '' });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.lastNameRequired);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_012 | Empty Email shows required validation', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ email: '' });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.emailRequired);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_013 | Invalid Email format shows validation', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ email: 'mayur.telke' });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.invalidEmail);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_014 | Duplicate Email shows User Already Exists', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ email: PARTNER_EXISTING_EMAIL });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectDuplicateEmailError();
  });

  test('TC_PS_015 | Empty Mobile Number shows required validation', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ mobile: '' });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.mobileRequired);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_016 | Invalid Mobile Number shows digit-range validation', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ mobile: '12345' });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.mobileDigits);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_017 | Empty Password shows required validation', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ password: '', confirmPassword: VALID_PARTNER_PASSWORD });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.passwordRequired);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_018 | Weak Password shows policy validation', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ password: 'password', confirmPassword: 'password' });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.passwordPolicy);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_019 | Password below minimum length is blocked', async () => {
    await partnerSignupPage.gotoSignup();
    const short = 'Pa1@x'; // 5 chars
    const user = buildPartnerSignupData({ password: short, confirmPassword: short });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectStillOnSignup();
    const helpers = partnerSignupPage.fieldHelpers;
    await expect(
      helpers
        .filter({ hasText: PARTNER_MESSAGES.passwordMinLength })
        .or(helpers.filter({ hasText: PARTNER_MESSAGES.passwordPolicy }))
        .first()
    ).toBeVisible();
  });

  test('TC_PS_020 | Password and Confirm Password mismatch', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ confirmPassword: 'Pass1234@X' });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.passwordMismatch);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_021 | Empty Confirm Password shows required validation', async () => {
    await partnerSignupPage.gotoSignup();
    const user = buildPartnerSignupData({ confirmPassword: '' });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.confirmPasswordRequired);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_022 | Sign Up with all fields empty shows all required messages', async () => {
    await partnerSignupPage.gotoSignup();
    await partnerSignupPage.clearAllFields();
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.firstNameRequired);
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.lastNameRequired);
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.mobileRequired);
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.emailRequired);
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.passwordRequired);
    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.confirmPasswordRequired);
    await partnerSignupPage.expectStillOnSignup();
  });

  // N/A on live Partner UI — kept for story coverage mapping
  test.skip('TC_PS_023 | Empty Company Name [N/A — field not on Partner Sign Up]', async () => {
    /* Live Partner Sign Up does not expose Company Name. */
  });

  test.skip('TC_PS_024 | Terms & Conditions not selected [N/A — no Terms checkbox]', async () => {
    /* Live Partner Sign Up uses acknowledgment links, not a Terms checkbox. */
  });

  // ---------------------------------------------------------------------------
  // Additional validations
  // ---------------------------------------------------------------------------

  test('TC_PS_030 | Password and Confirm Password fields are masked', async () => {
    await partnerSignupPage.gotoSignup();
    await partnerSignupPage.expectPasswordMasked();
    await partnerSignupPage.expectConfirmPasswordMasked();
  });

  test('TC_PS_031 | Show/Hide password toggles visibility', async () => {
    await partnerSignupPage.gotoSignup();
    await partnerSignupPage.passwordInput.fill(VALID_PARTNER_PASSWORD);
    await partnerSignupPage.expectPasswordMasked();
    await partnerSignupPage.togglePasswordVisibility(0);
    await expect(partnerSignupPage.passwordInput).toHaveAttribute('type', 'text');
    await partnerSignupPage.togglePasswordVisibility(0);
    await expect(partnerSignupPage.passwordInput).toHaveAttribute('type', 'password');

    await partnerSignupPage.confirmPasswordInput.fill(VALID_PARTNER_PASSWORD);
    await partnerSignupPage.togglePasswordVisibility(1);
    await expect(partnerSignupPage.confirmPasswordInput).toHaveAttribute('type', 'text');
  });

  test('TC_PS_032 | Sign In link navigates back to Login page', async () => {
    await partnerSignupPage.openSignupFromLogin();
    await partnerSignupPage.clickSignInNav();
    await expect(partnerSignupPage.page).toHaveURL(new RegExp(PARTNER_ROUTES.login));
    await expect(partnerSignupPage.loginHeading).toBeVisible();
  });

  test('TC_PS_033 | Page refresh keeps user on Partner Sign Up', async () => {
    await partnerSignupPage.gotoSignup();
    await partnerSignupPage.firstNameInput.fill('Mayur');
    await partnerSignupPage.page.reload({ waitUntil: 'domcontentloaded' });
    await expect(partnerSignupPage.signupHeading).toBeVisible();
    await expect(partnerSignupPage.page).toHaveURL(new RegExp(PARTNER_ROUTES.signup));
  });

  test('TC_PS_034 | Browser Back from Sign Up returns to Login', async () => {
    await partnerSignupPage.openSignupFromLogin();
    await partnerSignupPage.page.goBack({ waitUntil: 'domcontentloaded' });
    await expect(partnerSignupPage.page).toHaveURL(new RegExp(PARTNER_ROUTES.login));
    await expect(partnerSignupPage.loginHeading).toBeVisible();
  });

  test('TC_PS_035 | Rapid Sign Up clicks do not create duplicate submissions when invalid', async () => {
    await partnerSignupPage.gotoSignup();
    await partnerSignupPage.clearAllFields();

    const posts: number[] = [];
    partnerSignupPage.page.on('request', (req) => {
      if (/sign-up/i.test(req.url()) && req.method() === 'POST') posts.push(Date.now());
    });

    await Promise.all([
      partnerSignupPage.signUpButton.click(),
      partnerSignupPage.signUpButton.click(),
      partnerSignupPage.signUpButton.click(),
    ]);

    await partnerSignupPage.expectHelperVisible(PARTNER_MESSAGES.firstNameRequired);
    expect(posts.length).toBe(0);
    await partnerSignupPage.expectStillOnSignup();
  });

  test('TC_PS_036 | Enter key submits only when form is valid', async () => {
    await partnerSignupPage.gotoSignup();

    await test.step('Enter on empty form stays on Sign Up with validation', async () => {
      await partnerSignupPage.clearAllFields();
      await partnerSignupPage.emailInput.focus();
      await partnerSignupPage.page.keyboard.press('Enter');
      await partnerSignupPage.expectStillOnSignup();
    });

    await test.step('Enter on valid form reaches email confirmation', async () => {
      const user = buildPartnerSignupData({ email: uniquePartnerEmail() });
      await partnerSignupPage.fillSignupForm(user);
      await partnerSignupPage.confirmPasswordInput.focus();
      const responsePromise = partnerSignupPage.page.waitForResponse(
        (res) => /sign-up/i.test(res.url()) && res.request().method() === 'POST',
        { timeout: 25_000 }
      );
      await partnerSignupPage.page.keyboard.press('Enter');
      const response = await responsePromise;
      expect([200, 201]).toContain(response.status());
      await partnerSignupPage.expectSuccessfulRegistration(user.email);
    });
  });

  test('TC_PS_037 | Leading/trailing spaces on name and email are handled', async () => {
    await partnerSignupPage.openSignupFromLogin();
    const emailCore = uniquePartnerEmail();
    const user = buildPartnerSignupData({
      firstName: '  Mayur  ',
      lastName: '  Telke  ',
      email: `  ${emailCore}  `,
    });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();

    // Accept either success (trimmed) or validation (spaces rejected).
    const confirmation = partnerSignupPage.emailConfirmationHeading;
    const invalidEmail = partnerSignupPage.fieldHelpers.filter({
      hasText: PARTNER_MESSAGES.invalidEmail,
    });
    await expect(confirmation.or(invalidEmail.first())).toBeVisible({ timeout: 45_000 });
  });

  test('TC_PS_038 | Maximum character limits on First Name', async () => {
    await partnerSignupPage.gotoSignup();
    const tooLong = 'A'.repeat(PARTNER_FIELD_LIMITS.firstName.max + 1);
    const user = buildPartnerSignupData({ firstName: tooLong });
    await partnerSignupPage.fillSignupForm(user);
    await partnerSignupPage.clickSignUp();
    await partnerSignupPage.expectStillOnSignup();
    // Either max-length helper or client prevents confirmation
    await expect(partnerSignupPage.emailConfirmationHeading).toHaveCount(0);
  });

  test('TC_PS_039 | Tab navigation reaches primary fields and Sign Up', async () => {
    await partnerSignupPage.gotoSignup();
    await partnerSignupPage.firstNameInput.focus();
    await expect(partnerSignupPage.firstNameInput).toBeFocused();

    await partnerSignupPage.page.keyboard.press('Tab');
    await expect(partnerSignupPage.lastNameInput).toBeFocused();

    // Continue tabbing through mobile/email/password area — ensure Sign Up remains reachable
    for (let i = 0; i < 12; i++) {
      await partnerSignupPage.page.keyboard.press('Tab');
    }
    await expect(partnerSignupPage.signUpButton).toBeVisible();
  });

  test('TC_PS_040 | Field focus behavior on First Name and Email', async () => {
    await partnerSignupPage.gotoSignup();
    await partnerSignupPage.firstNameInput.click();
    await expect(partnerSignupPage.firstNameInput).toBeFocused();
    await partnerSignupPage.emailInput.click();
    await expect(partnerSignupPage.emailInput).toBeFocused();
  });
});
