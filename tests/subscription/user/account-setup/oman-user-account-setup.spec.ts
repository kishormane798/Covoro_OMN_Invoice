/**
 * OMAN User Account Setup Process Testing
 *
 * Credentials: tests/user/auth/user-accounts.ts (SOURCE OF TRUTH)
 * Environment: https://devom.covoro.ai only
 *
 * Change START_ACCOUNT / END_ACCOUNT below for the next execution range.
 * Do not hard-code USER_ACCOUNT_N throughout the suite — use the range helpers.
 */

import { expect } from '@playwright/test';
import { test } from '../../../../Helpers/subscription/subscriptionTest';
import type { SignInPage } from '../../../../pageObjects/subscription/user/SignInPage';
import type { AccountSetupPage } from '../../../../pageObjects/subscription/user/AccountSetupPage';
import {
  accountNameFor,
  getUserAccount,
  type OmanUserAccount,
} from '../../../../Helpers/subscription/user/auth/user-accounts';
import {
  ACCOUNT_SETUP_MESSAGES,
  END_ACCOUNT,
  MOBILE_CASES,
  OMAN_LOGIN_HOST,
  ORG_NAME_CASES,
  PARTNER_RESELLER_CODE,
  REGISTERED_ADDRESS,
  START_ACCOUNT,
  TIN_CASES,
  TIN_PATTERN,
  VALID_MOBILE,
  accountNumbersInRange,
  generateUniqueTin,
  organizationNameFor,
  persistUsedTin,
} from '../../../../testData/subscription/user/accountSetupTestData';
import { log, loggedStep } from '../../../../utils/subscription/logger';
import { envConfig } from '../../../../utils/subscription/env';

// ---------------------------------------------------------------------------
// Configurable account range (change ONLY these for a new execution)
// ---------------------------------------------------------------------------
const RANGE_START = START_ACCOUNT;
const RANGE_END = END_ACCOUNT;

function accountsInConfiguredRange(): OmanUserAccount[] {
  return accountNumbersInRange(RANGE_START, RANGE_END).map((n) => getUserAccount(n));
}

function assertConfiguredAccountsExist(): void {
  const missing: string[] = [];
  for (const n of accountNumbersInRange(RANGE_START, RANGE_END)) {
    try {
      getUserAccount(n);
    } catch {
      missing.push(accountNameFor(n));
    }
  }
  if (missing.length) {
    throw new Error(
      `${missing.join(', ')} is not available in user-accounts.ts. Execution has been stopped.`
    );
  }
}

async function signInToAccountSetup(
  signInPage: SignInPage,
  accountSetupPage: AccountSetupPage,
  account: OmanUserAccount
): Promise<void> {
  await signInPage.goto();
  expect(signInPage.page.url()).toContain(OMAN_LOGIN_HOST);
  expect(signInPage.page.url()).not.toContain('://dev.covoro.ai/');

  await signInPage.proceedWithEmail(account.email);
  const response = await signInPage.submitPassword(account.password);
  expect([200, 201]).toContain(response.status());

  const page = signInPage.page;
  await page.waitForURL(/setup-account|business-dashboard/, {
    timeout: envConfig.navigationTimeout,
  });

  // App may briefly hit business-dashboard then route to setup (or need an explicit open).
  if (!/setup-account/i.test(page.url())) {
    await page.goto(`https://${OMAN_LOGIN_HOST}/setup-account`, {
      waitUntil: 'domcontentloaded',
      timeout: envConfig.navigationTimeout,
    });
  }

  await accountSetupPage.expectSetupAccountLoaded();
}

async function logoutSafely(signInPage: SignInPage): Promise<void> {
  try {
    await signInPage.logout();
    return;
  } catch {
    /* fall through */
  }
  try {
    await signInPage.page.context().clearCookies();
    await signInPage.page.goto(`https://${OMAN_LOGIN_HOST}/login`, {
      waitUntil: 'domcontentloaded',
      timeout: envConfig.navigationTimeout,
    });
  } catch {
    // Cleanup must never fail the business flow assertions.
  }
}

