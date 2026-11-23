/**
 * TC_04 – TC_17
 * Sign Up — Boundary testing for name, mobile, and password lengths
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { boundaryCases, buildSignupData, type BoundaryCase } from '../../../../utils/subscription/testData';
import { EMAIL_CONFIRMATION, VALIDATION_MESSAGES } from '../../../../utils/subscription/constants';
import { log, loggedStep } from '../../../../utils/subscription/logger';
import type { SignupPage } from '../../../../pageObjects/subscription/user/SignupPage';
import type { Locator } from '@playwright/test';

test.describe('Oman Sign Up — Boundary Testing (TC_04 to TC_17)', () => {
  test.beforeEach(async ({ signupPage }) => {
    await signupPage.goto();
  });

  async function runBoundaryCase(options: {
    caseItem: BoundaryCase;
    signupPage: SignupPage;
    buildUser: () => ReturnType<typeof buildSignupData>;
    fieldLocator: Locator;
    defaultInvalidMessage: string;
  }): Promise<void> {
    const { caseItem, signupPage, buildUser, fieldLocator, defaultInvalidMessage } = options;
    const user = buildUser();

    log.start(caseItem.id, caseItem.name);
    log.data('Expect valid', caseItem.expectValid);
    log.data('Value length', caseItem.value.length);

    await loggedStep('Submit boundary payload', async () => {
      if (caseItem.expectValid) {
        const responsePromise = signupPage.waitForSignupResponse();
        await signupPage.submitSignup(user);
        const response = await responsePromise;
        log.info(`API status = ${response.status()}`);
        expect([200, 201, 202]).toContain(response.status());
      } else {
        const responsePromise = signupPage.tryWaitForSignupResponse(5000);
        await signupPage.submitSignup(user);
        const response = await responsePromise;
        if (response) {
          log.info(`API status = ${response.status()}`);
          expect(response.status()).toBeGreaterThanOrEqual(400);
        } else {
          log.info('No signup API call (client-side validation blocked submit)');
        }
      }
    });

    if (caseItem.expectValid) {
      await loggedStep('Verify email confirmation UI', async () => {
        await signupPage.expectSuccessfulRegistration();
        await expect(signupPage.page).toHaveURL(/email-confirmation/);
        log.pass('Registration succeeded for valid boundary value');
      });
    } else {
      await loggedStep('Verify exact validation and stay on signup page', async () => {
        const message = caseItem.expectedMessage ?? defaultInvalidMessage;
        log.data('Expected message', message);
        await signupPage.expectExactFieldValidation(fieldLocator, message);
        await signupPage.expectSignupUrl();
        await expect(
          signupPage.page.getByRole('heading', {
            name: EMAIL_CONFIRMATION.heading,
            exact: true,
          })
        ).toHaveCount(0);
        log.pass('Invalid boundary blocked with exact message');
      });
    }

    log.end(caseItem.id);
  }

  for (const caseItem of boundaryCases.firstName) {
    test(`${caseItem.id} | ${caseItem.name}`, async ({ signupPage }) => {
      await runBoundaryCase({
        caseItem,
        signupPage,
        buildUser: () => buildSignupData({ firstName: caseItem.value }),
        fieldLocator: signupPage.firstNameInput,
        defaultInvalidMessage: VALIDATION_MESSAGES.maxLength64,
      });
    });
  }

  for (const caseItem of boundaryCases.lastName) {
    test(`${caseItem.id} | ${caseItem.name}`, async ({ signupPage }) => {
      await runBoundaryCase({
        caseItem,
        signupPage,
        buildUser: () => buildSignupData({ lastName: caseItem.value }),
        fieldLocator: signupPage.lastNameInput,
        defaultInvalidMessage: VALIDATION_MESSAGES.maxLength64,
      });
    });
  }

  for (const caseItem of boundaryCases.mobile) {
    test(`${caseItem.id} | ${caseItem.name}`, async ({ signupPage }) => {
      await runBoundaryCase({
        caseItem,
        signupPage,
        buildUser: () => buildSignupData({ mobile: caseItem.value }),
        fieldLocator: signupPage.mobileInput,
        defaultInvalidMessage: VALIDATION_MESSAGES.mobileDigits,
      });
    });
  }

  for (const caseItem of boundaryCases.password) {
    test(`${caseItem.id} | ${caseItem.name}`, async ({ signupPage }) => {
      await runBoundaryCase({
        caseItem,
        signupPage,
        buildUser: () =>
          buildSignupData({
            password: caseItem.value,
            confirmPassword: caseItem.value,
          }),
        fieldLocator: signupPage.passwordInput,
        defaultInvalidMessage: VALIDATION_MESSAGES.passwordPolicy,
      });
    });
  }
});
