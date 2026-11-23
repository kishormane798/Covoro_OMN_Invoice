/**
 * Oman Partner — Upgrade Free Trial for Bulk Deal Client.
 *
 * Bulk Deal Partner Add Lead → client Sign Up → Free Trial → login again
 * → Upgrade Now → Partner Manage Subscriptions (Pending Subscription,
 * Create Subscription, Activate) → client Status Active.
 * After Upgrade Now the partner does not open Manage Lead.
 *
 * Reuses OmanBulkDealLeadFlow / POMs from bulk-deal-free-trial-subscription
 * and bulk-deal-lead-registration-and-subscription-activation.
 * Chrome only. Does not modify those specs or Support Master.
 */

import { expect, test } from '../../../../Helpers/subscription/subscriptionTest';
import {
  OmanBulkDealLeadFlow,
  generateLeadData,
  verifyOmanLeadData,
  verifySameLeadData,
} from '../../../../Helpers/subscription/partner/omanBulkDealLeadFlow';
import { withOmanUserContext } from '../../../../Helpers/subscription/partner/omanUserContext';
import {
  OMAN_LEAD_ROUTES,
  leadFromResumeState,
  loadOmanBulkDealLeadState,
  omanBulkDealPartnerCredentials,
  saveOmanBulkDealProgress,
  type OmanBulkDealLead,
} from '../../../../testData/subscription/partner/omanBulkDealLeadTestData';
import { ManageSubscriptionPage } from '../../../../pageObjects/subscription/user/ManageSubscriptionPage';
import { SignInPage } from '../../../../pageObjects/subscription/user/SignInPage';
import { OMAN_LOGIN_HOST } from '../../../../testData/subscription/user/accountSetupTestData';
import { FIRST_SUB_PASSWORD } from '../../../../testData/subscription/user/firstSubscriptionActivationTestData';
import { envConfig } from '../../../../utils/subscription/env';
import { log } from '../../../../utils/subscription/logger';
import type { Page } from '@playwright/test';
import { PartnerSignInPage } from '../../../../pageObjects/subscription/partner/PartnerSignInPage';

const UPGRADE_STATE_FILE = 'oman-bulk-deal-free-trial-upgrade-state.json';

async function runNamedStep<T>(
  step: string,
  actionName: string,
  successMessage: string,
  action: () => Promise<T>
): Promise<T> {
  console.log(`[STEP ${step}] ACTION: ${actionName}`);
  log.step(`[STEP ${step}] ACTION: ${actionName}`);
  try {
    const result = await action();
    console.log(`[STEP ${step}] SUCCESS: ${successMessage}`);
    log.pass(`[STEP ${step}] SUCCESS: ${successMessage}`);
    return result;
  } catch (error) {
    console.error(`[STEP ${step}] FAILED: ${actionName}`);
    log.warn(`[STEP ${step}] FAILED: ${actionName}`);
    throw error;
  }
}

async function readVisibleSubscriptionStatus(page: Page): Promise<string> {
  const headingStatus = page.getByRole('heading', {
    name: /^(Pending Activation|Active(?: Subscription)?|Free Trial|Free)$/i,
  });
  if (await headingStatus.first().isVisible().catch(() => false)) {
    return (await headingStatus.first().innerText()).replace(/\s+/g, ' ').trim();
  }
  const status = page.getByText(/Status:\s*\S+/i).first();
  if (await status.isVisible().catch(() => false)) {
    return (await status.innerText()).replace(/\s+/g, ' ').trim();
  }
  const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  const match =
    body.match(/Subscription Status\s+(Pending Activation|Active(?: Subscription)?|Free Trial|Free)/i) ||
    body.match(/Status:\s*([A-Za-z][A-Za-z\s-]*)/i);
  return match?.[0]?.trim() || 'not found';
}

async function loginBulkDealPartner(
  flow: OmanBulkDealLeadFlow,
  partnerSignInPage: PartnerSignInPage,
  page: Page
): Promise<void> {
  await flow.addLeadPage.gotoOmanPartnerLogin();
  await expect(page).toHaveURL(OMAN_LEAD_ROUTES.login);
  const creds = omanBulkDealPartnerCredentials();
  log.data('Bulk Deal Partner Email', creds.email);
  await partnerSignInPage.login(creds);
  await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard, {
    timeout: envConfig.navigationTimeout,
  });
  await partnerSignInPage.expectPartnerDashboard();
  await flow.addLeadPage.dismissReleaseNotesIfPresent();
}

