/**
 * OMAN — Direct User Free Trial Subscription
 *
 * Mirrors tests/DirectUserSubscription/DirectUserSubscriptionautomation.spec.ts
 * through Sign Up → Account Setup. Last Account Setup step clicks Free Trial
 * (not Submit for Activation). No Support activation or Accountant Mark Payment.
 *
 * Isolated persistence: direct-user-free-trial-user.json
 * Chrome only — --project=chromium-subscription
 */

import { expect } from '@playwright/test';
import { test } from '../../../Helpers/subscription/subscriptionTest';
import { ManageSubscriptionPage } from '../../../pageObjects/subscription/user/ManageSubscriptionPage';
import { SignInPage } from '../../../pageObjects/subscription/user/SignInPage';
import {
  saveDirectUserFreeTrialUser,
  updateDirectUserFreeTrialUser,
  loadDirectUserFreeTrialUser,
  buildUfreeEmail,
  nextUfreeStartIndex,
  UFREE_MAX_INDEX,
} from '../../../Helpers/subscription/DirectUserSubscription/direct-user-free-trial-user';
import {
  FIRST_SUB_ADDRESS,
  FIRST_SUB_MOBILE,
  FIRST_SUB_PARTNER_CODE,
  FIRST_SUB_PASSWORD,
  CREATE_SUBSCRIPTION_VALUES,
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
import { log, loggedStep } from '../../../utils/subscription/logger';
import { envConfig } from '../../../utils/subscription/env';

test.describe('OMAN — Direct User Free Trial Subscription', () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(25 * 60_000);

  let email = '';
  let password = FIRST_SUB_PASSWORD;
  let uatIndex = 0;
  let tin = '';
  let organizationName = '';
  let resumeFromSignIn = false;
  let resumeFromManage = false;

  test('Direct User Free Trial | Sign Up → Account Setup → Free Trial → Manage Subscription Add-Ons', async ({
    page,
    browser,
    signupPage,
    signInPage,
    accountSetupPage,
  }) => {
    test.skip(test.info().project.name !== 'chromium', 'Chrome only');
    await page.goto('about:blank').catch(() => undefined);

    await loggedStep('Sign Up — iterate UAT email pool until success', async () => {
      const saved = loadDirectUserFreeTrialUser();
      if (saved?.email && saved.tin && saved.freeTrialActivated) {
        email = saved.email;
        password = FIRST_SUB_PASSWORD;
        uatIndex = saved.uatIndex;
        tin = saved.tin;
        organizationName = saved.organizationName ?? organizationNameForFirstSub(uatIndex);
        resumeFromManage = true;
        log.info(
          `Resuming from Manage Subscription for ${email} (TIN=${tin}) — skipping Sign Up and Account Setup`
        );
        return;
      }
      if (saved?.email && !saved.tin) {
        email = saved.email;
        password = FIRST_SUB_PASSWORD;
        uatIndex = saved.uatIndex;
        resumeFromSignIn = true;
        log.info(`Reusing registered account ${email} (uatIndex=${uatIndex}) — skipping Sign Up`);
        return;
      }

      let registered = false;
      const envStart = Number(process.env.UAT_START_INDEX);
      const startIndex =
        Number.isFinite(envStart) && envStart >= 1
          ? envStart
          : nextUfreeStartIndex(saved);
      log.info(`Starting ufree signup pool from index ${String(startIndex).padStart(3, '0')}`);

      for (let i = startIndex; i <= UFREE_MAX_INDEX; i++) {
        const candidate = buildUfreeEmail(i);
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
            (response?.ok() ?? false) || /email-confirmation/i.test(signupPage.page.url());

          if (ok) {
            if (!/email-confirmation/i.test(signupPage.page.url())) {
              await signupPage.expectSuccessfulRegistration(candidate);
            }
            email = candidate;
            uatIndex = i;
            password = FIRST_SUB_PASSWORD;
            saveDirectUserFreeTrialUser({
              email,
              uatIndex,
              savedAt: new Date().toISOString(),
            });
            registered = true;
            log.pass(`Sign Up successful for ${email} (uatIndex=${uatIndex})`);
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
        'Unable to register any mayur.telke+ufreeNNN@perennialsys.com account'
      ).toBeTruthy();
    });

    await loggedStep(
      'Post-signup wait — manual email confirmation is required before Sign In',
      async () => {
        if (resumeFromManage || resumeFromSignIn) {
          log.info(`Resuming for ${email} — skipping email confirmation wait`);
          return;
        }
        log.info(
          `Confirm email for ${email} in the inbox now (expected manual step; waiting up to 90s)`
        );
        await new Promise<void>((resolve) => setTimeout(resolve, 90_000));
      }
    );

    if (!resumeFromManage) {
      await loggedStep('Sign In → setup-account (not login→dashboard)', async () => {
        const loginRes = await signInPage.signInToSetupAccount({ email, password });
        expect(signInPage.page.url()).toContain(OMAN_LOGIN_HOST);
        expect([200, 201]).toContain(loginRes.status());
        log.pass('Login successful');

        if (!/setup-account/i.test(page.url())) {
          await page.goto(`https://${OMAN_LOGIN_HOST}/setup-account`, {
            waitUntil: 'domcontentloaded',
            timeout: envConfig.navigationTimeout,
          });
        }
        await accountSetupPage.expectSetupAccountLoaded();
      });

      await loggedStep('Account Setup — billing, address, partner, Free Trial', async () => {
        organizationName = organizationNameForFirstSub(uatIndex);
        tin = generateUniqueTin(`DIRECT_USER_FREE_TRIAL_UAT_${uatIndex}`);
        expect(tin).toMatch(TIN_PATTERN);

        await accountSetupPage.fillBillingAndValidate({
          tin,
          organizationName,
          mobile: FIRST_SUB_MOBILE,
        });
        await accountSetupPage.expectValidationSuccess();
        persistUsedTin(tin, `DIRECT_USER_FREE_TRIAL_UAT_${uatIndex}`);

        await accountSetupPage.fillRegisteredAddress(FIRST_SUB_ADDRESS);
        await accountSetupPage.checkSameAsRegisteredAddress();
        await accountSetupPage.expectBusinessAddressMatches(FIRST_SUB_ADDRESS);
        await accountSetupPage.fillAndVerifyPartnerCode(FIRST_SUB_PARTNER_CODE);
        await accountSetupPage.expectPartnerVerified();

        await expect(
          accountSetupPage.startFreeTrialButton,
          'Free Trial should be available on the last Account Setup step'
        ).toBeVisible({ timeout: envConfig.defaultTimeout });

        await accountSetupPage.clickStartFreeTrial();
        const confirm = page.getByRole('button', { name: /^(yes|confirm|ok|start)$/i });
        if (await confirm.first().isVisible().catch(() => false)) {
          await confirm.first().click();
        }
        await page
          .waitForURL(/business-dashboard|dashboard|manage-subscription/i, {
            timeout: envConfig.navigationTimeout,
          })
          .catch(() => undefined);
        expect(
          /setup-account/i.test(page.url()) === false ||
            (await page.getByText(/free trial|active|activated/i).first().isVisible().catch(() => false)),
          'Free Trial did not activate the subscription'
        ).toBeTruthy();

        updateDirectUserFreeTrialUser({
          tin,
          organizationName,
          freeTrialActivated: true,
        });
        log.data('TIN', tin);
        log.data('Organization', organizationName);
        log.pass('Account Setup completed successfully');
        log.pass('Free Trial activated successfully');
      });
    }

    await loggedStep('User Portal — Manage Subscription Add-On Quantity', async () => {
      const manage = new ManageSubscriptionPage(page);

      if (resumeFromManage) {
        const userContext = await browser.newContext();
        const userPage = await userContext.newPage();
        const userSignIn = new SignInPage(userPage);
        const userManage = new ManageSubscriptionPage(userPage);
        try {
          await userPage.context().addInitScript(() => {
            try {
              localStorage.setItem('i18nextLng', 'en');
              localStorage.setItem('language', 'en');
              localStorage.setItem('selectedLanguage', 'en');
              sessionStorage.setItem('languageSelected', 'true');
            } catch {
              /* ignore */
            }
          });
          await userSignIn.reloginAfterMarkPayment({ email, password });
          expect(userSignIn.page.url()).toContain(OMAN_LOGIN_HOST);
          log.pass('Login successful');
          await readAndLogFreeTrialAddOns(userPage, userSignIn, userManage);
        } finally {
          await userContext.close();
        }
        return;
      }

      await readAndLogFreeTrialAddOns(page, signInPage, manage);
    });
  });
});

async function readAndLogFreeTrialAddOns(
  userPage: import('@playwright/test').Page,
  userSignIn: SignInPage,
  manage: ManageSubscriptionPage
): Promise<void> {
  await manage.dismissActivationPendingIfPresent();

  await loggedStep('Release Notes — wait for popup and Cancel if displayed', async () => {
    const latestUpdate = userPage.getByRole('heading', { name: /^Latest Update$/i });
    const shown = await latestUpdate
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false);
    if (shown) {
      const cancelBtn = userPage
        .locator('.latest-update-modal')
        .getByRole('button', { name: 'Cancel', exact: true })
        .or(userPage.getByRole('button', { name: 'Cancel', exact: true }));
      await cancelBtn
        .last()
        .evaluate((el: HTMLElement) => el.click())
        .catch(async () => {
          await cancelBtn.last().click({ force: true });
        });
    }
    await manage.dismissReleaseNotesIfPresent(2_000);
  });

  if (!/business-dashboard|manage-subscription/i.test(userPage.url())) {
    await userSignIn.expectDashboardLoaded().catch(async () => {
      await manage.dismissActivationPendingIfPresent();
      await userPage.goto(`${envConfig.baseURL}/business-dashboard`, {
        waitUntil: 'domcontentloaded',
      });
    });
  }

  await manage.openViaSettings();
  await manage.expectManageSubscriptionPageLoaded();
  log.pass('Manage Subscription is accessible');

  await manage.expandProductDetails(CREATE_SUBSCRIPTION_VALUES.product);
  await manage.expectStatusActive().catch(() => {
    log.info('Subscription status is not Active yet — Add-On values will still be read');
  });

  const displayed = await manage.getDisplayedAddonValues();
  expect(displayed.apiCount, 'API Add-On Quantity should be displayed').toBeTruthy();
  expect(displayed.userCount, 'User Add-On Quantity should be displayed').toBeTruthy();
  expect(displayed.businessUnit, 'Business Add-On Quantity should be displayed').toBeTruthy();

  log.info(`[FREE TRIAL] API Add-On Quantity: ${displayed.apiCount}`);
  log.info(`[FREE TRIAL] User Add-On Quantity: ${displayed.userCount}`);
  log.info(`[FREE TRIAL] Business Add-On Quantity: ${displayed.businessUnit}`);
  log.pass('Free Trial subscription displayed and Add-On Quantity values retrieved');
}
