/**
 * TC_22
 * Sign Up — UI verification + full user flow
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { APP } from '../../../../utils/subscription/constants';
import { highlightElement, screenshotStep } from '../../../../utils/subscription/uiDemo';
import { positiveCases } from '../../../../utils/subscription/testData';
import { log, loggedStep } from '../../../../utils/subscription/logger';

test.describe('Oman Sign Up — UI Verification (TC_22)', () => {
  test.beforeEach(async ({ signupPage, page }) => {
    await signupPage.goto();
    await screenshotStep(page, 'signup-ui-page-loaded');
  });

  test('TC_22 | UI elements are present and user can complete signup successfully', async ({
    signupPage,
    page,
  }) => {
    log.start('TC_22', 'UI verification + successful signup flow');
    const user = positiveCases.successfulRegistration();
    log.data('Email', user.email);

    await loggedStep('Verify title, URL, heading, and logo', async () => {
      await signupPage.expectPageTitle();
      await expect(signupPage.page).toHaveTitle(APP.pageTitleSignup);
      await signupPage.expectSignupUrl();
      await highlightElement(signupPage.heading);
      await signupPage.expectHeadingVisible();
      await highlightElement(signupPage.logo);
      await signupPage.expectLogoVisible();
      log.pass('Page title, URL, heading, and logo are correct');
    });

    await loggedStep('Verify labels, mandatory markers, and inputs', async () => {
      await signupPage.expectAllLabelsVisible();
      await signupPage.expectMandatoryMarkers();
      await expect(signupPage.firstNameInput).toBeVisible();
      await expect(signupPage.lastNameInput).toBeVisible();
      await expect(signupPage.mobileInput).toBeVisible();
      await expect(signupPage.emailInput).toBeVisible();
      await expect(signupPage.passwordInput).toBeVisible();
      await expect(signupPage.confirmPasswordInput).toBeVisible();
      await signupPage.expectSignUpButtonEnabled();
      log.pass('All form fields and Sign Up button are visible/enabled');
    });

    await loggedStep('Verify password eye icons, strength labels, and alignment', async () => {
      await signupPage.expectPasswordEyeIcons();
      await signupPage.expectPasswordRulesVisible();
      await signupPage.expectFieldAlignment();
      log.pass('Password helpers and field alignment look correct');
    });

    await loggedStep('Verify footer/legal links', async () => {
      await expect(signupPage.signInLink).toBeVisible();
      await expect(signupPage.termsLink).toBeVisible();
      await expect(signupPage.privacyLink).toBeVisible();
      await expect(signupPage.disclaimerLink).toBeVisible();
      log.pass('Sign In and legal links are visible');
    });

    await loggedStep('Fill form, submit, and verify confirmation UI', async () => {
      await signupPage.fillSignupForm(user);
      await expect(signupPage.firstNameInput).toHaveValue(user.firstName);
      await expect(signupPage.lastNameInput).toHaveValue(user.lastName);
      await expect(signupPage.mobileInput).toHaveValue(user.mobile);
      await expect(signupPage.signUpButton).toBeEnabled();

      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.clickSignUp();
      const response = await responsePromise;
      log.info(`API status = ${response.status()}`);
      expect([200, 201, 202]).toContain(response.status());

      await signupPage.expectSuccessfulRegistration();
      await expect(signupPage.page).toHaveURL(/email-confirmation/);
      await screenshotStep(page, 'signup-ui-success');
      log.pass('Signup completed and confirmation page is shown');
    });

    log.end('TC_22');
  });
});