async function completeUpgradeNow(page: Page, manage: ManageSubscriptionPage): Promise<string> {
  await manage.dismissActivationPendingIfPresent();
  await manage.dismissReleaseNotesIfPresent(8_000);
  if (!/business-dashboard|manage-subscription/i.test(page.url())) {
    await page.goto(`https://${OMAN_LOGIN_HOST}/business-dashboard`, {
      waitUntil: 'domcontentloaded',
      timeout: envConfig.navigationTimeout,
    });
  }
  await manage.openViaSettings();
  await manage.expectManageSubscriptionPageLoaded();
  await manage.expandProductDetails('E-INVOICE');

  const pendingActivation = page.getByRole('heading', { name: /^Pending Activation$/i });
  const before = await readVisibleSubscriptionStatus(page);
  log.data('Subscription status before Upgrade Now', before);

  if (await pendingActivation.isVisible().catch(() => false)) {
    log.pass('Upgrade already submitted — Subscription Status is Pending Activation');
    return 'Pending Activation';
  }

  const upgradeNow = page
    .getByRole('button', { name: /Upgrade Now/i })
    .or(page.getByRole('link', { name: /Upgrade Now/i }))
    .or(page.getByText(/Upgrade Now/i));
  await expect(
    upgradeNow.first(),
    'Upgrade Now should be visible on Manage Subscription for a Free Trial account'
  ).toBeVisible({ timeout: envConfig.defaultTimeout });
  await upgradeNow.first().click();

  const accept = page.getByRole('button', { name: /^Accept$/i });
  await expect(
    accept.first(),
    'Accept should be visible after clicking Upgrade Now'
  ).toBeVisible({ timeout: envConfig.defaultTimeout });
  await accept.first().click();

  const submitActivation = page.getByRole('button', { name: /Submit for Activation/i });
  if (await submitActivation.first().isVisible({ timeout: 8_000 }).catch(() => false)) {
    await submitActivation.first().click();
  }

  await expect(
    pendingActivation,
    'Subscription Status should be Pending Activation after Accept'
  ).toBeVisible({ timeout: envConfig.navigationTimeout });

  const after = await readVisibleSubscriptionStatus(page);
  log.data('Subscription status after Upgrade Now', after);
  return after;
}

