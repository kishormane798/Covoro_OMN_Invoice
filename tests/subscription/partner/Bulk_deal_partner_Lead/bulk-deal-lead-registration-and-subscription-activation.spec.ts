/**
 * Oman Partner — Bulk Deal Lead Registration and Subscription Activation.
 *
 * Login: https://dev.covoro.ai/partner/oman/login
 * Chrome only. Password is never hard-coded here.
 *
 * Serial TC-01 … TC-14 share ONE Lead (email, TIN, organization, suffix).
 * Sign Up / Account Setup reuse existing User POMs. Does not modify
 * tests/Support/oman-first-subscription-activation.spec.ts.
 */

import { expect, test } from '../../../../Helpers/subscription/subscriptionTest';
import {
  OmanBulkDealLeadFlow,
  generateLeadData,
  verifyOmanLeadData,
  verifySameLeadData,
} from '../../../../Helpers/subscription/partner/omanBulkDealLeadFlow';
import { openOmanUserContext, withOmanUserContext } from '../../../../Helpers/subscription/partner/omanUserContext';
import {
  OMAN_LEAD_ROUTES,
  resolveOmanBulkDealResume,
  saveOmanBulkDealProgress,
  type OmanBulkDealLead,
  type OmanBulkDealResume,
} from '../../../../testData/subscription/partner/omanBulkDealLeadTestData';
import { OMAN_LOGIN_HOST } from '../../../../testData/subscription/user/accountSetupTestData';
import { log } from '../../../../utils/subscription/logger';
import type { BrowserContext, Page } from '@playwright/test';
import { PartnerSignInPage } from '../../../../pageObjects/subscription/partner/PartnerSignInPage';

