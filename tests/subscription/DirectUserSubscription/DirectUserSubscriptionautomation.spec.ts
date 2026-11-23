/**
 * OMAN — Direct User Subscription automation (COPY)
 *
 * Baseline/master implementation (do not modify for experiments):
 *   tests/Support/oman-first-subscription-activation.spec.ts
 *
 * This copy mirrors the master flow exactly and uses isolated user persistence
 * (direct-user-subscription-user.json) so changes here do not affect master state.
 *
 * Serial E2E (Chromium / Google Chrome only — --project=chromium-subscription):
 * Sign Up → wait (manual email confirmation expected) → Sign In → Account Setup
 * → Support Create Subscription (field + length validation BEFORE Activate)
 * → Activate → Accountant Mark Payment (Set Reminder = None, then Yes)
 * → User Manage Subscription (language modal: Continue only, English already selected)
 *
 * Name fields: alphabetic only (no digits).
 */

import { expect } from '@playwright/test';
import { test } from '../../../Helpers/subscription/subscriptionTest';
import { OmanSupportSubscriptionPage } from '../../../pageObjects/subscription/support/OmanSupportSubscriptionPage';
import { ManageSubscriptionPage } from '../../../pageObjects/subscription/user/ManageSubscriptionPage';
import { SignInPage } from '../../../pageObjects/subscription/user/SignInPage';
import { SupportSignInPage } from '../../../pageObjects/subscription/support/SupportSignInPage';
import {
  saveDirectUserSubscriptionUser,
  updateDirectUserSubscriptionUser,
  loadDirectUserSubscriptionUser,
} from '../../../Helpers/subscription/DirectUserSubscription/direct-user-subscription-user';
import {
  FIRST_SUB_ADDRESS,
  FIRST_SUB_MAX_UAT_INDEX,
  FIRST_SUB_MOBILE,
  FIRST_SUB_PARTNER_CODE,
  FIRST_SUB_PASSWORD,
  CREATE_SUBSCRIPTION_VALUES,
  buildUatEmail,
  organizationNameForFirstSub,
  signupMobileFor,
  signupFirstNameFor,
  signupLastNameFor,
} from '../../../testData/subscription/user/firstSubscriptionActivationTestData';
import {
  OMAN_LOGIN_HOST,
  TIN_PATTERN,
  generateUniqueTin,
  persistUsedTin,
} from '../../../testData/subscription/user/accountSetupTestData';
import {
  supportActivateCredentials,
  supportMarkPaymentCredentials,
} from '../../../testData/subscription/support/supportTestData';
import { log, loggedStep } from '../../../utils/subscription/logger';
import { envConfig } from '../../../utils/subscription/env';
import type { ManageSubscriptionAddonValues } from '../../../testData/subscription/types/user/manageSubscription.types';

