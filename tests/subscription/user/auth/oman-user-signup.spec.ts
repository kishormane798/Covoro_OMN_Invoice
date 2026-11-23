/**
 * OMAN User Sign Up — creates reusable OMAN user accounts on https://devom.covoro.ai/
 *
 * Accounts are append-only persisted to:
 *   tests/user/auth/user-accounts.ts
 *
 * Each execution creates the next 10 accounts after the highest existing USER_ACCOUNT_N.
 */

import type { Response } from '@playwright/test';
import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { signupUrl } from '../../../../utils/subscription/env';
import { log, loggedStep } from '../../../../utils/subscription/logger';
import type { SignupUserData } from '../../../../testData/subscription/types/user/signup.types';
import {
  USER_ACCOUNTS,
  accountNameFor,
  appendCreatedAccount,
  buildOmanFirstName,
  buildOmanSignupPassword,
  generateUniqueOmautoEmail,
  generateUniqueOmanMobile,
  getHighestAccountNumber,
  getNextAccountNumber,
  type OmanUserAccount,
} from '../../../../Helpers/subscription/user/auth/user-accounts';

const OMAN_HOST = 'devom.covoro.ai';
const ACCOUNTS_PER_RUN = 10;
const MAX_EMAIL_RETRIES = 5;

test.describe('OMAN User Sign Up', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('Create next batch of OMAN user accounts (append-only)', async ({ signupPage, page }) => {
    test.setTimeout(20 * 60 * 1000);

    const highest = getHighestAccountNumber();
    const startNumber = getNextAccountNumber();
    const endNumber = startNumber + ACCOUNTS_PER_RUN - 1;

    log.start('OMAN_USER_SIGNUP', `Create USER_ACCOUNT_${startNumber} … USER_ACCOUNT_${endNumber}`);
    log.info(`Existing last account: ${highest === 0 ? '(none)' : accountNameFor(highest)}`);
    log.info(`Next account to create: ${accountNameFor(startNumber)}`);
    log.data('Signup URL', signupUrl());
    log.data('Accounts in registry', String(Object.keys(USER_ACCOUNTS).length));

    const attempted: number[] = [];
    const created: OmanUserAccount[] = [];
    const failed: { accountName: string; reason: string }[] = [];
    const sessionEmails: string[] = [];
    const sessionMobiles: string[] = [];

    for (let accountNumber = startNumber; accountNumber <= endNumber; accountNumber++) {
      const accountName = accountNameFor(accountNumber);
      attempted.push(accountNumber);

      await loggedStep(`Register ${accountName}`, async () => {
        let lastError = 'Unknown registration failure';
        let succeeded = false;

        for (let attempt = 1; attempt <= MAX_EMAIL_RETRIES; attempt++) {
          const email = generateUniqueOmautoEmail(sessionEmails);
          const mobile = generateUniqueOmanMobile(sessionMobiles);
          const password = buildOmanSignupPassword();
          // App rejects digits in names ("First name must contain only letters") — OmanAutoA, OmanAutoB, …
          const firstName = buildOmanFirstName(accountNumber);
          const lastName = 'Test';

          const user: SignupUserData = {
            firstName,
            lastName,
            mobile,
            email,
            password,
            confirmPassword: password,
            // Oman signup defaults to +968; combobox a11y name differs from UAE — do not force-select.
            countryCode: undefined,
          };

          log.data(`${accountName} attempt`, String(attempt));
          log.data('Email', email);
          log.data('Mobile', mobile);

          try {
            await signupPage.goto();

            expect(page.url(), 'Must use OMAN DEV only').toContain(OMAN_HOST);
            expect(signupUrl()).toContain(OMAN_HOST);
            expect(signupUrl()).not.toContain('://dev.covoro.ai');
            log.pass(`OMAN environment confirmed: ${page.url()}`);

            await signupPage.fillSignupForm(user);
            await signupPage.signUpButton.scrollIntoViewIfNeeded().catch(() => undefined);

            let response: Response;
            try {
              const responsePromise = signupPage.waitForSignupResponse();
              await signupPage.clickSignUp();
              response = await responsePromise;
            } catch (err) {
              lastError = `No signup API response: ${err instanceof Error ? err.message : String(err)}`;
              log.warn(lastError);
              break;
            }

            const status = response.status();
            const body = await response.text().catch(() => '');
            log.info(`API status=${status}`);

            const isDuplicate =
              status >= 400 &&
              /already\s*exists|duplicate|user\s+exists/i.test(body);

            if (isDuplicate) {
              sessionEmails.push(email);
              lastError = `Email already exists for ${email}`;
              log.warn(`${lastError} — generating a new omauto email`);
              continue;
            }

            if (![200, 201, 202].includes(status)) {
              lastError = `Signup API failed status=${status} body=${body.slice(0, 300)}`;
              log.warn(lastError);
              await page.screenshot({
                path: `test-results/oman-signup-${accountName}-api-fail.png`,
                fullPage: true,
              }).catch(() => undefined);
              break;
            }

            await signupPage.expectSuccessfulRegistration(email.trim());
            await expect(page).toHaveURL(/email-confirmation/);

            const account: OmanUserAccount = {
              accountNumber,
              accountName,
              firstName,
              lastName,
              email,
              mobile,
              password,
              status: 'CREATED',
            };

            appendCreatedAccount(account);
            sessionEmails.push(email);
            sessionMobiles.push(mobile);
            created.push(account);
            succeeded = true;
            log.pass(`${accountName} saved — ${email}`);
            break;
          } catch (err) {
            lastError = err instanceof Error ? err.message : String(err);
            log.warn(`${accountName} attempt ${attempt} error: ${lastError}`);
            await page.screenshot({
              path: `test-results/oman-signup-${accountName}-attempt${attempt}.png`,
              fullPage: true,
            }).catch(() => undefined);
            if (attempt >= MAX_EMAIL_RETRIES) break;
          }
        }

        if (!succeeded) {
          failed.push({ accountName, reason: lastError });
          log.warn(`${accountName} NOT marked CREATED — ${lastError}`);
        }
      });
    }

    await loggedStep('Post-execution account file validation', async () => {
      for (const account of created) {
        const stored = USER_ACCOUNTS[account.accountName];
        expect(stored, `${account.accountName} missing from USER_ACCOUNTS`).toBeTruthy();
        expect(stored.accountNumber).toBe(account.accountNumber);
        expect(stored.accountName).toBe(account.accountName);
        expect(stored.email).toBe(account.email);
        expect(stored.mobile).toBe(account.mobile);
        expect(stored.password).toBe(account.password);
        expect(stored.status).toBe('CREATED');
        expect(stored.email).toMatch(/^mayur\.telke\+omauto\d{4}@perennialsys\.com$/);
      }
      log.pass(`Validated ${created.length} CREATED account(s) in user-accounts.ts`);
    });

    log.info(`Total accounts attempted: ${attempted.length}`);
    log.info(`Successfully created: ${created.map((a) => a.accountName).join(', ') || '(none)'}`);
    if (failed.length) {
      log.warn(`Failed: ${failed.map((f) => `${f.accountName} (${f.reason})`).join(' | ')}`);
    }
    log.end('OMAN_USER_SIGNUP');

    expect(
      failed,
      `OMAN signup failures:\n${failed.map((f) => `- ${f.accountName}: ${f.reason}`).join('\n')}`
    ).toEqual([]);
    expect(created.length, `Expected ${ACCOUNTS_PER_RUN} CREATED accounts`).toBe(ACCOUNTS_PER_RUN);
  });
});