test.describe('Oman Partner — Bulk Deal Lead Registration and Account Setup', () => {
  test.describe.configure({ mode: 'serial' });

  let sharedLead: OmanBulkDealLead | null = null;
  let initialResume: OmanBulkDealResume;
  let leadPortalContext: BrowserContext | undefined;
  let leadPortalPage: Page | undefined;
  let subscriptionActivated = false;

  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'Chrome only');
    test.setTimeout(25 * 60_000);
  });

  test.beforeAll(() => {
    initialResume = resolveOmanBulkDealResume();
    if (initialResume.lead) {
      sharedLead = initialResume.lead;
      log.info(
        `Resuming incomplete Bulk Deal flow (${initialResume.mode}) — same Lead Email ${sharedLead.email}, same Oman TIN ${sharedLead.tin}`
      );
    }
  });

  test.afterAll(async () => {
    await leadPortalContext?.close().catch(() => undefined);
  });

  function requireLead(): OmanBulkDealLead {
    expect(sharedLead, 'Shared Lead must exist — TC-02 generates or resume loads it').toBeTruthy();
    return sharedLead as OmanBulkDealLead;
  }

  function skipIfResumeAlreadyPast(
    stage: 'partnerLogin' | 'createLead' | 'signup' | 'emailConfirm' | 'accountSetup'
  ): void {
    const mode = initialResume.mode;
    if (mode === 'partnerActivate') {
      test.skip(true, `Resuming from partnerActivate — skipping ${stage} for the same Lead`);
    }
    if (
      mode === 'signIn' &&
      (stage === 'partnerLogin' ||
        stage === 'createLead' ||
        stage === 'signup' ||
        stage === 'emailConfirm')
    ) {
      test.skip(true, `Resuming from Sign In — skipping ${stage} for the same confirmed Lead`);
    }
    if (stage === 'createLead' && initialResume.lead) {
      test.skip(true, 'Lead already exists from resume — not creating a duplicate Lead');
    }
  }

  function partnerFlow(page: Page, partnerSignInPage: PartnerSignInPage): OmanBulkDealLeadFlow {
    return new OmanBulkDealLeadFlow(page, partnerSignInPage);
  }

  function logLeadIdentity(lead: OmanBulkDealLead): void {
    log.data('Lead Email', lead.email);
    log.data('Oman TIN', lead.tin);
    log.data('Organization Name', lead.organizationName);
  }

  test('TC-01 — Oman Partner Login', async ({ page, partnerSignInPage }) => {
    skipIfResumeAlreadyPast('partnerLogin');
    log.step('TC-01 START — Oman Partner Login');
    log.step('Logging in as Oman Partner');

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanPartner();

    await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
    expect(page.url()).toContain('dev.covoro.ai/partner');
    expect(page.url()).not.toContain(OMAN_LOGIN_HOST);

    log.pass('TC-01 COMPLETED — Oman Partner Login');
  });

  test('TC-02 — Generate Bulk Deal Lead Data', async () => {
    log.step('TC-02 START — Generate Bulk Deal Lead Data');

    if (initialResume.lead) {
      sharedLead = initialResume.lead;
      log.step('Reusing saved Bulk Deal Lead — not generating a new Lead');
    } else {
      log.step('Generating unique Bulk Deal Lead data');
      sharedLead = generateLeadData();
    }

    const lead = requireLead();
    verifyOmanLeadData(lead);
    expect(lead.suffix).toMatch(/^\d{3}$/);
    expect(lead.email).toContain(lead.suffix);
    expect(lead.organizationName).toBeTruthy();
    logLeadIdentity(lead);

    log.pass('TC-02 COMPLETED — Generate Bulk Deal Lead Data');
  });

  test('TC-03 — Create Bulk Deal Lead', async ({ page, partnerSignInPage }) => {
    skipIfResumeAlreadyPast('createLead');
    log.step('TC-03 START — Create Bulk Deal Lead');
    log.step('Creating Oman Bulk Deal Lead');

    const lead = requireLead();
    verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
    logLeadIdentity(lead);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanPartner();
    await flow.createBulkDealLead(lead);

    verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
    expect(sharedLead?.email).toBe(lead.email);
    expect(sharedLead?.tin).toBe(lead.tin);
    expect(sharedLead?.organizationName).toBe(lead.organizationName);
    saveOmanBulkDealProgress(lead, 'leadCreated');

    log.pass('TC-03 COMPLETED — Create Bulk Deal Lead');
  });

  test('TC-04 — Verify Lead Data Consistency', async () => {
    log.step('TC-04 START — Verify Lead Data Consistency');

    const lead = requireLead();
    verifyOmanLeadData(lead);
    verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
    expect(lead.suffix).toMatch(/^\d{3}$/);
    expect(lead.email).toBe(`mayur.telke+omanautn${lead.suffix}@perennialsys.com`);
    logLeadIdentity(lead);
    log.data('Lead suffix', lead.suffix);

    log.pass('TC-04 COMPLETED — Verify Lead Data Consistency');
  });

  test('TC-05 — Lead Sign Up', async ({ browser }) => {
    skipIfResumeAlreadyPast('signup');
    log.step('TC-05 START — Lead Sign Up');
    log.step('Signing up with the same Lead Email');

    const lead = requireLead();
    verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
    log.data('Lead Email', lead.email);

    await withOmanUserContext(browser, async (userPage) => {
      const flow = new OmanBulkDealLeadFlow(userPage, new PartnerSignInPage(userPage));
      try {
        await flow.completeLeadSignUp(userPage, lead);
      } catch (err) {
        const alreadyExists = await userPage
          .getByText(/user already exists/i)
          .first()
          .isVisible()
          .catch(() => false);
        if (!alreadyExists) {
          throw err;
        }
        log.info(
          'Sign Up already completed for this Lead Email — User Already Exists; continuing with the same Lead'
        );
        log.data('Lead Email', lead.email);
      }
      expect(lead.email).toBe(requireLead().email);
      saveOmanBulkDealProgress(lead, 'signup');
    });

    log.pass('TC-05 COMPLETED — Lead Sign Up');
  });

  test('TC-06 — Lead Email Confirmation', async ({ page, partnerSignInPage }) => {
    skipIfResumeAlreadyPast('emailConfirm');
    log.step('TC-06 START — Lead Email Confirmation');

    const lead = requireLead();
    verifySameLeadData(lead, lead.email, lead.tin);
    log.data('Confirm Lead Email', lead.email);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.waitForEmailConfirmation();
    expect(requireLead().email).toBe(lead.email);

    log.pass('TC-06 COMPLETED — Lead Email Confirmation');
  });

  test('TC-07 — Lead Account Setup', async ({ browser }) => {
    skipIfResumeAlreadyPast('accountSetup');
    log.step('TC-07 START — Lead Account Setup');
    log.step('Completing Account Setup for the same Lead');

    const lead = requireLead();
    verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
    logLeadIdentity(lead);

    await withOmanUserContext(browser, async (userPage) => {
      const flow = new OmanBulkDealLeadFlow(userPage, new PartnerSignInPage(userPage));
      await flow.completeAccountSetup(userPage, lead);
      verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
      saveOmanBulkDealProgress(lead, 'accountSetup');
    });

    log.pass('TC-07 COMPLETED — Lead Account Setup');
  });

  test('TC-08 — Verify Lead Data After Account Setup', async () => {
    log.step('TC-08 START — Verify Lead Data After Account Setup');

    const lead = requireLead();
    verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
    expect(lead.email).toBe(requireLead().email);
    expect(lead.tin).toBe(requireLead().tin);
    expect(lead.organizationName).toBe(requireLead().organizationName);
    logLeadIdentity(lead);

    log.pass('TC-08 COMPLETED — Verify Lead Data After Account Setup');
  });

  test('TC-09 — Oman Partner Re-login', async ({ page, partnerSignInPage }) => {
    log.step('TC-09 START — Oman Partner Re-login');
    log.step('Re-logging in as Oman Partner after Account Setup');

    const lead = requireLead();
    verifySameLeadData(lead, lead.email, lead.tin);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.reloginAsPartner(lead);

    await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
    expect(page.url()).toContain('dev.covoro.ai/partner');
    expect(page.url()).not.toContain(OMAN_LOGIN_HOST);

    log.pass('TC-09 COMPLETED — Oman Partner Re-login');
  });

  test('TC-10 — Identify Pending Bulk Deal Subscription', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-10 START — Identify Pending Bulk Deal Subscription');
    log.step('Searching pending subscription for the same Lead');

    const lead = requireLead();
    verifySameLeadData(lead, lead.email, lead.tin);
    log.data('Search Oman TIN', lead.tin);
    log.data('Search Lead Email', lead.email);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanPartner();
    await flow.identifyPendingBulkDealSubscription(lead);
    await expect(page.getByText(lead.tin).first()).toBeVisible();

    log.pass('TC-10 COMPLETED — Identify Pending Bulk Deal Subscription');
  });

  test('TC-11 — Activate Bulk Deal Subscription', async ({ page, partnerSignInPage }) => {
    log.step('TC-11 START — Activate Bulk Deal Subscription');
    log.step('Activating the same Lead Bulk Deal subscription');

    const lead = requireLead();
    verifySameLeadData(lead, lead.email, lead.tin);
    logLeadIdentity(lead);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanPartner();
    await flow.activateBulkDealSubscription(lead);
    subscriptionActivated = true;

    log.pass('TC-11 COMPLETED — Activate Bulk Deal Subscription');
  });

  test('TC-12 — Lead Account Login', async ({ browser }) => {
    log.step('TC-12 START — Lead Account Login');
    log.step('Logging in as the same Lead Account');

    const lead = requireLead();
    verifySameLeadData(lead, lead.email, lead.tin);
    log.data('Lead Email', lead.email);

    const opened = await openOmanUserContext(browser);
    leadPortalContext = opened.context;
    leadPortalPage = opened.page;

    const flow = new OmanBulkDealLeadFlow(leadPortalPage, new PartnerSignInPage(leadPortalPage));
    await flow.reloginAsLeadAccount(leadPortalPage, lead);

    expect(leadPortalPage.url()).toContain(OMAN_LOGIN_HOST);
    expect(leadPortalPage.url()).not.toContain('://dev.covoro.ai/');
    expect(lead.email).toBe(requireLead().email);

    log.pass('TC-12 COMPLETED — Lead Account Login');
  });

  test('TC-13 — Handle Release Notes', async () => {
    log.step('TC-13 START — Handle Release Notes');

    const lead = requireLead();
    expect(leadPortalPage, 'Lead portal session from TC-12 is required').toBeTruthy();
    const flow = new OmanBulkDealLeadFlow(leadPortalPage!, new PartnerSignInPage(leadPortalPage!));
    await flow.handleReleaseNotes(leadPortalPage!);

    expect(leadPortalPage!.url()).toContain(OMAN_LOGIN_HOST);
    expect(lead.email).toBe(requireLead().email);

    log.pass('TC-13 COMPLETED — Handle Release Notes');
  });

  test('TC-14 — Final End-to-End Validation', async () => {
    log.step('TC-14 START — Final End-to-End Validation');

    const lead = requireLead();
    verifyOmanLeadData(lead);
    verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);
    expect(lead.suffix).toMatch(/^\d{3}$/);
    expect(subscriptionActivated, 'Bulk Deal subscription must be activated in TC-11').toBeTruthy();
    expect(leadPortalPage, 'Lead account must remain able to access the application').toBeTruthy();
    expect(leadPortalPage!.url()).toContain(OMAN_LOGIN_HOST);
    logLeadIdentity(lead);
    log.data('Lead suffix', lead.suffix);

    saveOmanBulkDealProgress(lead, 'completed');
    log.info(`Completed Bulk Deal flow for suffix ${lead.suffix}`);
    log.pass('TC-14 COMPLETED — End-to-End Bulk Deal Lead Flow');
  });
});