test.describe('Oman Partner — Upgrade Free Trial for Bulk Deal Client', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'Chrome only');
  });

  test('TC-01 — Bulk Deal Add Lead, Free Trial, Upgrade Now, Partner Activate, verify Active', async ({
    page,
    browser,
    partnerSignInPage,
  }) => {
    test.setTimeout(40 * 60_000);

    log.step(
      'TC-01 START — Bulk Deal Partner Add Lead, client Free Trial, Upgrade Now, Partner Activate, Active'
    );

    const flow = new OmanBulkDealLeadFlow(page, partnerSignInPage);
    const resumeRequested = process.env.BULK_DEAL_UPGRADE_RESUME === '1';
    const saved = resumeRequested ? loadOmanBulkDealLeadState(UPGRADE_STATE_FILE) : null;
    const resumeAfterSignup = Boolean(saved?.signupCompleted);
    const resumeAfterFreeTrial = Boolean(saved?.accountSetupCompleted);

    let lead: OmanBulkDealLead;
    if (saved) {
      lead = leadFromResumeState(saved);
      log.info(
        `Resuming same Bulk Deal account ${lead.email} TIN ${lead.tin} (signup=${saved.signupCompleted}, freeTrial=${saved.accountSetupCompleted})`
      );
    } else {
      lead = generateLeadData();
      log.info(`New unique Bulk Deal account ${lead.email} TIN ${lead.tin}`);
    }

    verifyOmanLeadData(lead);
    verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
    log.data('Lead Email', lead.email);
    log.data('Oman TIN', lead.tin);
    log.data('Organization Name', lead.organizationName);

    if (!resumeAfterSignup) {
      await runNamedStep('01', 'Login to Bulk Deal Partner Account', 'Partner Login Successful', async () => {
        await loginBulkDealPartner(flow, partnerSignInPage, page);
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
        expect(page.url()).toContain('dev.covoro.ai/partner');
        expect(page.url()).not.toContain(OMAN_LOGIN_HOST);
      });

      await runNamedStep('02', 'Add a New Bulk Deal Lead', 'Bulk Deal Lead Created', async () => {
        await flow.createBulkDealLead(lead);
        verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
        saveOmanBulkDealProgress(lead, 'leadCreated', UPGRADE_STATE_FILE);
      });

      await withOmanUserContext(browser, async (userPage) => {
        await runNamedStep(
          '03',
          'Sign Up as the Same Lead',
          'Lead Sign Up Submitted',
          async () => {
            const userFlow = new OmanBulkDealLeadFlow(userPage, new PartnerSignInPage(userPage));
            await userFlow.completeLeadSignUp(userPage, lead);
            saveOmanBulkDealProgress(lead, 'signup', UPGRADE_STATE_FILE);
          }
        );
      });

      await runNamedStep(
        '04',
        'Wait 90 Seconds for Email Verification',
        'Completed 90-Second Email Verification Wait',
        async () => {
          await flow.waitForEmailConfirmation();
        }
      );
    } else {
      log.pass('Skipped STEPS 01–04 — continuing the same Sign Up account after email verification');
      log.data('Lead Email', lead.email);
      log.data('Oman TIN', lead.tin);
    }

    await withOmanUserContext(browser, async (userPage) => {
      const userFlow = new OmanBulkDealLeadFlow(userPage, new PartnerSignInPage(userPage));
      const userSignIn = new SignInPage(userPage);
      const manage = new ManageSubscriptionPage(userPage);

      if (!resumeAfterFreeTrial) {
        await runNamedStep(
          '05',
          'Activate Free Trial',
          'Free Trial Activated',
          async () => {
            verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
            try {
              await userFlow.completeAccountSetup(userPage, lead, { activateWith: 'freeTrial' });
            } catch (error) {
              if (/email-confirmation/i.test(userPage.url())) {
                throw new Error(
                  'Activate Free Trial: email confirmation still required for this Lead Email'
                );
              }
              throw error;
            }
            saveOmanBulkDealProgress(lead, 'accountSetup', UPGRADE_STATE_FILE);
            await userFlow.verifyFreeTrialAddOnQuantities(userPage);
          }
        );

        await runNamedStep(
          '06',
          'Log Out and Log In Again',
          'Client Re-login Successful',
          async () => {
            await userSignIn.logout().catch(() => undefined);
            await userFlow.reloginAsLeadAccount(userPage, lead);
            expect(userPage.url()).toContain(OMAN_LOGIN_HOST);
            expect(userPage.url()).not.toContain('://dev.covoro.ai/');
            await userFlow.handleReleaseNotes(userPage);
            await manage.dismissActivationPendingIfPresent();
            await manage.openViaSettings();
            await manage.expectManageSubscriptionPageLoaded();
            await manage.expandProductDetails('E-INVOICE');
            const status = await readVisibleSubscriptionStatus(userPage);
            log.data('Subscription status after re-login', status);
            expect(
              /free trial|free|pending activation|active/i.test(status),
              `Free Trial should remain accessible after re-login, actual ${status}`
            ).toBeTruthy();
          }
        );
      } else {
        log.pass('Skipped STEPS 05–06 — Free Trial already activated for this account');
        await userFlow.reloginAsLeadAccount(userPage, lead);
        await userFlow.handleReleaseNotes(userPage);
      }

      await runNamedStep('07', 'Upgrade Free Trial', 'Upgrade Now Completed', async () => {
        verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
        const upgradeStatus = await completeUpgradeNow(userPage, manage);
        log.data('Upgrade Now TIN', lead.tin);
        log.data('Upgrade Now status captured from UI', upgradeStatus);
        expect(
          /pending activation/i.test(upgradeStatus),
          `Upgrade request should be Pending Activation, actual ${upgradeStatus}`
        ).toBeTruthy();
      });
    });

    await runNamedStep(
      '08',
      'Login to Bulk Deal Partner Account',
      'Partner Re-login Successful',
      async () => {
        await loginBulkDealPartner(flow, partnerSignInPage, page);
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
      }
    );

    await runNamedStep(
      '09',
      'Partner Manage Subscriptions — Activate Subscription',
      'Partner Activation Submitted',
      async () => {
        verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
        log.data('Manage Subscriptions TIN', lead.tin);
        log.data('Manage Subscriptions Email', lead.email);
        await flow.activateBulkDealSubscription(lead);
      }
    );

    await withOmanUserContext(browser, async (userPage) => {
      const userFlow = new OmanBulkDealLeadFlow(userPage, new PartnerSignInPage(userPage));
      const manage = new ManageSubscriptionPage(userPage);

      await runNamedStep(
        '10',
        'Login to Client Account',
        'Client Login Successful',
        async () => {
          await userFlow.reloginAsLeadAccount(userPage, lead);
          await userFlow.handleReleaseNotes(userPage);
          expect(userPage.url()).toContain(OMAN_LOGIN_HOST);
        }
      );

      await runNamedStep(
        '11',
        'Verify Active Subscription',
        'Final Subscription Status Verified',
        async () => {
          await manage.dismissActivationPendingIfPresent();
          await manage.openViaSettings();
          await manage.expectManageSubscriptionPageLoaded();
          await manage.expandProductDetails('E-INVOICE');
          const actual = await readVisibleSubscriptionStatus(userPage);
          log.data('Final subscription status from UI', actual);
          const activeStatus = userPage
            .getByRole('heading', { name: /^Active(?: Subscription)?$/i })
            .or(userPage.getByText(/Status:\s*Active(?:\s+Subscription)?/i))
            .or(userPage.getByText(/Active\s+Subscription/i))
            .first();
          try {
            await expect(activeStatus).toBeVisible({ timeout: envConfig.navigationTimeout });
          } catch {
            throw new Error(
              `Verify Active Subscription: expected Active, actual ${actual}`
            );
          }
          await manage.expectStatusActive();
        }
      );
    });

    saveOmanBulkDealProgress(lead, 'completed', UPGRADE_STATE_FILE);
    log.pass(
      'TC-01 COMPLETED — Bulk Deal Free Trial, Upgrade Now, Partner Activate, Status Active'
    );
  });
});