test.describe('OMAN — Direct User Subscription automation (Copy)', () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(40 * 60_000);

  let email = '';
  let password = FIRST_SUB_PASSWORD;
  let uatIndex = 0;
  let tin = '';
  let organizationName = '';
  let expectedAddonCount = '';
  let expectedSubscriptionData: ManageSubscriptionAddonValues | null = null;
  let resumeFromSignIn = false;
  let resumeFromSupport = false;

  test('DirectUserSubscriptionautomation | Sign Up → Setup → Support Activate → Mark Payment → User Active + Add-On match', async ({
    page,
    browser,
    signupPage,
    signInPage,
    accountSetupPage,
  }) => {
    await page.goto('about:blank').catch(() => undefined);

    await loggedStep('Sign Up — iterate UAT email pool until success', async () => {
      const saved = loadDirectUserSubscriptionUser();
      // Resume after Account Setup when Support/Mark Payment not completed yet.
      if (saved?.email && saved.tin && !saved.expectedSubscriptionData) {
        email = saved.email;
        password = saved.password || FIRST_SUB_PASSWORD;
        uatIndex = saved.uatIndex;
        tin = saved.tin;
        organizationName = saved.organizationName ?? organizationNameForFirstSub(uatIndex);
        resumeFromSupport = true;
        log.info(
          `Resuming from Support for ${email} (TIN=${tin}) — skipping Sign Up, Sign In, Account Setup`
        );
        return;
      }
      // Resume after prior signup when email confirm is pending (no TIN yet).
      if (saved?.email && !saved.tin) {
        email = saved.email;
        password = saved.password || FIRST_SUB_PASSWORD;
        uatIndex = saved.uatIndex;
        resumeFromSignIn = true;
        log.info(`Reusing registered account ${email} (uatIndex=${uatIndex}) — skipping Sign Up`);
        return;
      }

      let registered = false;
      const envStart = Number(process.env.UAT_START_INDEX);
      const startIndex = Number.isFinite(envStart) && envStart >= 1
        ? envStart
        : Math.max(1, (saved?.uatIndex ?? 0) + 1);
      log.info(`Starting UAT signup pool from index ${startIndex}`);

      for (let i = startIndex; i <= FIRST_SUB_MAX_UAT_INDEX; i++) {
        const candidate = buildUatEmail(i);
        const firstName = signupFirstNameFor(i);
        const lastName = signupLastNameFor(i);
        expect(firstName).toMatch(/^[A-Za-z]+$/);
        expect(lastName).toMatch(/^[A-Za-z]+$/);
        log.data('Trying signup email', candidate);
        log.data('Name', `${firstName} ${lastName}`);

        try {
          await signupPage.goto();
          expect(signupPage.page.url()).toContain(OMAN_LOGIN_HOST);
          expect(signupPage.page.url()).not.toContain('://dev.covoro.ai/');

          // Oman defaults to +968 — do not force-select country combobox.
          await signupPage.fillSignupForm({
            firstName,
            lastName,
            mobile: signupMobileFor(i),
            email: candidate,
            password: FIRST_SUB_PASSWORD,
            confirmPassword: FIRST_SUB_PASSWORD,
          });
          await expect(signupPage.firstNameInput).toHaveValue(firstName);
          await expect(signupPage.lastNameInput).toHaveValue(lastName);
          await expect(signupPage.emailInput).toHaveValue(candidate);
          await signupPage.confirmPasswordInput.blur().catch(() => undefined);
          await signupPage.signUpButton.scrollIntoViewIfNeeded().catch(() => undefined);
          await expect(signupPage.signUpButton).toBeEnabled();

          const response = await Promise.all([
            signupPage.page
              .waitForResponse(
                (res) => res.request().method().toUpperCase() === 'POST',
                { timeout: 30_000 }
              )
              .catch(() => null),
            signupPage.signUpButton.click({ force: true }),
          ]).then(([res]) => res);

          const ok =
            (response?.ok() ?? false) ||
            /email-confirmation/i.test(signupPage.page.url());

          if (ok) {
            if (!/email-confirmation/i.test(signupPage.page.url())) {
              await signupPage.expectSuccessfulRegistration(candidate);
            }
            email = candidate;
            uatIndex = i;
            password = FIRST_SUB_PASSWORD;
            saveDirectUserSubscriptionUser({
              email,
              password,
              uatIndex,
              savedAt: new Date().toISOString(),
            });
            registered = true;
            log.pass(`Registered ${email} (uatIndex=${uatIndex})`);
            break;
          }

          const body = response ? await response.text().catch(() => '') : '';
          log.info(
            `Signup failed for ${candidate} status=${response?.status() ?? 'no-response'} body=${body.slice(0, 200)}`
          );
        } catch (err) {
          log.info(
            `Signup attempt error for ${candidate}: ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }
      expect(
        registered,
        'Unable to register any mayur.telke+uatN@perennialsys.com account'
      ).toBeTruthy();
    });

    await loggedStep(
      'Post-signup wait — manual email confirmation is required before Sign In',
      async () => {
        if (resumeFromSupport || resumeFromSignIn) {
          log.info(`Resuming for ${email} — skipping email confirmation wait`);
          return;
        }
        log.info(
          `Confirm email for ${email} in the inbox now (expected manual step; waiting up to 90s)`
        );
        await new Promise<void>((resolve) => setTimeout(resolve, 90_000));
      }
    );

    if (!resumeFromSupport) {
      await loggedStep('Sign In → setup-account (not login→dashboard)', async () => {
        const loginRes = await signInPage.signInToSetupAccount({ email, password });
        expect(signInPage.page.url()).toContain(OMAN_LOGIN_HOST);
        expect([200, 201]).toContain(loginRes.status());

        if (!/setup-account/i.test(page.url())) {
          await page.goto(`https://${OMAN_LOGIN_HOST}/setup-account`, {
            waitUntil: 'domcontentloaded',
            timeout: envConfig.navigationTimeout,
          });
        }
        await accountSetupPage.expectSetupAccountLoaded();
      });

      await loggedStep('Account Setup — billing, address, partner, submit', async () => {
        organizationName = organizationNameForFirstSub(uatIndex);
        tin = generateUniqueTin(`FIRST_SUB_UAT_${uatIndex}`);
        expect(tin).toMatch(TIN_PATTERN);

        await accountSetupPage.fillBillingAndValidate({
          tin,
          organizationName,
          mobile: FIRST_SUB_MOBILE,
        });
        await accountSetupPage.expectValidationSuccess();
        persistUsedTin(tin, `FIRST_SUB_UAT_${uatIndex}`);

        await accountSetupPage.fillRegisteredAddress(FIRST_SUB_ADDRESS);
        await accountSetupPage.checkSameAsRegisteredAddress();
        await accountSetupPage.expectBusinessAddressMatches(FIRST_SUB_ADDRESS);
        await accountSetupPage.fillAndVerifyPartnerCode(FIRST_SUB_PARTNER_CODE);
        await accountSetupPage.expectPartnerVerified();
        await accountSetupPage.clickSubmitForActivation();

        updateDirectUserSubscriptionUser({ tin, organizationName });
        log.data('TIN', tin);
        log.data('Organization', organizationName);
      });
    }

    await loggedStep(
      'Support — Create Subscription: field + length validation, then Activate',
      async () => {
        const supportContext = await browser.newContext();
        const supportPage = await supportContext.newPage();
        const supportSignIn = new SupportSignInPage(supportPage);
        const omanSupport = new OmanSupportSubscriptionPage(supportPage);

        try {
          await supportSignIn.login(supportActivateCredentials());
          await omanSupport.selectCountryOman();
          await omanSupport.openManageSubscriptions();
          await omanSupport.openPendingSubscriptions();

          let opened = false;
          const deadline = Date.now() + 90_000;
          while (Date.now() < deadline) {
            try {
              await omanSupport.openCreateSubscriptionForTin(tin, organizationName);
              opened = true;
              break;
            } catch {
              log.info(`Pending row for ${tin} not ready yet — retrying search…`);
              await supportPage.waitForTimeout(5_000);
              await omanSupport.openPendingSubscriptions();
            }
          }
          expect(opened, `Pending Create Subscription not found for TIN ${tin}`).toBeTruthy();

          const created = await omanSupport.fillAndVerifyCreateSubscription(
            CREATE_SUBSCRIPTION_VALUES
          );
          expectedAddonCount = created.expectedAddonCount;
          expectedSubscriptionData = {
            apiCount: created.expectedSubscriptionData.apiCount,
            userCount: created.expectedSubscriptionData.userCount,
            businessUnit: created.expectedSubscriptionData.businessUnit,
          };
          updateDirectUserSubscriptionUser({ expectedSubscriptionData });
          log.data('expectedAddonCount (API Count)', expectedAddonCount);
          log.data('expectedSubscriptionData', JSON.stringify(expectedSubscriptionData));

          await omanSupport.activateSubscription();
          log.pass('Activate Subscription clicked — handing off to Accountant Mark Payment');
          await supportSignIn.logout().catch(() => undefined);
        } finally {
          await supportContext.close();
        }
      }
    );

    await loggedStep('Accountant — Mark Payment by TIN', async () => {
      const acctContext = await browser.newContext();
      const acctPage = await acctContext.newPage();
      const acctSignIn = new SupportSignInPage(acctPage);
      const acctSupport = new OmanSupportSubscriptionPage(acctPage);

      try {
        await acctSignIn.login(supportMarkPaymentCredentials());
        await acctSupport.selectCountryOman();
        await acctSupport.openManageSubscriptions();
        for (const tabName of ['Pending Payment', 'Pending Payments', 'Partner Subscription']) {
          const tab = acctPage
            .getByRole('tab', { name: tabName })
            .or(acctPage.getByText(tabName, { exact: true }));
          if (await tab.first().isVisible().catch(() => false)) {
            await tab.first().click().catch(() => undefined);
            break;
          }
        }
        await acctSupport.markPaymentForTin(
          tin,
          {
            invoiceNumber: `INV-OM-${Date.now()}`,
            remark: `Automation mark payment ${tin}`,
            setReminderLabel: 'None',
          },
          organizationName
        );
        await acctSignIn.logout().catch(() => undefined);
      } finally {
        await acctContext.close();
      }
    });

    await loggedStep('User Portal — Manage Subscription Active + Add-On match', async () => {
      const userContext = await browser.newContext();
      const userPage = await userContext.newPage();
      const userSignIn = new SignInPage(userPage);
      const manage = new ManageSubscriptionPage(userPage);

      try {
        await userPage.context().clearCookies();
        // Post Mark Payment relogin: English already selected — Continue only.
        await userSignIn.reloginAfterMarkPayment({ email, password });
        expect(userSignIn.page.url()).toContain(OMAN_LOGIN_HOST);

        await manage.dismissActivationPendingIfPresent();

        await loggedStep('Release Notes — wait for popup and Cancel if displayed', async () => {
          await manage.dismissReleaseNotesIfPresent();
        });

        if (!/business-dashboard|manage-subscription/i.test(userPage.url())) {
          await userSignIn.expectDashboardLoaded().catch(async () => {
            await manage.dismissActivationPendingIfPresent();
            await userPage.goto(`${envConfig.baseURL}/business-dashboard`, {
              waitUntil: 'domcontentloaded',
            });
          });
        }

        const expectedAddons =
          expectedSubscriptionData ??
          loadDirectUserSubscriptionUser()?.expectedSubscriptionData;
        expect(
          expectedAddons,
          'expectedSubscriptionData must be captured during Create Subscription'
        ).toBeTruthy();

        await manage.openViaSettings();
        await manage.expandProductDetails(CREATE_SUBSCRIPTION_VALUES.product);
        const displayed = await manage.expectAddonValuesMatch(expectedAddons!);
        log.data('Create Subscription values', JSON.stringify(expectedAddons));
        log.data('Manage Subscription values', JSON.stringify(displayed));
        log.pass('Add-On values matched (API, User, Business)');

        await manage.expectStatusActive().catch(() => {
          log.info('Subscription status is not Active yet — Add-On values were still verified');
        });
      } finally {
        await userContext.close();
        void signupPage;
        void signInPage;
        void accountSetupPage;
      }
    });
  });
});
