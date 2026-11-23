/**
 * Oman Partner — Bulk Deal Lead Free Trial Subscription.
 *
 * Same Bulk Deal Lead → Sign Up → Account Setup flow as
 * bulk-deal-lead-registration-and-subscription-activation.spec.ts
 * through Account Setup. Last step clicks Free Trial (not paid Submit).
 *
 * Chrome only. Does not modify the paid Bulk Deal spec or Support Master Code.
 */

import { test } from '../../../../Helpers/subscription/subscriptionTest';
import {
  OmanBulkDealLeadFlow,
  generateLeadData,
  verifyOmanLeadData,
  verifySameLeadData,
} from '../../../../Helpers/subscription/partner/omanBulkDealLeadFlow';
import { withOmanUserContext } from '../../../../Helpers/subscription/partner/omanUserContext';
import {
  OMAN_BULK_DEAL_FREE_TRIAL_STATE_FILE,
  resolveOmanBulkDealResume,
  saveOmanBulkDealProgress,
  type OmanBulkDealLead,
} from '../../../../testData/subscription/partner/omanBulkDealLeadTestData';
import { log } from '../../../../utils/subscription/logger';

const FREE_TRIAL_STATE = OMAN_BULK_DEAL_FREE_TRIAL_STATE_FILE;

test.describe('Oman Partner — Bulk Deal Free Trial Subscription', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'Chrome only');
  });

  test('Add Bulk Deal Lead → Sign Up → Account Setup → Free Trial → Manage Subscription Add-Ons', async ({
    page,
    browser,
    partnerSignInPage,
  }) => {
    test.setTimeout(25 * 60_000);

    const flow = new OmanBulkDealLeadFlow(page, partnerSignInPage);
    const resume = resolveOmanBulkDealResume(FREE_TRIAL_STATE);

    let lead: OmanBulkDealLead;
    if (resume.mode === 'fresh') {
      await flow.loginAsOmanPartner();
      lead = generateLeadData();
      await flow.createBulkDealLead(lead);
    } else {
      lead = resume.lead as OmanBulkDealLead;
      log.info(
        `Resuming Free Trial flow — same Lead Email ${lead.email}, same Oman TIN ${lead.tin}`
      );
    }

    const leadEmail = lead.email;
    const omanTin = lead.tin;
    const organizationName = lead.organizationName;
    const leadSuffix = lead.suffix;

    verifyOmanLeadData(lead);
    verifySameLeadData(lead, leadEmail, omanTin, organizationName);

    await withOmanUserContext(browser, async (userPage) => {
      if (resume.mode === 'fresh') {
        await flow.completeLeadSignUp(userPage, lead);
        saveOmanBulkDealProgress(lead, 'signup', FREE_TRIAL_STATE);
        await flow.waitForEmailConfirmation();
      } else if (resume.mode === 'signIn') {
        log.step('Skipping Sign Up and email wait — using the same confirmed Lead Email');
        log.data('Sign Up email (same as Lead Email)', leadEmail);
        log.data('Oman TIN (same as Add Lead)', omanTin);
        log.pass('Sign Up already completed — continuing from Sign In');
      }

      if (resume.mode !== 'partnerActivate') {
        verifySameLeadData(lead, leadEmail, omanTin, organizationName);
        await flow.completeAccountSetup(userPage, lead, { activateWith: 'freeTrial' });
        saveOmanBulkDealProgress(lead, 'accountSetup', FREE_TRIAL_STATE);
        await flow.verifyFreeTrialAddOnQuantities(userPage);
      } else {
        verifySameLeadData(lead, leadEmail, omanTin);
        await flow.reloginAsLeadAccount(userPage, lead);
        await flow.verifyFreeTrialAddOnQuantities(userPage);
      }
    });

    saveOmanBulkDealProgress(lead, 'completed', FREE_TRIAL_STATE);
    log.info(`Completed Bulk Deal Free Trial flow for suffix ${leadSuffix}`);
  });
});