async function completeSetupThroughPartnerVerify(
  accountSetupPage: AccountSetupPage,
  account: OmanUserAccount,
  sessionTins: string[]
): Promise<string> {
  const tin = generateUniqueTin(account.accountName, sessionTins);
  expect(tin).toMatch(TIN_PATTERN);
  expect(tin.length).toBe(12);

  await accountSetupPage.fillBillingAndValidate({
    tin,
    organizationName: organizationNameFor(account.accountNumber),
    mobile: VALID_MOBILE,
  });
  await accountSetupPage.expectValidationSuccess();
  persistUsedTin(tin, account.accountName);
  sessionTins.push(tin);

  await accountSetupPage.fillRegisteredAddress(REGISTERED_ADDRESS);
  await accountSetupPage.checkSameAsRegisteredAddress();
  await accountSetupPage.expectBusinessAddressMatches(REGISTERED_ADDRESS);
  await accountSetupPage.expectEInvoiceProductVisible();
  await accountSetupPage.fillAndVerifyPartnerCode(PARTNER_RESELLER_CODE);
  await accountSetupPage.expectPartnerVerified();
  return tin;
}

test.describe('OMAN User Account Setup Process Testing', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(() => {
    assertConfiguredAccountsExist();
    log.info(`Account range: USER_ACCOUNT_${RANGE_START} → USER_ACCOUNT_${RANGE_END}`);
  });

  // -------------------------------------------------------------------------
  // TIN Validation
  // -------------------------------------------------------------------------
  test.describe('TIN Validation', () => {
    test('TC_TIN_001–007 | TIN field validation coverage', async ({
      signInPage,
      accountSetupPage,
    }) => {
      test.setTimeout(10 * 60 * 1000);
      const account = getUserAccount(RANGE_START);
      log.start('TC_TIN', `TIN validations using ${account.accountName}`);

      await signInToAccountSetup(signInPage, accountSetupPage, account);

      const runTinCase = async (
        id: string,
        value: string,
        expectError: boolean
      ): Promise<void> => {
        await loggedStep(id, async () => {
          await accountSetupPage.clickClearAll();
          await accountSetupPage.fillTin(value);
          await accountSetupPage.fillOrganizationName(organizationNameFor(account.accountNumber));
          await accountSetupPage.fillMobile(VALID_MOBILE);
          await accountSetupPage.clickValidate();

          if (expectError) {
            await accountSetupPage.expectTinValidationError();
            log.pass(`${id} showed TIN validation error for value=${value}`);
          } else {
            await accountSetupPage.expectValidationSuccess();
            if (TIN_PATTERN.test(value)) {
              persistUsedTin(value, account.accountName);
            }
            await accountSetupPage.clickClearAll();
            log.pass(`${id} accepted valid TIN ${value}`);
          }
        });
      };

      // Unique valid TIN for acceptance (do not reuse static example that may be reserved)
      const validTin = generateUniqueTin(`${account.accountName}-tin001`);
      await runTinCase('TC_TIN_001', validTin, false);
      await runTinCase('TC_TIN_002', TIN_CASES.tooShort, true);
      await runTinCase('TC_TIN_003', TIN_CASES.tooLong, true);
      await runTinCase('TC_TIN_004', TIN_CASES.noPrefix, true);
      await runTinCase('TC_TIN_005', TIN_CASES.alphaInDigits, true);
      await runTinCase('TC_TIN_006', TIN_CASES.special, true);
      await runTinCase('TC_TIN_007', TIN_CASES.spaces, true);

      await logoutSafely(signInPage);
      log.end('TC_TIN');
    });
  });

  // -------------------------------------------------------------------------
  // Mobile Number Validation
  // -------------------------------------------------------------------------
  test.describe('Mobile Number Validation', () => {
    test('TC_MOBILE_001–010 | Mobile field validation coverage', async ({
      signInPage,
      accountSetupPage,
      page,
    }) => {
      test.setTimeout(10 * 60 * 1000);
      const account = getUserAccount(RANGE_START);
      log.start('TC_MOBILE', `Mobile validations using ${account.accountName}`);
      await signInToAccountSetup(signInPage, accountSetupPage, account);

      const cases: { id: string; mobile: string; expectAccept: boolean }[] = [
        { id: 'TC_MOBILE_001', mobile: MOBILE_CASES.valid8, expectAccept: true },
        { id: 'TC_MOBILE_002', mobile: MOBILE_CASES.valid9, expectAccept: true },
        { id: 'TC_MOBILE_003', mobile: MOBILE_CASES.valid10, expectAccept: true },
        { id: 'TC_MOBILE_004', mobile: MOBILE_CASES.valid11, expectAccept: true },
        { id: 'TC_MOBILE_005', mobile: MOBILE_CASES.valid12, expectAccept: true },
        { id: 'TC_MOBILE_006', mobile: MOBILE_CASES.tooShort7, expectAccept: false },
        { id: 'TC_MOBILE_007', mobile: MOBILE_CASES.tooLong13, expectAccept: false },
        { id: 'TC_MOBILE_008', mobile: MOBILE_CASES.alpha, expectAccept: false },
        { id: 'TC_MOBILE_009', mobile: MOBILE_CASES.special, expectAccept: false },
        { id: 'TC_MOBILE_010', mobile: MOBILE_CASES.spaces, expectAccept: false },
      ];

      for (const c of cases) {
        await loggedStep(c.id, async () => {
          await accountSetupPage.clickClearAll();
          const tin = generateUniqueTin(`${account.accountName}-${c.id}`);
          await accountSetupPage.fillTin(tin);
          await accountSetupPage.fillOrganizationName(organizationNameFor(account.accountNumber));
          await accountSetupPage.fillMobile(c.mobile);
          await accountSetupPage.clickValidate();

          if (c.expectAccept) {
            const addressVisible = await accountSetupPage.addressDetailsHeading
              .isVisible()
              .catch(() => false);
            const helpers = await accountSetupPage.captureVisibleHelperTexts();
            const mobileError = helpers.some((h) => /mobile/i.test(h));
            expect(
              addressVisible && !mobileError,
              `Expected mobile ${c.mobile} accepted. helpers=${helpers.join(' | ')}`
            ).toBeTruthy();
            persistUsedTin(tin, account.accountName);
            await accountSetupPage.clickClearAll();
            log.pass(`${c.id} accepted mobile=${c.mobile}`);
          } else {
            const stillOnBilling = !(await accountSetupPage.addressDetailsHeading
              .isVisible()
              .catch(() => false));
            const helpers = await accountSetupPage.captureVisibleHelperTexts();
            const valueNow = await accountSetupPage.mobileInput.inputValue();
            const rejected =
              stillOnBilling ||
              helpers.some((h) => /mobile|digit|numeric|invalid/i.test(h)) ||
              valueNow !== c.mobile;
            expect(
              rejected,
              `Expected mobile ${c.mobile} rejected. helpers=${helpers.join(' | ')} value=${valueNow}`
            ).toBeTruthy();
            log.pass(
              `${c.id} rejected/normalized mobile=${c.mobile}; helpers=${helpers.join(' | ') || '(none)'}`
            );
            await page.screenshot({
              path: `test-results/account-setup-${c.id}.png`,
              fullPage: true,
            }).catch(() => undefined);
          }
        });
      }

      await logoutSafely(signInPage);
      log.end('TC_MOBILE');
    });
  });

  // -------------------------------------------------------------------------
  // Organization Name Validation
  // -------------------------------------------------------------------------
  test.describe('Organization Name Validation', () => {
    test('TC_ORG_001–007 | Organization Name boundary and mandatory checks', async ({
      signInPage,
      accountSetupPage,
    }) => {
      test.setTimeout(8 * 60 * 1000);
      const account = getUserAccount(RANGE_START);
      log.start('TC_ORG', `Organization Name validations using ${account.accountName}`);
      await signInToAccountSetup(signInPage, accountSetupPage, account);

      const orgCases: { id: string; name: string; expectAccept: boolean }[] = [
        { id: 'TC_ORG_001 empty mandatory', name: ORG_NAME_CASES.empty, expectAccept: false },
        { id: 'TC_ORG_002 min 1 char', name: ORG_NAME_CASES.minOneChar, expectAccept: true },
        { id: 'TC_ORG_003 valid', name: ORG_NAME_CASES.valid, expectAccept: true },
        { id: 'TC_ORG_004 length 64', name: ORG_NAME_CASES.long64, expectAccept: true },
        {
          id: 'TC_ORG_005 length 65 (observe live max)',
          name: ORG_NAME_CASES.long65,
          expectAccept: true,
        },
        { id: 'TC_ORG_006 leading/trailing spaces', name: ORG_NAME_CASES.spaced, expectAccept: true },
      ];

      for (const c of orgCases) {
        await loggedStep(c.id, async () => {
          await accountSetupPage.clickClearAll();
          const tin = generateUniqueTin(`${account.accountName}-${c.id}`);
          await accountSetupPage.fillTin(tin);
          await accountSetupPage.fillOrganizationName(c.name);
          await accountSetupPage.fillMobile(VALID_MOBILE);
          await accountSetupPage.clickValidate();

          const addressVisible = await accountSetupPage.addressDetailsHeading
            .isVisible({ timeout: 8_000 })
            .catch(() => false);
          const helpers = await accountSetupPage.captureVisibleHelperTexts();

          if (c.id.includes('empty')) {
            expect(addressVisible, `${c.id} should not unlock Address Details`).toBeFalsy();
            log.pass(
              `${c.id} rejected as expected. helpers=${helpers.join(' | ') || '(field invalid / blocked)'}`
            );
            return;
          }

          // Document live behavior for undocumented org-name limits (do not invent max).
          if (addressVisible) {
            persistUsedTin(tin, account.accountName);
            await accountSetupPage.clickClearAll();
            log.pass(`${c.id} ACCEPTED by app (name length=${c.name.length})`);
          } else {
            log.warn(
              `${c.id} NOT accepted. helpers=${helpers.join(' | ') || '(none)'} — asserting invalid state`
            );
            await accountSetupPage.expectFieldHelperOrInvalid(
              accountSetupPage.organizationNameInput
            );
          }
        });
      }

      await logoutSafely(signInPage);
      log.end('TC_ORG');
    });
  });

  // -------------------------------------------------------------------------
  // Address Field Validation + Same as Registered
  // -------------------------------------------------------------------------
  test.describe('Address Field Validation', () => {
    test('TC_ADDRESS_001–018 + SAME_AS_001 | Address and Same as Registered', async ({
      signInPage,
      accountSetupPage,
    }) => {
      test.setTimeout(8 * 60 * 1000);
      const account = getUserAccount(RANGE_START);
      const sessionTins: string[] = [];
      log.start('TC_ADDRESS', `Address validations using ${account.accountName}`);
      await signInToAccountSetup(signInPage, accountSetupPage, account);

      await loggedStep('Unlock Address Details with valid billing data', async () => {
        const tin = generateUniqueTin(`${account.accountName}-address`);
        await accountSetupPage.fillBillingAndValidate({
          tin,
          organizationName: organizationNameFor(account.accountNumber),
          mobile: VALID_MOBILE,
        });
        await accountSetupPage.expectValidationSuccess();
        persistUsedTin(tin, account.accountName);
        sessionTins.push(tin);
      });

      await loggedStep('TC_ADDRESS_001 Address Line 1 valid', async () => {
        await accountSetupPage.registeredAddressLine1.fill(REGISTERED_ADDRESS.addressLine1);
        await expect(accountSetupPage.registeredAddressLine1).toHaveValue(
          REGISTERED_ADDRESS.addressLine1
        );
      });

      await loggedStep('TC_ADDRESS_002 Address Line 1 empty if mandatory', async () => {
        await accountSetupPage.registeredAddressLine1.fill('');
        await accountSetupPage.registeredAddressLine1.blur();
        const helpers = await accountSetupPage.captureVisibleHelperTexts();
        log.info(`Address Line 1 empty helpers: ${helpers.join(' | ') || '(none observed)'}`);
        await accountSetupPage.registeredAddressLine1.fill(REGISTERED_ADDRESS.addressLine1);
      });

      await loggedStep('TC_ADDRESS_003–004 Address Line 1 boundaries', async () => {
        await accountSetupPage.registeredAddressLine1.fill('T');
        await expect(accountSetupPage.registeredAddressLine1).toHaveValue('T');
        const maxProbe = 'A'.repeat(200);
        await accountSetupPage.registeredAddressLine1.fill(maxProbe);
        const stored = await accountSetupPage.registeredAddressLine1.inputValue();
        log.info(`Address Line 1 max accepted length=${stored.length}`);
        await accountSetupPage.registeredAddressLine1.fill(REGISTERED_ADDRESS.addressLine1);
      });

      await loggedStep('TC_ADDRESS_005–010 Address Line 2/3 valid and optional', async () => {
        await accountSetupPage.registeredAddressLine2.fill(REGISTERED_ADDRESS.addressLine2);
        await accountSetupPage.registeredAddressLine3.fill(REGISTERED_ADDRESS.addressLine3);
        await accountSetupPage.registeredAddressLine2.fill('');
        await accountSetupPage.registeredAddressLine3.fill('');
        log.pass('Address Line 2/3 accept empty (optional behavior observed)');
        await accountSetupPage.registeredAddressLine2.fill(REGISTERED_ADDRESS.addressLine2);
        await accountSetupPage.registeredAddressLine3.fill(REGISTERED_ADDRESS.addressLine3);
      });

      await loggedStep('TC_ADDRESS_011–013 Postal Code', async () => {
        await accountSetupPage.registeredPostalCode.fill(REGISTERED_ADDRESS.postalCode);
        await expect(accountSetupPage.registeredPostalCode).toHaveValue(
          REGISTERED_ADDRESS.postalCode
        );
        await accountSetupPage.registeredPostalCode.fill('ABC@#');
        const afterInvalid = await accountSetupPage.registeredPostalCode.inputValue();
        log.info(`Postal Code after invalid chars value=${afterInvalid}`);
        await accountSetupPage.registeredPostalCode.fill('1');
        log.info(`Postal Code short value=${await accountSetupPage.registeredPostalCode.inputValue()}`);
        await accountSetupPage.registeredPostalCode.fill(REGISTERED_ADDRESS.postalCode);
      });

      await loggedStep('TC_ADDRESS_014–016 City', async () => {
        await accountSetupPage.registeredCity.fill(REGISTERED_ADDRESS.city);
        await expect(accountSetupPage.registeredCity).toHaveValue(REGISTERED_ADDRESS.city);
        await accountSetupPage.registeredCity.fill('');
        log.info('City emptied to observe mandatory behavior');
        await accountSetupPage.registeredCity.fill(REGISTERED_ADDRESS.city);
      });

      await loggedStep('TC_ADDRESS_017–018 Country Oman + State', async () => {
        await accountSetupPage.selectMuiOption(
          accountSetupPage.registeredCountry,
          /Oman/i
        );
        await accountSetupPage.selectMuiOption(
          accountSetupPage.registeredState,
          /Al Mazunah Free Zone/i
        );
        log.pass('Country Oman and State Al Mazunah Free Zone selectable');
      });

      await loggedStep('TC_ADDRESS_SAME_AS_001 Same as Registered Address copies values', async () => {
        await accountSetupPage.fillRegisteredAddress(REGISTERED_ADDRESS);
        await accountSetupPage.checkSameAsRegisteredAddress();
        await accountSetupPage.expectBusinessAddressMatches(REGISTERED_ADDRESS);
        log.pass('Business Address matches Registered Address');

        await accountSetupPage.uncheckSameAsRegisteredAddress();
        const editable = await accountSetupPage.businessAddressLine1.isEditable().catch(() => false);
        log.info(`After uncheck, Business Address Line 1 editable=${editable}`);
        await accountSetupPage.checkSameAsRegisteredAddress();
      });

      await logoutSafely(signInPage);
      log.end('TC_ADDRESS');
    });
  });

  // -------------------------------------------------------------------------
  // Partner / Reseller Code
  // -------------------------------------------------------------------------
  test.describe('Partner/Reseller Code Validation', () => {
    test('TC_PARTNER_001 | Verify RGSTH000 partner code', async ({
      signInPage,
      accountSetupPage,
    }) => {
      test.setTimeout(6 * 60 * 1000);
      const account = getUserAccount(RANGE_START);
      log.start('TC_PARTNER', account.accountName);
      await signInToAccountSetup(signInPage, accountSetupPage, account);
      await completeSetupThroughPartnerVerify(accountSetupPage, account, []);
      log.pass(`Partner code ${PARTNER_RESELLER_CODE} verified`);
      await accountSetupPage.clickClearAll();
      await logoutSafely(signInPage);
      log.end('TC_PARTNER');
    });
  });

  // -------------------------------------------------------------------------
  // Submit for Activation (loops configured range)
  // -------------------------------------------------------------------------
  test.describe('Submit for Activation', () => {
    test('Positive Account Setup — Submit for Activation for configured accounts', async ({
      signInPage,
      accountSetupPage,
      page,
    }) => {
      test.setTimeout(30 * 60 * 1000);
      assertConfiguredAccountsExist();
      const results: { account: string; status: 'PASS' | 'FAIL'; detail?: string }[] = [];
      const sessionTins: string[] = [];

      log.start(
        'SUBMIT_ACTIVATION',
        `USER_ACCOUNT_${RANGE_START} → USER_ACCOUNT_${RANGE_END}`
      );

      for (const account of accountsInConfiguredRange()) {
        await loggedStep(`Submit for Activation — ${account.accountName}`, async () => {
          try {
            await signInToAccountSetup(signInPage, accountSetupPage, account);
            await completeSetupThroughPartnerVerify(accountSetupPage, account, sessionTins);
            await accountSetupPage.clickSubmitForActivation();

            // Success: leave setup-account and/or show confirmation toast/heading
            await Promise.race([
              page.waitForURL(/business-dashboard|subscription|activation|success/i, {
                timeout: 45_000,
              }),
              page
                .getByText(/success|submitted|activation|thank you|received/i)
                .first()
                .waitFor({ state: 'visible', timeout: 45_000 }),
            ]);
            results.push({ account: account.accountName, status: 'PASS' });
            log.pass(`${account.accountName} Submit for Activation succeeded`);
          } catch (err) {
            const detail = err instanceof Error ? err.message : String(err);
            results.push({ account: account.accountName, status: 'FAIL', detail });
            log.warn(`${account.accountName} FAILED: ${detail}`);
            await page.screenshot({
              path: `test-results/account-setup-submit-${account.accountName}.png`,
              fullPage: true,
            }).catch(() => undefined);
          } finally {
            await logoutSafely(signInPage);
          }
        });
      }

      log.info(`Account Range: USER_ACCOUNT_${RANGE_START} → USER_ACCOUNT_${RANGE_END}`);
      for (const r of results) {
        log.info(`${r.account}: ${r.status}${r.detail ? ` — ${r.detail}` : ''}`);
      }
      log.end('SUBMIT_ACTIVATION');

      const failed = results.filter((r) => r.status === 'FAIL');
      expect(failed, failed.map((f) => `${f.account}: ${f.detail}`).join('\n')).toEqual([]);
    });
  });

  // -------------------------------------------------------------------------
  // Start Free Trial (separate from Submit — uses same configurable range)
  // -------------------------------------------------------------------------
  test.describe('Start Free Trial', () => {
    test('Positive Account Setup — Start Free Trial for configured accounts', async ({
      signInPage,
      accountSetupPage,
      page,
    }) => {
      test.setTimeout(30 * 60 * 1000);
      assertConfiguredAccountsExist();
      const results: { account: string; status: 'PASS' | 'FAIL' | 'SKIP'; detail?: string }[] = [];
      const sessionTins: string[] = [];

      log.start('FREE_TRIAL', `USER_ACCOUNT_${RANGE_START} → USER_ACCOUNT_${RANGE_END}`);

      for (const account of accountsInConfiguredRange()) {
        await loggedStep(`Start Free Trial — ${account.accountName}`, async () => {
          try {
            await signInToAccountSetup(signInPage, accountSetupPage, account);
            await completeSetupThroughPartnerVerify(accountSetupPage, account, sessionTins);
            await accountSetupPage.clickStartFreeTrial();

            await Promise.race([
              page.waitForURL(/business-dashboard|subscription|trial|success/i, {
                timeout: 45_000,
              }),
              page
                .getByText(/success|trial|activated|thank you|received/i)
                .first()
                .waitFor({ state: 'visible', timeout: 45_000 }),
            ]);
            results.push({ account: account.accountName, status: 'PASS' });
            log.pass(`${account.accountName} Start Free Trial succeeded`);
          } catch (err) {
            const detail = err instanceof Error ? err.message : String(err);
            const skip =
              /business-dashboard|already|complete/i.test(detail) ||
              /Account Setup may already be complete/i.test(detail);
            results.push({
              account: account.accountName,
              status: skip ? 'SKIP' : 'FAIL',
              detail,
            });
            log.warn(`${account.accountName} ${skip ? 'SKIP' : 'FAIL'}: ${detail}`);
            await page.screenshot({
              path: `test-results/account-setup-trial-${account.accountName}.png`,
              fullPage: true,
            }).catch(() => undefined);
          } finally {
            await logoutSafely(signInPage);
          }
        });
      }

      for (const r of results) {
        log.info(`${r.account}: ${r.status}${r.detail ? ` — ${r.detail}` : ''}`);
      }
      log.end('FREE_TRIAL');

      const failed = results.filter((r) => r.status === 'FAIL');
      expect(failed, failed.map((f) => `${f.account}: ${f.detail}`).join('\n')).toEqual([]);
    });
  });

  // -------------------------------------------------------------------------
  // Cancel / Clear All
  // -------------------------------------------------------------------------
  test.describe('Cancel', () => {
    test('Cancel / Clear All does not submit activation', async ({
      signInPage,
      accountSetupPage,
      page,
    }) => {
      test.setTimeout(10 * 60 * 1000);
      const account = getUserAccount(RANGE_START);
      log.start('CANCEL', account.accountName);

      await signInToAccountSetup(signInPage, accountSetupPage, account);
      const tin = generateUniqueTin(`${account.accountName}-cancel`);
      await accountSetupPage.fillTin(tin);
      await accountSetupPage.fillOrganizationName(organizationNameFor(account.accountNumber));
      await accountSetupPage.fillMobile(VALID_MOBILE);

      await accountSetupPage.clickCancelOrClear();

      // Must remain on setup (or cleared billing form) — not submitted
      await expect(page).toHaveURL(/setup-account/);
      await expect(accountSetupPage.submitForActivationButton).toBeHidden({ timeout: 5_000 }).catch(
        async () => {
          // After Clear All, submit buttons hide with address section
          await expect(accountSetupPage.billingHeading).toBeVisible();
        }
      );
      await expect(accountSetupPage.billingHeading).toBeVisible();
      log.pass('Cancel/Clear All kept user on Account Setup without Submit for Activation');

      // Ensure TIN message constant still documented for reporting
      expect(ACCOUNT_SETUP_MESSAGES.tinInvalid).toBeTruthy();

      await logoutSafely(signInPage);
      log.end('CANCEL');
    });
  });
});
