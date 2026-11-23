/**
 * TC_23 – TC_45
 * Sign Up — Field validations & negative scenarios
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { allMandatoryBlank, buildSignupData, invalidCases } from '../../../../utils/subscription/testData';
import { EMAIL_CONFIRMATION, VALIDATION_MESSAGES } from '../../../../utils/subscription/constants';
import { log, loggedStep } from '../../../../utils/subscription/logger';
import type { SignupPage } from '../../../../pageObjects/subscription/user/SignupPage';
import type { Locator } from '@playwright/test';

test.describe('Oman Sign Up — Field Validations (TC_23 to TC_45)', () => {
  test.beforeEach(async ({ signupPage }) => {
    await signupPage.goto();
  });

  async function submitExpectingClientOrServerBlock(signupPage: SignupPage): Promise<void> {
    const responsePromise = signupPage.tryWaitForSignupResponse(5000);
    await signupPage.clickSignUp();
    const response = await responsePromise;
    if (response) {
      log.info(`API status = ${response.status()}`);
      expect(response.status()).toBeGreaterThanOrEqual(400);
    } else {
      log.info('No signup API call (client-side validation blocked submit)');
    }
  }

  async function assertStayOnSignup(signupPage: SignupPage): Promise<void> {
    await signupPage.expectSignupUrl();
    await expect(
      signupPage.page.getByRole('heading', {
        name: EMAIL_CONFIRMATION.heading,
        exact: true,
      })
    ).toHaveCount(0);
  }

  async function assertMandatoryBlank(
    signupPage: SignupPage,
    tcId: string,
    title: string,
    blankField: 'firstName' | 'lastName' | 'mobile' | 'email' | 'password' | 'confirmPassword',
    fieldLocator: Locator,
    expectedMessage: string
  ): Promise<void> {
    log.start(tcId, title);
    const overrides =
      blankField === 'password'
        ? { password: '', confirmPassword: 'Pass123@' }
        : { [blankField]: '' };
    const user = buildSignupData(overrides);
    log.data('Blank field', blankField);
    log.data('Expected message', expectedMessage);

    await loggedStep(`Fill valid data except blank ${blankField}, then submit`, async () => {
      await signupPage.fillSignupForm(user);
      await expect(fieldLocator).toHaveValue('');
      await submitExpectingClientOrServerBlock(signupPage);
    });

    await loggedStep(`Verify exact required message for ${blankField}`, async () => {
      await signupPage.expectExactFieldValidation(fieldLocator, expectedMessage);
      await signupPage.expectSignupUrl();
      log.pass(`Required message shown: ${expectedMessage}`);
    });

    log.end(tcId);
  }

  test('TC_23 | All mandatory fields blank shows all required messages', async ({ signupPage }) => {
    log.start('TC_23', 'All mandatory fields blank');

    await loggedStep('Fill all fields blank and submit', async () => {
      await signupPage.fillSignupForm(allMandatoryBlank);
      await expect(signupPage.signUpButton).toBeVisible();
      await submitExpectingClientOrServerBlock(signupPage);
    });

    await loggedStep('Assert all required helper texts are visible', async () => {
      await signupPage.expectRequiredFieldMessages();
      await expect(signupPage.firstNameInput).toBeVisible();
      await expect(signupPage.lastNameInput).toBeVisible();
      await expect(signupPage.mobileInput).toBeVisible();
      await expect(signupPage.emailInput).toBeVisible();
      await expect(signupPage.passwordInput).toBeVisible();
      await expect(signupPage.confirmPasswordInput).toBeVisible();
      log.pass('All mandatory validation messages are visible');
    });

    await loggedStep('Assert email-confirmation UI is NOT shown', async () => {
      await assertStayOnSignup(signupPage);
      log.pass('User remains on signup page');
    });

    log.end('TC_23');
  });

  test('TC_24 | Mandatory: First Name blank shows exact required message', async ({
    signupPage,
  }) => {
    await assertMandatoryBlank(
      signupPage,
      'TC_24',
      'First Name blank',
      'firstName',
      signupPage.firstNameInput,
      VALIDATION_MESSAGES.firstNameRequired
    );
  });

  test('TC_25 | Mandatory: Last Name blank shows exact required message', async ({
    signupPage,
  }) => {
    await assertMandatoryBlank(
      signupPage,
      'TC_25',
      'Last Name blank',
      'lastName',
      signupPage.lastNameInput,
      VALIDATION_MESSAGES.lastNameRequired
    );
  });

  test('TC_26 | Mandatory: Mobile blank shows exact required message', async ({ signupPage }) => {
    await assertMandatoryBlank(
      signupPage,
      'TC_26',
      'Mobile blank',
      'mobile',
      signupPage.mobileInput,
      VALIDATION_MESSAGES.mobileRequired
    );
  });

  test('TC_27 | Mandatory: Email blank shows exact required message', async ({ signupPage }) => {
    await assertMandatoryBlank(
      signupPage,
      'TC_27',
      'Email blank',
      'email',
      signupPage.emailInput,
      VALIDATION_MESSAGES.emailRequired
    );
  });

  test('TC_28 | Mandatory: Password blank shows exact required message', async ({ signupPage }) => {
    await assertMandatoryBlank(
      signupPage,
      'TC_28',
      'Password blank',
      'password',
      signupPage.passwordInput,
      VALIDATION_MESSAGES.passwordRequired
    );
  });

  test('TC_29 | Mandatory: Confirm Password blank shows exact required message', async ({
    signupPage,
  }) => {
    await assertMandatoryBlank(
      signupPage,
      'TC_29',
      'Confirm Password blank',
      'confirmPassword',
      signupPage.confirmPasswordInput,
      VALIDATION_MESSAGES.confirmPasswordRequired
    );
  });

  test.describe('Negative invalid inputs (TC_30 to TC_45)', () => {
    for (const scenario of invalidCases) {
      test(`${scenario.id} | Negative: ${scenario.name}`, async ({ signupPage }) => {
        log.start(scenario.id, `Negative — ${scenario.name}`);
        const user = buildSignupData(scenario.overrides);
        log.data('Invalid field', scenario.expectedField);
        log.data('Expected message', scenario.expectedMessage);
        log.data('Overrides', scenario.overrides);

        const fieldMap = {
          firstName: signupPage.firstNameInput,
          lastName: signupPage.lastNameInput,
          mobile: signupPage.mobileInput,
          email: signupPage.emailInput,
          password: signupPage.passwordInput,
          confirmPassword: signupPage.confirmPasswordInput,
        } as const;

        await loggedStep('Fill form with invalid value for target field', async () => {
          await signupPage.fillSignupForm(user);
          await expect(signupPage.signUpButton).toBeEnabled();
        });

        await loggedStep('Submit and verify exact field validation', async () => {
          await submitExpectingClientOrServerBlock(signupPage);
          const fieldLocator = fieldMap[scenario.expectedField];
          await signupPage.expectExactFieldValidation(fieldLocator, scenario.expectedMessage);
          log.pass(`Exact message shown for ${scenario.expectedField}`);
        });

        await loggedStep('Assert user remains on signup page', async () => {
          await assertStayOnSignup(signupPage);
          log.pass('Submission blocked; confirmation page not shown');
        });

        log.end(scenario.id);
      });
    }
  });
});
