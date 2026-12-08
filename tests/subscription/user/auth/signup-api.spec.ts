/**
 * TC_01 – TC_03
 * Sign Up — API interception & response verification
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { positiveCases } from '../../../../utils/subscription/testData';
import { SIGNUP_API } from '../../../../utils/subscription/constants';
import { log, loggedStep } from '../../../../utils/subscription/logger';

test.describe('Oman Sign Up — API Verification (TC_01 to TC_03)', () => {
  test.beforeEach(async ({ signupPage }) => {
    await signupPage.goto();
  });

  test('TC_01 | Signup POST success returns confirmation-related response', async ({
    signupPage,
  }) => {
    log.start('TC_01', 'Signup API success response');
    const user = positiveCases.successfulRegistration();
    log.data('Email', user.email);

    await loggedStep('Submit signup and capture API response', async () => {
      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.submitSignup(user);
      const response = await responsePromise;

      log.info(`API status = ${response.status()}`);
      expect(SIGNUP_API.successStatuses).toContain(response.status());

      const text = await response.text();
      log.info(`API body length = ${text.length}`);
      expect(text.length).toBeGreaterThan(0);
      expect(text).toMatch(/success|confirm|email|verification/i);
      log.pass('Success response contains confirmation-related content');
    });

    log.end('TC_01');
  });

  test('TC_02 | Signup POST duplicate email returns "User already exists"', async ({
    signupPage,
  }) => {
    log.start('TC_02', 'Signup API duplicate email');
    const user = positiveCases.duplicateEmail();
    log.data('Existing email', user.email);

    await loggedStep('Submit duplicate email and capture API response', async () => {
      const responsePromise = signupPage.waitForSignupResponse();
      await signupPage.submitSignup(user);
      const response = await responsePromise;

      log.info(`API status = ${response.status()}`);
      expect(response.status()).toBeGreaterThanOrEqual(400);

      const text = await response.text();
      log.info(`API body = ${text}`);
      expect(text).toMatch(/user\s+already\s+exists/i);
      log.pass('API body reports user already exists');
    });

    await loggedStep('Verify duplicate error is shown on UI', async () => {
      await signupPage.expectUserAlreadyExists();
      log.pass('UI shows User Already Exists message');
    });

    log.end('TC_02');
  });

  test('TC_03 | Signup request payload contains expected fields', async ({ signupPage, page }) => {
    log.start('TC_03', 'Signup request payload fields');
    const user = positiveCases.successfulRegistration();
    log.data('Email', user.email);

    await loggedStep('Capture signup POST request payload', async () => {
      const requestPromise = page.waitForRequest(
        (req) => SIGNUP_API.urlPattern.test(req.url()) && req.method().toUpperCase() === 'POST',
        { timeout: 25_000 }
      );

      await signupPage.submitSignup(user);
      const request = await requestPromise;
      const postData = request.postData() ?? '';

      log.info(`POST URL = ${request.url()}`);
      log.info(`POST body preview = ${postData.slice(0, 200)}...`);

      expect(postData).toMatch(/email/i);
      expect(postData).toMatch(/first.?name|firstname/i);
      expect(postData).toMatch(/last.?name|lastname/i);
      expect(postData).toMatch(/mobile|phone/i);
      log.pass('Payload contains email, first name, last name, and mobile/phone');
    });

    log.end('TC_03');
  });
});
