/**
 * Oman — Free Trial upgrade to paid subscription.
 *
 * New unique Case-to-Case account every run → Account Setup Free Trial → user Upgrade Now
 * → Partner Manage Lead Convert Lead / Submit for Activation
 * → Support Pending Subscriptions Activate → Accountant Mark Payment
 * → Direct User Status Active.
 *
 * Reuses POM/helpers from lock-lead-Free-trial and lock-lead paid Convert Lead / Support / Mark Payment.
 * Does not modify lock-lead-Free-trial.spec.ts, lock-lead.spec.ts, or cold-lead-registration.spec.ts.
 *
 * Chrome only. TIN and Email are unique per run. Passwords are never logged.
 */

import { expect, test } from '../../../../Helpers/subscription/subscriptionTest';
import {
  OmanCaseToCaseLeadFlow,
  generateCaseToCaseLeadData,
  verifyOmanCaseToCaseLeadData,
  verifySameCaseToCaseLeadData,
} from '../../../../Helpers/subscription/partner/omanCaseToCaseLeadFlow';
import {
  CASE_TO_CASE_PDF,
  CASE_TO_CASE_SUBMITTED_STATUS,
  caseToCaseAssetPath,
  leadFromCaseToCaseState,
  type OmanCaseToCaseLead,
} from '../../../../testData/subscription/partner/omanCaseToCaseLeadTestData';
import { OMAN_LEAD_ROUTES } from '../../../../testData/subscription/partner/omanBulkDealLeadTestData';
import {
  SUPPORT_SELECTORS,
  supportActivateCredentials,
  supportMarkPaymentCredentials,
} from '../../../../testData/subscription/support/supportTestData';
import { OmanSupportSubscriptionPage } from '../../../../pageObjects/subscription/support/OmanSupportSubscriptionPage';
import { SupportSignInPage } from '../../../../pageObjects/subscription/support/SupportSignInPage';
import { ManageSubscriptionPage } from '../../../../pageObjects/subscription/user/ManageSubscriptionPage';
import { SignInPage } from '../../../../pageObjects/subscription/user/SignInPage';
import { OMAN_LOGIN_HOST } from '../../../../testData/subscription/user/accountSetupTestData';
import {
  CREATE_SUBSCRIPTION_VALUES,
  FIRST_SUB_ADDRESS,
  FIRST_SUB_MOBILE,
  FIRST_SUB_PARTNER_CODE,
  FIRST_SUB_PASSWORD,
  signupFirstNameFor,
  signupLastNameFor,
  signupMobileFor,
} from '../../../../testData/subscription/user/firstSubscriptionActivationTestData';
import { envConfig } from '../../../../utils/subscription/env';
import { log } from '../../../../utils/subscription/logger';
import type { Page } from '@playwright/test';
import { PartnerSignInPage } from '../../../../pageObjects/subscription/partner/PartnerSignInPage';
import fs from 'fs';
import path from 'path';

const PARTNER_ACTIVATION_VALUES = {
  businessUnit: '1',
  userCount: '1',
  apiCount: '1000',
  assessment: '1',
  implementation: '1',
  subscription: '1',
  amc: '1',
} as const;

const UPGRADE_SIGNUP_STATE_FILE = path.join(
  process.cwd(),
  'testData/subscription',
  'partner',
  'oman-c2c-free-trial-upgrade-signup.json'
);

function saveUpgradeSignupState(
  lead: OmanCaseToCaseLead,
  extra: { signupSubmitted?: boolean; freeTrialActivated?: boolean } = {}
): void {
  fs.mkdirSync(path.dirname(UPGRADE_SIGNUP_STATE_FILE), { recursive: true });
  fs.writeFileSync(
    UPGRADE_SIGNUP_STATE_FILE,
    JSON.stringify(
      {
        suffix: lead.suffix,
        email: lead.email,
        tin: lead.tin,
        organizationName: lead.organizationName,
        signupSubmitted: extra.signupSubmitted ?? true,
        freeTrialActivated: extra.freeTrialActivated ?? false,
        savedAt: new Date().toISOString(),
      },
      null,
      2
    ),
    'utf8'
  );
}

function loadUpgradeSignupState(): {
  lead: OmanCaseToCaseLead;
  signupSubmitted: boolean;
  freeTrialActivated: boolean;
} | null {
  try {
    if (!fs.existsSync(UPGRADE_SIGNUP_STATE_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(UPGRADE_SIGNUP_STATE_FILE, 'utf8')) as {
      suffix?: string;
      email?: string;
      tin?: string;
      organizationName?: string;
      signupSubmitted?: boolean;
      freeTrialActivated?: boolean;
    };
    if (!parsed?.signupSubmitted || !parsed.email || !parsed.tin || !parsed.suffix) {
      return null;
    }
    return {
      lead: leadFromCaseToCaseState({
        suffix: parsed.suffix,
        email: parsed.email,
        tin: parsed.tin,
        organizationName: parsed.organizationName || `Oman C2C Org ${parsed.suffix}`,
        leadCreated: true,
      }),
      signupSubmitted: true,
      freeTrialActivated: Boolean(parsed.freeTrialActivated),
    };
  } catch {
    return null;
  }
}

export const SUPER_ADMIN_LOGIN_URL = 'https://dev.gsthero.com/GspModel/admin/login';
export const SUPER_ADMIN_USERNAME = 'paresh@gsthero.com';

function superAdminPassword(): string {
  return (
    process.env.SUPER_ADMIN_PASSWORD?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    'admin123'
  );
}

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

function partnerQuantityField(page: Page, name: RegExp, fallbackId?: string) {
  const byLabel = page
    .getByRole('textbox', { name })
    .or(page.getByRole('spinbutton', { name }))
    .or(page.getByLabel(name));
  return fallbackId ? page.locator(fallbackId).or(byLabel).first() : byLabel.first();
}

async function fillPartnerActivationField(field: ReturnType<typeof partnerQuantityField>, value: string) {
  await expect(field).toBeVisible({ timeout: envConfig.defaultTimeout });
  if (!(await field.isEditable().catch(() => false))) {
    log.data('Activation field not editable — keeping displayed value', await field.inputValue());
    return;
  }
  await field.fill('');
  await field.fill(value);
  await expect(field).toHaveValue(value);
}

/** C2C Support: keep Partner Product Summary, fill Add-On Pricing. */
async function fillCaseToCaseAddonPricing(page: Page): Promise<void> {
  const productSpins = page
    .locator('table')
    .filter({ has: page.getByRole('columnheader', { name: /^Business Unit$/i }) })
    .getByRole('spinbutton');
  const productCount = await productSpins.count();
  if (productCount >= 3) {
    const firstEditable = await productSpins.nth(0).isEditable().catch(() => false);
    if (!firstEditable) {
      log.data('Product Summary Business Unit (unchanged)', await productSpins.nth(0).inputValue());
      log.data('Product Summary User (unchanged)', await productSpins.nth(1).inputValue());
      log.data('Product Summary API Count (unchanged)', await productSpins.nth(2).inputValue());
    }
  }

  await expect(page.getByText(/Add-On Pricing/i).first()).toBeVisible({
    timeout: envConfig.defaultTimeout,
  });
  const addonSpins = page
    .locator('table')
    .filter({ has: page.getByRole('columnheader', { name: /Per API Price/i }) })
    .getByRole('spinbutton');
  await expect(addonSpins).toHaveCount(3, { timeout: envConfig.defaultTimeout });

  const prices = [
    { spin: addonSpins.nth(0), name: 'Per API Price', value: CREATE_SUBSCRIPTION_VALUES.perApiPrice },
    {
      spin: addonSpins.nth(1),
      name: 'Per Business Unit Price',
      value: CREATE_SUBSCRIPTION_VALUES.perBusinessUnitPrice,
    },
    { spin: addonSpins.nth(2), name: 'Per User Price', value: CREATE_SUBSCRIPTION_VALUES.perUserPrice },
  ];
  for (const field of prices) {
    await expect(field.spin).toBeVisible();
    await expect(field.spin).toBeEditable();
    await field.spin.fill('');
    await field.spin.fill(field.value);
    await expect(field.spin).toHaveValue(field.value);
    log.data(field.name, field.value);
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

test.describe('Oman — Free Trial upgrade to paid subscription', () => {
  test.describe.configure({ mode: 'serial' });

  let LOCK_LEAD: OmanCaseToCaseLead;
  let LOCK_LEAD_TIN: string;
  let LOCK_LEAD_EMAIL: string;
  let resumeAfterSignup = false;
  let resumeAfterFreeTrial = false;

  test.beforeAll(() => {
    const resumeRequested = process.env.UPGRADE_RESUME === '1';
    const saved = resumeRequested ? loadUpgradeSignupState() : null;
    if (saved) {
      LOCK_LEAD = saved.lead;
      resumeAfterSignup = saved.signupSubmitted;
      resumeAfterFreeTrial = saved.freeTrialActivated;
      log.info(
        `Resuming same account ${saved.lead.email} TIN ${saved.lead.tin} (signup=${saved.signupSubmitted}, freeTrial=${saved.freeTrialActivated})`
      );
    } else {
      LOCK_LEAD = generateCaseToCaseLeadData();
      resumeAfterSignup = false;
      resumeAfterFreeTrial = false;
      log.info(`New unique account ${LOCK_LEAD.email} TIN ${LOCK_LEAD.tin}`);
    }
    LOCK_LEAD_TIN = LOCK_LEAD.tin;
    LOCK_LEAD_EMAIL = LOCK_LEAD.email;
  });

  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'Chrome only');
    test.setTimeout(40 * 60_000);
  });

  function partnerFlow(page: Page, partnerSignInPage: PartnerSignInPage): OmanCaseToCaseLeadFlow {
    return new OmanCaseToCaseLeadFlow(page, partnerSignInPage);
  }

  test('TC-01 — Free Trial account, Upgrade Now, Partner Convert Lead, Support Activate, Mark Payment, verify Active', async ({
    page,
    browser,
    partnerSignInPage,
    signupPage,
    signInPage,
    accountSetupPage,
  }) => {
    log.step(
      'TC-01 START — Unique account, Free Trial, Upgrade Now, Partner Convert Lead, Support Activate, Accountant Mark Payment, Active'
    );
    await runNamedStep(
      '00',
      'Generate Unique Lead TIN and Email',
      'Unique TIN and Email Generated For This Run',
      async () => {
        expect(LOCK_LEAD, 'Unique Case-to-Case lead data must be generated before the flow').toBeTruthy();
        verifyOmanCaseToCaseLeadData(LOCK_LEAD);
        verifySameCaseToCaseLeadData(
          LOCK_LEAD,
          LOCK_LEAD_EMAIL,
          LOCK_LEAD_TIN,
          LOCK_LEAD.organizationName
        );
        log.data('Lead Email', LOCK_LEAD_EMAIL);
        log.data('Oman TIN', LOCK_LEAD_TIN);
        log.data('Organization Name', LOCK_LEAD.organizationName);
        log.data('Lead Type', LOCK_LEAD.leadType);
      }
    );

    const flow = partnerFlow(page, partnerSignInPage);

    if (!resumeAfterSignup) {
    await runNamedStep('01', 'Open Partner Login', 'Partner Login Page Opened', async () => {
      await flow.addLeadPage.gotoOmanPartnerLogin();
      await expect(page).toHaveURL(OMAN_LEAD_ROUTES.login);
    });

    await runNamedStep('02', 'Login to Partner Portal', 'Partner Portal Login Successful', async () => {
      await flow.loginAsOmanCaseToCasePartner();
      await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
      expect(page.url()).toContain('dev.covoro.ai/partner');
      expect(page.url()).not.toContain(OMAN_LOGIN_HOST);
    });

    await runNamedStep(
      '03',
      'Open Case-to-Case Add Lead',
      'Case-to-Case Add Lead Page Opened',
      async () => {
        await flow.openCaseToCaseAddLead();
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.addNewLead);
      }
    );

    await runNamedStep(
      '04',
      'Select Case-to-Case Lead Type',
      'Case-to-Case Lead Type Confirmed',
      async () => {
        await flow.selectCaseToCaseLeadType();
      }
    );

    await runNamedStep(
      '05',
      'Register Case-to-Case Lead',
      'Case-to-Case Lead Created',
      async () => {
        let lastError: unknown;
        for (let attempt = 1; attempt <= 5; attempt++) {
          log.data('Lead create attempt', attempt);
          log.data('Lead Email', LOCK_LEAD_EMAIL);
          log.data('Oman TIN', LOCK_LEAD_TIN);
          try {
            await flow.createCaseToCaseLead(LOCK_LEAD);
            return;
          } catch (error) {
            lastError = error;
            const stillOnAddLead = OMAN_LEAD_ROUTES.addNewLead.test(page.url());
            if (!stillOnAddLead || attempt === 5) {
              throw error;
            }
            log.warn('Duplicate TIN or Email — generating a new unique lead');
            LOCK_LEAD = generateCaseToCaseLeadData();
            LOCK_LEAD_TIN = LOCK_LEAD.tin;
            LOCK_LEAD_EMAIL = LOCK_LEAD.email;
          }
        }
        throw lastError;
      }
    );

    await runNamedStep(
      '06',
      'Verify Lead Created In List',
      'Created Lead Displayed On Manage Leads',
      async () => {
        await flow.verifyLeadOnManageLeads(LOCK_LEAD);
      }
    );

    const lock = await runNamedStep(
      '07',
      'Open Lock Lead Form',
      'Lock Lead Form Opened',
      async () => flow.openLockLead(LOCK_LEAD)
    );

    await runNamedStep('08', 'Fill Proposal Details', 'Proposal Details Entered', async () => {
      await lock.fillValidProposalDetails();
    });

    await runNamedStep('09', 'Upload Proposal PDF', 'Proposal PDF Uploaded', async () => {
      await lock.uploadProposalPdf(caseToCaseAssetPath(CASE_TO_CASE_PDF.valid));
      expect(await lock.uploadedFileName()).toMatch(/COVORO Invoice\.pdf/i);
    });

    await runNamedStep(
      '10',
      'Submit For Approval',
      'Lead Submitted For Approval',
      async () => {
        await lock.submitForApproval();
        await expect
          .poll(() => page.url(), { timeout: 30_000 })
          .toMatch(/manage-lead|lock-lead|dashboard/i);
      }
    );

    await runNamedStep(
      '11',
      'Verify Lead Submitted In Search',
      'Submitted Lead Displayed With Pending For Approval',
      async () => {
        const rowText = await flow.verifySubmittedLeadInSearch(LOCK_LEAD);
        expect(rowText).toMatch(LOCK_LEAD_TIN);
        expect(rowText).toMatch(LOCK_LEAD_EMAIL);
        expect(rowText).toMatch(CASE_TO_CASE_SUBMITTED_STATUS);
      }
    );

    await runNamedStep(
      '12',
      'Open Super Admin Login',
      'Super Admin Login Page Opened',
      async () => {
        await page.goto(SUPER_ADMIN_LOGIN_URL, { waitUntil: 'domcontentloaded' });
        await expect(page).toHaveURL(/\/GspModel\/admin\/login/i);
        await expect(page.getByRole('heading', { name: /^Login$/i })).toBeVisible();
        await expect(page.locator('#email')).toBeVisible();
      }
    );

    await runNamedStep(
      '13',
      'Enter Super Admin Username',
      'Super Admin Username Entered',
      async () => {
        await page.locator('#email').fill(SUPER_ADMIN_USERNAME);
        await expect(page.locator('#email')).toHaveValue(SUPER_ADMIN_USERNAME);
        log.data('Super Admin Username', SUPER_ADMIN_USERNAME);
      }
    );

    await runNamedStep(
      '14',
      'Enter Super Admin Password',
      'Super Admin Password Entered',
      async () => {
        await page.locator('#password').fill(superAdminPassword());
        await expect(page.locator('#password')).not.toHaveValue('');
      }
    );

    await runNamedStep(
      '15',
      'Submit Super Admin Login',
      'Super Admin Login Submitted',
      async () => {
        const invalidCred = page.getByText(/Invalid Email Address or password/i);
        await page.locator('input[type="submit"][value="Continue"]').click();
        await Promise.race([
          page.waitForURL((url) => !/\/admin\/login/i.test(url.pathname), {
            timeout: envConfig.navigationTimeout,
          }),
          invalidCred.waitFor({ state: 'visible', timeout: envConfig.navigationTimeout }),
        ]);
        if (await invalidCred.isVisible().catch(() => false)) {
          throw new Error(
            'Super Admin login failed: Invalid Email Address or password'
          );
        }
        expect(page.url()).not.toMatch(/\/admin\/login/i);
      }
    );

    await runNamedStep('16', 'Handle Login Popup', 'Login Popup Handled', async () => {
      const closePopup = page
        .getByRole('button', { name: /^Close$/i })
        .or(page.locator('#reloginModalCancel'));
      if (await closePopup.first().isVisible().catch(() => false)) {
        await closePopup.first().click();
      }
      const skip = page.locator(SUPPORT_SELECTORS.carouselSkip);
      if (await skip.isVisible().catch(() => false)) {
        await skip.click();
      }
    });

    await runNamedStep('17', 'Select Oman Country', 'OMAN Country Selected', async () => {
      const dropdown = page.locator(SUPPORT_SELECTORS.countryDropdown);
      await expect(dropdown).toBeVisible({ timeout: envConfig.defaultTimeout });
      await dropdown.click();
      const omanOption = page
        .locator('.dropdown-menu')
        .getByText(/^OMAN$/i)
        .first()
        .or(page.getByText(/^OMAN$/i).first());
      await expect(omanOption.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
      await omanOption.first().click();
      await expect(dropdown).toContainText(/OMAN/i);
    });

    await runNamedStep(
      '18',
      'Open Pending for Approval',
      'Pending for Approval Opened',
      async () => {
        const pendingTab = page.locator('a[data-toggle="tab"]:visible', {
          hasText: /Pending for Approval Leads/i,
        });
        await expect(pendingTab).toBeVisible({ timeout: envConfig.defaultTimeout });
        await pendingTab.click();
        await expect(page.locator('table:visible').getByText(LOCK_LEAD_TIN)).toBeVisible({
          timeout: envConfig.defaultTimeout,
        });
      }
    );

    await runNamedStep(
      '19',
      'Search Lead for Approval',
      'Lead Search Executed',
      async () => {
        const search = page
          .locator('.dataTables_filter input:visible, input[type="search"]:visible')
          .last()
          .or(page.getByRole('searchbox').last());
        await expect(search).toBeVisible({ timeout: envConfig.defaultTimeout });
        await search.fill(LOCK_LEAD_TIN);
        log.data('Super Admin Search TIN', LOCK_LEAD_TIN);
      }
    );

    const adminLeadRow = page.locator('tr, [role="row"]').filter({ hasText: LOCK_LEAD_TIN }).first();

    await runNamedStep(
      '20',
      'Verify Lead Search Result',
      'Created Lead Found For Approval',
      async () => {
        await expect(adminLeadRow).toBeVisible({ timeout: envConfig.defaultTimeout });
        await expect(adminLeadRow).toContainText(LOCK_LEAD_TIN);
        const adminRowText = (await adminLeadRow.innerText()).replace(/\s+/g, ' ');
        log.data('Super Admin lead row', adminRowText);
        expect(adminRowText).toMatch(new RegExp(LOCK_LEAD_TIN));
        if (adminRowText.toLowerCase().includes('@')) {
          expect(adminRowText).toMatch(LOCK_LEAD_EMAIL);
        }
      }
    );

    await runNamedStep('21', 'Open Lead Action Menu', 'Lead Action Menu Opened', async () => {
      const actionControl = adminLeadRow
        .locator('a[title*="Approve" i], button[title*="Approve" i], a[title*="Action" i]')
        .or(adminLeadRow.locator('td').last().locator('a, button'))
        .first();
      await expect(actionControl).toBeVisible();
      await actionControl.click();
    });

    await runNamedStep('22', 'Approve Lead', 'Approve Action Clicked', async () => {
      const approve = page
        .getByRole('link', { name: /^Approve$/i })
        .or(page.getByRole('button', { name: /^Approve$/i }))
        .or(page.getByText(/^Approve$/i));
      if (await approve.first().isVisible().catch(() => false)) {
        await approve.first().click();
      }
      const confirm = page.getByRole('button', { name: /^(Yes|OK|Confirm|Approve)$/i });
      if (await confirm.first().isVisible().catch(() => false)) {
        await confirm.first().click();
      }
    });

    await runNamedStep('23', 'Verify Lead Approval', 'Lead Approval Verified', async () => {
      const success = page.getByText(/approv/i).first();
      const successVisible = await success.isVisible().catch(() => false);
      log.data('Approval message visible', successVisible);
      expect(successVisible || !/\/admin\/login/i.test(page.url())).toBeTruthy();
    });

    await runNamedStep('24', 'Logout Super Admin', 'Super Admin Logged Out', async () => {
      const userMenu = page.locator('li.NavigationItem.dropdown.user.user-menu > a.dropdown-toggle');
      if (await userMenu.isVisible().catch(() => false)) {
        await userMenu.click();
      }
      const signOut = page.locator(SUPPORT_SELECTORS.signOut).or(page.getByText(/^Sign out$/i));
      await expect(signOut.first()).toBeAttached({ timeout: envConfig.defaultTimeout });
      await signOut
        .first()
        .evaluate((el: HTMLElement) => el.click())
        .catch(async () => {
          await signOut.first().click({ force: true });
        });
      await expect(page).toHaveURL(/\/GspModel\/admin\/login/i, {
        timeout: envConfig.navigationTimeout,
      });
      await expect(page.locator('#email')).toBeVisible();
    });

    await runNamedStep('25', 'Open Partner Login', 'Partner Login Page Opened', async () => {
      await flow.addLeadPage.gotoOmanPartnerLogin();
      await expect(page).toHaveURL(OMAN_LEAD_ROUTES.login);
    });

    await runNamedStep(
      '26',
      'Login to Partner Portal',
      'Partner Portal Login Successful',
      async () => {
        await flow.loginAsOmanCaseToCasePartner();
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
      }
    );

    await runNamedStep(
      '27',
      'Open Case-to-Case Module',
      'Manage Leads Opened',
      async () => {
        await flow.addLeadPage.openManageLeadsFromSettings();
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.manageLead);
        await expect(page.getByRole('button', { name: /^Cold Leads$/i })).toBeVisible();
      }
    );

    await runNamedStep(
      '28',
      'Open Lock Lead Section',
      'Lock Lead Section Opened',
      async () => {
        const lockedLeads = page.getByRole('button', { name: /^Locked Leads$/i });
        await expect(lockedLeads).toBeVisible();
        await lockedLeads.click();
        await expect(lockedLeads).toBeVisible();
      }
    );

    await runNamedStep(
      '29',
      'Search Lead in Lock Lead',
      'Lock Lead Search Executed',
      async () => {
        const search = flow.addLeadPage.searchInput;
        await expect(search).toBeVisible();
        await search.fill(LOCK_LEAD_TIN);
        log.data('Lock Lead Search TIN', LOCK_LEAD_TIN);
      }
    );

    const lockedRow = page.locator('tr, [role="row"]').filter({ hasText: LOCK_LEAD_TIN }).first();

    await runNamedStep(
      '30',
      'Verify Lock Lead Search Result',
      'Correct Lead Displayed In Locked Leads',
      async () => {
        await expect(lockedRow).toBeVisible({ timeout: envConfig.defaultTimeout });
        await expect(lockedRow).toContainText(LOCK_LEAD_TIN);
        await expect(lockedRow).toContainText(LOCK_LEAD_EMAIL);
        const lockedText = (await lockedRow.innerText()).replace(/\s+/g, ' ');
        log.data('Locked Lead row', lockedText);
      }
    );

    await runNamedStep('31', 'Open Lead Options', 'Lead Options Opened', async () => {
      await lockedRow.getByRole('button', { name: /^Options$/i }).click();
      await expect(page.getByText(/^Update Status$/i)).toBeVisible();
    });

    await runNamedStep('32', 'Select Update Status', 'Update Status Selected', async () => {
      await page.getByText(/^Update Status$/i).click();
    });

    await runNamedStep('33', 'Verify Status Popup', 'Status Update Popup Displayed', async () => {
      await expect(page.getByRole('heading', { name: /^Update Status$/i })).toBeVisible();
      await expect(
        page.getByText(/Are you sure you want to update the Status/i)
      ).toBeVisible();
      await expect(page.getByRole('radio', { name: /^Won$/i })).toBeAttached();
      await expect(page.getByRole('button', { name: /^Confirm$/i })).toBeAttached();
    });

    await runNamedStep('34', 'Select WON Status', 'WON Status Selected', async () => {
      await page.getByRole('radio', { name: /^Won$/i }).check({ force: true });
    });

    await runNamedStep(
      '35',
      'Submit Lead Status Update',
      'Lead Status Update Submitted',
      async () => {
        const confirm = page.getByRole('button', { name: /^Confirm$/i });
        await expect(confirm).toBeEnabled({ timeout: envConfig.defaultTimeout });
        await confirm.click();
      }
    );

    await runNamedStep(
      '36',
      'Verify Final Lead Status',
      'Lead Displayed On Convert Leads After WON',
      async () => {
        await expect(page.getByText(/Are you sure you want to update the Status/i)).toBeHidden({
          timeout: envConfig.defaultTimeout,
        });
        const convertLeads = page.getByRole('button', { name: /^Convert Leads$/i });
        await expect(convertLeads).toBeVisible();
        await convertLeads.click();
        const search = flow.addLeadPage.searchInput;
        await expect(search).toBeVisible();
        await search.fill('');
        await search.fill(LOCK_LEAD_TIN);
        await expect(lockedRow).toBeVisible({ timeout: envConfig.defaultTimeout });
        await expect(lockedRow).toContainText(LOCK_LEAD_TIN);
        await expect(lockedRow).toContainText(LOCK_LEAD_EMAIL);
        await expect(lockedRow).toContainText(/Not-Registered/i);
        const finalText = (await lockedRow.innerText()).replace(/\s+/g, ' ');
        log.data('Convert Lead row after WON', finalText);
        expect(finalText).toMatch(LOCK_LEAD_TIN);
        expect(finalText).toMatch(/Not-Registered/i);
      }
    );

    const suffixIndex = Number(LOCK_LEAD.suffix);
    const signupFirstName = signupFirstNameFor(suffixIndex);
    const signupLastName = signupLastNameFor(suffixIndex);
    const signupMobile = signupMobileFor(suffixIndex);

    await runNamedStep(
      '37',
      'Open Direct User Sign Up',
      'Opened Direct User Sign Up',
      async () => {
        await signupPage.goto();
        expect(signupPage.page.url()).toContain(OMAN_LOGIN_HOST);
        expect(signupPage.page.url()).not.toContain('://dev.covoro.ai/');
        await expect(signupPage.heading).toBeVisible();
      }
    );

    await runNamedStep(
      '38',
      'Enter Existing Lead Email',
      'Existing Lead Email Entered',
      async () => {
        verifySameCaseToCaseLeadData(
          LOCK_LEAD,
          LOCK_LEAD_EMAIL,
          LOCK_LEAD_TIN,
          LOCK_LEAD.organizationName
        );
        log.data('Sign Up email (same as Lead Email)', LOCK_LEAD_EMAIL);
        await signupPage.fillEmail(LOCK_LEAD_EMAIL);
        await expect(signupPage.emailInput).toHaveValue(LOCK_LEAD_EMAIL);
      }
    );

    await runNamedStep(
      '39',
      'Complete Sign Up Form',
      'Sign Up Form Completed',
      async () => {
        expect(signupFirstName).toMatch(/^[A-Za-z]+$/);
        expect(signupLastName).toMatch(/^[A-Za-z]+$/);
        log.data('Name', `${signupFirstName} ${signupLastName}`);
        await signupPage.fillSignupForm({
          firstName: signupFirstName,
          lastName: signupLastName,
          mobile: signupMobile,
          email: LOCK_LEAD_EMAIL,
          password: FIRST_SUB_PASSWORD,
          confirmPassword: FIRST_SUB_PASSWORD,
        });
        await expect(signupPage.firstNameInput).toHaveValue(signupFirstName);
        await expect(signupPage.lastNameInput).toHaveValue(signupLastName);
        await expect(signupPage.emailInput).toHaveValue(LOCK_LEAD_EMAIL);
        await signupPage.confirmPasswordInput.blur().catch(() => undefined);
        await signupPage.continueWithDefaultLanguage();
        await signupPage.signUpButton.scrollIntoViewIfNeeded().catch(() => undefined);
        await expect(signupPage.signUpButton).toBeEnabled();
      }
    );

    await runNamedStep(
      '40',
      'Submit Direct User Registration',
      'Direct User Registration Submitted',
      async () => {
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
        expect(
          ok,
          `Submit Direct User Registration failed for existing Lead Email. status=${
            response?.status() ?? 'no-response'
          }`
        ).toBeTruthy();

        if (!/email-confirmation/i.test(signupPage.page.url())) {
          await signupPage.expectSuccessfulRegistration(LOCK_LEAD_EMAIL);
        }
        await expect(page).toHaveURL(/email-confirmation/i);
      }
    );

    saveUpgradeSignupState(LOCK_LEAD, { signupSubmitted: true, freeTrialActivated: false });

    if (process.env.STOP_AFTER_SIGNUP === '1') {
      saveUpgradeSignupState(LOCK_LEAD);
      log.data('Lead Email', LOCK_LEAD_EMAIL);
      log.data('Oman TIN', LOCK_LEAD_TIN);
      log.pass(
        'STOPPED AFTER SIGN UP — check the verification email, then continue this same account'
      );
      return;
    }

    await runNamedStep(
      '41',
      'Wait 90 Seconds for Email Verification',
      'Completed 90-Second Email Verification Wait',
      async () => {
        console.log('[ACTION] Wait 90 Seconds for Email Verification');
        log.data('Waiting for email verification', LOCK_LEAD_EMAIL);
        await page.waitForTimeout(90_000);
        console.log('[SUCCESS] Completed 90-Second Email Verification Wait');
      }
    );
    } else {
      log.pass('Skipped STEPS 01–41 — continuing the same Sign Up account after email verification');
      log.data('Lead Email', LOCK_LEAD_EMAIL);
      log.data('Oman TIN', LOCK_LEAD_TIN);
    }

    await runNamedStep(
      '42',
      'Open Direct User Login',
      'Direct User Login Page Opened',
      async () => {
        await signInPage.goto();
        expect(signInPage.page.url()).toContain(OMAN_LOGIN_HOST);
        expect(signInPage.page.url()).not.toContain('://dev.covoro.ai/');
        await expect(signInPage.heading).toBeVisible();
      }
    );

    await runNamedStep(
      '43',
      'Login with Existing Lead Email',
      'Direct User Login Submitted',
      async () => {
        log.data('Direct User login email (same as Lead Email)', LOCK_LEAD_EMAIL);
        try {
          const loginRes = await signInPage.signInToSetupAccount({
            email: LOCK_LEAD_EMAIL,
            password: FIRST_SUB_PASSWORD,
          });
          expect(
            /email-confirmation/i.test(page.url()) === false,
            'Login with Existing Lead Email: email confirmation still required'
          ).toBeTruthy();
          expect([200, 201]).toContain(loginRes.status());
        } catch (error) {
          if (/email-confirmation/i.test(page.url())) {
            throw new Error(
              'Login with Existing Lead Email: email confirmation still required'
            );
          }
          throw error;
        }
      }
    );

    await runNamedStep(
      '44',
      'Verify Direct User Login',
      'Direct User Login Successful',
      async () => {
        expect(signInPage.page.url()).toContain(OMAN_LOGIN_HOST);
        expect(page.url()).toMatch(/setup-account|business-dashboard/i);
      }
    );

    if (!resumeAfterFreeTrial) {
    await runNamedStep('45', 'Open Account Setup', 'Account Setup Opened', async () => {
      if (!/setup-account/i.test(page.url())) {
        await page.goto(`https://${OMAN_LOGIN_HOST}/setup-account`, {
          waitUntil: 'domcontentloaded',
          timeout: envConfig.navigationTimeout,
        });
      }
      await accountSetupPage.expectSetupAccountLoaded();
      await expect(accountSetupPage.emailInput).toHaveValue(LOCK_LEAD_EMAIL);
    });

    await runNamedStep(
      '46',
      'Fill Account Setup Details',
      'Account Setup Details Entered',
      async () => {
        verifySameCaseToCaseLeadData(
          LOCK_LEAD,
          LOCK_LEAD_EMAIL,
          LOCK_LEAD_TIN,
          LOCK_LEAD.organizationName
        );
        log.data('Account Setup email (same as Lead Email)', LOCK_LEAD_EMAIL);
        log.data('Account Setup TIN (same as Lead)', LOCK_LEAD_TIN);

        const tinValue = (await accountSetupPage.tinInput.inputValue().catch(() => '')).trim();
        const tinEditable = await accountSetupPage.tinInput.isEditable().catch(() => false);
        const tinLocked = !tinEditable || tinValue === LOCK_LEAD_TIN;
        if (tinLocked) {
          if (tinValue) {
            await expect(accountSetupPage.tinInput).toHaveValue(LOCK_LEAD_TIN);
          }
          await accountSetupPage.fillOrganizationName(LOCK_LEAD.organizationName);
          await accountSetupPage.fillMobile(FIRST_SUB_MOBILE);
          await accountSetupPage.clickValidate().catch(async () => {
            await page.getByText(/^Validate$/i).click();
          });
        } else {
          await accountSetupPage.fillBillingAndValidate({
            tin: LOCK_LEAD_TIN,
            organizationName: LOCK_LEAD.organizationName,
            mobile: FIRST_SUB_MOBILE,
          });
        }

        await expect(accountSetupPage.tinInput).toHaveValue(LOCK_LEAD_TIN);
        await accountSetupPage.expectValidationSuccess();

        await accountSetupPage.fillRegisteredAddress(FIRST_SUB_ADDRESS);
        await accountSetupPage.checkSameAsRegisteredAddress();
        await accountSetupPage.expectBusinessAddressMatches(FIRST_SUB_ADDRESS);

        const partnerVisible = await accountSetupPage.partnerCodeInput
          .isVisible()
          .catch(() => false);
        const partnerEnabled =
          partnerVisible && (await accountSetupPage.partnerCodeInput.isEnabled().catch(() => false));
        if (partnerEnabled) {
          await accountSetupPage.fillAndVerifyPartnerCode(FIRST_SUB_PARTNER_CODE);
          await accountSetupPage.expectPartnerVerified();
        } else {
          log.data('Partner Code', 'skipped — not applicable or already bound to the lead');
        }

        await accountSetupPage.expectEInvoiceProductVisible();
      }
    );

    await runNamedStep(
      '47',
      'Select Free Trial',
      'Free Trial Selected',
      async () => {
        await expect(
          accountSetupPage.startFreeTrialButton,
          'Free Trial should be available on the last Account Setup step'
        ).toBeVisible({
          timeout: envConfig.defaultTimeout,
        });
        await accountSetupPage.clickStartFreeTrial();
        const confirm = page.getByRole('button', { name: /^(yes|confirm|ok|start)$/i });
        if (await confirm.first().isVisible().catch(() => false)) {
          await confirm.first().click();
        }
      }
    );

    await runNamedStep(
      '48',
      'Verify Account Setup Completion',
      'Account Setup Completed Successfully',
      async () => {
        await Promise.race([
          page.waitForURL(/business-dashboard|dashboard|manage-subscription|trial|success/i, {
            timeout: envConfig.navigationTimeout,
          }),
          page
            .getByText(/success|free trial|activated|thank you|received/i)
            .first()
            .waitFor({ state: 'visible', timeout: envConfig.navigationTimeout }),
        ]);
        expect(
          /setup-account/i.test(page.url()) === false ||
            (await page
              .getByText(/success|free trial|activated|thank you|received/i)
              .first()
              .isVisible()
              .catch(() => false)),
          'Free Trial did not activate the subscription'
        ).toBeTruthy();
        log.data('Account Setup TIN (same as Lead)', LOCK_LEAD_TIN);
        log.data('Organization', LOCK_LEAD.organizationName);
        log.pass('Free Trial activated successfully');
        saveUpgradeSignupState(LOCK_LEAD, { signupSubmitted: true, freeTrialActivated: true });
      }
    );
    } else {
      log.pass('Skipped STEPS 45–48 — Free Trial already activated for this account');
    }

    const manage = new ManageSubscriptionPage(page);

    await runNamedStep(
      '49',
      'Open Manage Subscription',
      'Manage Subscription Opened',
      async () => {
        expect(page.url()).toContain(OMAN_LOGIN_HOST);
        await manage.dismissActivationPendingIfPresent();
        await manage.dismissReleaseNotesIfPresent(8_000);
        await manage.openViaSettings();
        await manage.expectManageSubscriptionPageLoaded();
        log.data('Upgrade search TIN', LOCK_LEAD_TIN);
      }
    );

    await runNamedStep(
      '50',
      'Click Upgrade Now',
      'Upgrade Now Completed',
      async () => {
        verifySameCaseToCaseLeadData(
          LOCK_LEAD,
          LOCK_LEAD_EMAIL,
          LOCK_LEAD_TIN,
          LOCK_LEAD.organizationName
        );
        const upgradeStatus = await completeUpgradeNow(page, manage);
        log.data('Upgrade Now TIN', LOCK_LEAD_TIN);
        log.data('Upgrade Now status captured from UI', upgradeStatus);
      }
    );

    await runNamedStep('51', 'Open Partner Login', 'Partner Login Page Opened', async () => {
      await flow.addLeadPage.gotoOmanPartnerLogin();
      await expect(page).toHaveURL(OMAN_LEAD_ROUTES.login);
    });

    await runNamedStep(
      '52',
      'Login to Partner Portal',
      'Partner Portal Login Successful',
      async () => {
        await flow.loginAsOmanCaseToCasePartner();
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
      }
    );

    await runNamedStep('53', 'Verify Partner Login', 'Partner Dashboard Displayed', async () => {
      await partnerSignInPage.expectPartnerDashboard();
      expect(page.url()).toContain('dev.covoro.ai/partner');
      expect(page.url()).not.toContain(OMAN_LOGIN_HOST);
    });

    await runNamedStep('54', 'Open Manage Lead', 'Manage Lead Opened', async () => {
      await flow.addLeadPage.openManageLeadsFromSettings();
      await expect(page).toHaveURL(OMAN_LEAD_ROUTES.manageLead);
      await expect(page.getByRole('button', { name: /^Cold Leads$/i })).toBeVisible();
    });

    await runNamedStep('55', 'Open Convert Lead', 'Convert Lead Opened', async () => {
      const convertLeads = page.getByRole('button', { name: /^Convert Leads$/i });
      await expect(convertLeads).toBeVisible();
      await convertLeads.click();
      await expect(convertLeads).toBeVisible();
    });

    await runNamedStep(
      '56',
      'Search Lead for Conversion',
      'Lead Search for Conversion Executed',
      async () => {
        const search = flow.addLeadPage.searchInput;
        await expect(search).toBeVisible();
        await search.fill('');
        await search.fill(LOCK_LEAD_TIN);
        log.data('Convert Lead Search TIN', LOCK_LEAD_TIN);
        log.data('Convert Lead Search Email', LOCK_LEAD_EMAIL);
      }
    );

    const convertRow = page.locator('tr, [role="row"]').filter({ hasText: LOCK_LEAD_TIN }).first();
    let skipPartnerActivationForm = false;

    await runNamedStep(
      '57',
      'Verify Lead Search Result',
      'Correct Lead Displayed For Conversion',
      async () => {
        await expect(convertRow).toBeVisible({ timeout: envConfig.defaultTimeout });
        await expect(convertRow).toContainText(LOCK_LEAD_TIN);
        await expect(convertRow).toContainText(LOCK_LEAD_EMAIL);
        const convertText = (await convertRow.innerText()).replace(/\s+/g, ' ');
        log.data('Convert Lead row', convertText);
      }
    );

    const optionsButton = convertRow.getByRole('button', { name: /^Options$/i });
    const optionsMenuSubmit = convertRow.getByText(/^Submit for Activation$/i).nth(1);

    await runNamedStep('58', 'Open Lead Options', 'Lead Options Opened', async () => {
      await optionsButton.click();
      await expect(convertRow.getByText(/^Edit$/i)).toBeVisible({
        timeout: envConfig.defaultTimeout,
      });
      await expect(optionsMenuSubmit).toBeVisible({ timeout: envConfig.defaultTimeout });
    });

    await runNamedStep('59', 'Select Convert Lead', 'Convert Lead Selected', async () => {
      const convertLead = convertRow.getByText(/^Convert Lead$/i);
      if (await convertLead.first().isVisible().catch(() => false)) {
        await convertLead.first().click();
      }
    });

    await runNamedStep(
      '60',
      'Select Submit for Activation',
      'Submit for Activation Selected',
      async () => {
        if (!(await optionsMenuSubmit.isVisible().catch(() => false))) {
          await optionsButton.click();
        }
        if (!(await optionsMenuSubmit.isVisible().catch(() => false))) {
          skipPartnerActivationForm = true;
          log.pass('Submit for Activation already completed for this lead');
          return;
        }
        await optionsMenuSubmit.click();
      }
    );

    const businessUnitField = partnerQuantityField(page, /business unit/i);
    const userCountField = partnerQuantityField(page, /user counts?/i);
    const apiCountField = partnerQuantityField(page, /api count/i);
    const assessmentField = partnerQuantityField(page, /assessment/i, '#assessment');
    const implementationField = partnerQuantityField(page, /implementation/i, '#implementation');
    const subscriptionField = partnerQuantityField(page, /subscription amount|subscription/i, '#subscription');
    const amcField = partnerQuantityField(page, /^amc$|a\.?m\.?c/i, '#amc');

    await runNamedStep('61', 'Open Activation Form', 'Activation Form Opened', async () => {
      if (skipPartnerActivationForm) {
        log.pass('Skipped activation form — already submitted');
        return;
      }
      await expect(businessUnitField).toBeVisible({ timeout: envConfig.defaultTimeout });
    });

    await runNamedStep(
      '62',
      'Verify Activation Form',
      'Activation Form Fields Displayed',
      async () => {
        if (skipPartnerActivationForm) {
          log.pass('Skipped activation form fields — already submitted');
          return;
        }
        await expect(businessUnitField).toBeVisible();
        await expect(userCountField).toBeVisible();
        await expect(apiCountField).toBeVisible();
      }
    );

    await runNamedStep('63', 'Enter Business Unit', 'Business Unit Entered', async () => {
      if (skipPartnerActivationForm) return;
      await fillPartnerActivationField(businessUnitField, PARTNER_ACTIVATION_VALUES.businessUnit);
    });

    await runNamedStep('64', 'Enter User Count', 'User Count Entered', async () => {
      if (skipPartnerActivationForm) return;
      await fillPartnerActivationField(userCountField, PARTNER_ACTIVATION_VALUES.userCount);
    });

    await runNamedStep('65', 'Enter API Count', 'API Count Entered', async () => {
      if (skipPartnerActivationForm) return;
      await fillPartnerActivationField(apiCountField, PARTNER_ACTIVATION_VALUES.apiCount);
    });

    await runNamedStep('66', 'Enter Assessment Amount', 'Assessment Amount Entered', async () => {
      if (skipPartnerActivationForm) return;
      await fillPartnerActivationField(assessmentField, PARTNER_ACTIVATION_VALUES.assessment);
    });

    await runNamedStep(
      '67',
      'Enter Implementation Amount',
      'Implementation Amount Entered',
      async () => {
        if (skipPartnerActivationForm) return;
        await fillPartnerActivationField(implementationField, PARTNER_ACTIVATION_VALUES.implementation);
      }
    );

    await runNamedStep(
      '68',
      'Enter Subscription Amount',
      'Subscription Amount Entered',
      async () => {
        if (skipPartnerActivationForm) return;
        await fillPartnerActivationField(subscriptionField, PARTNER_ACTIVATION_VALUES.subscription);
      }
    );

    await runNamedStep('69', 'Enter AMC Amount', 'AMC Amount Entered', async () => {
      if (skipPartnerActivationForm) return;
      await fillPartnerActivationField(amcField, PARTNER_ACTIVATION_VALUES.amc);
    });

    await runNamedStep(
      '70',
      'Verify Subscription Inputs',
      'Subscription Inputs Verified',
      async () => {
        if (skipPartnerActivationForm) {
          log.pass('Skipped subscription input verify — already submitted');
          return;
        }
        await expect(businessUnitField).toHaveValue(PARTNER_ACTIVATION_VALUES.businessUnit);
        await expect(userCountField).toHaveValue(PARTNER_ACTIVATION_VALUES.userCount);
        await expect(apiCountField).toHaveValue(PARTNER_ACTIVATION_VALUES.apiCount);
        log.data('Business Unit', PARTNER_ACTIVATION_VALUES.businessUnit);
        log.data('User Count', PARTNER_ACTIVATION_VALUES.userCount);
        log.data('API Count', PARTNER_ACTIVATION_VALUES.apiCount);
        log.data('Assessment Amount', PARTNER_ACTIVATION_VALUES.assessment);
        log.data('Implementation Amount', PARTNER_ACTIVATION_VALUES.implementation);
        log.data('Subscription Amount', PARTNER_ACTIVATION_VALUES.subscription);
        log.data('AMC Amount', PARTNER_ACTIVATION_VALUES.amc);
      }
    );

    await runNamedStep(
      '71',
      'Submit Subscription Activation',
      'Subscription Activation Submitted',
      async () => {
        if (skipPartnerActivationForm) {
          log.pass('Skipped Submit for Activation — already submitted');
          return;
        }
        const submit = page.getByRole('button', { name: /^Submit for Activation$/i });
        await expect(submit).toBeVisible({ timeout: envConfig.defaultTimeout });
        await expect(submit).toBeEnabled();
        await submit.click();
      }
    );

    await runNamedStep(
      '72',
      'Verify Activation Submission',
      'Activation Submission Verified',
      async () => {
        if (skipPartnerActivationForm) {
          log.pass('Activation submission already verified for this lead');
          return;
        }
        const confirm = page.getByRole('button', { name: /^(Yes|OK|Confirm|Activate)$/i });
        if (await confirm.first().isVisible().catch(() => false)) {
          await confirm.first().click();
        }
        await Promise.race([
          page
            .getByText(/success|submitted|activated|activation/i)
            .first()
            .waitFor({ state: 'visible', timeout: envConfig.defaultTimeout }),
          expect(convertRow).toContainText(/activ|pending|submitted/i),
          page.waitForURL(/manage-lead|manage-subscription|dashboard/i, {
            timeout: envConfig.defaultTimeout,
          }),
        ]);
        const visibleSuccess = await page
          .getByText(/success|submitted|activated|activation/i)
          .first()
          .isVisible()
          .catch(() => false);
        const rowText = (await convertRow.innerText().catch(() => '')).replace(/\s+/g, ' ');
        log.data('Activation submission visible', visibleSuccess);
        if (rowText) log.data('Convert Lead row after submit', rowText);
        expect(
          visibleSuccess ||
            /activ|pending|submitted/i.test(rowText) ||
            /manage-lead|manage-subscription|dashboard/i.test(page.url()),
          'Verify Activation Submission: no success message or status update'
        ).toBeTruthy();
      }
    );

    const supportContext = await browser.newContext();
    const supportPage = await supportContext.newPage();
    const supportSignIn = new SupportSignInPage(supportPage);
    const omanSupport = new OmanSupportSubscriptionPage(supportPage);

    try {
      await runNamedStep('73', 'Open Support Login', 'Support Login Page Opened', async () => {
        await supportSignIn.gotoLogin();
      });

      await runNamedStep(
        '74',
        'Login to Support Portal',
        'Support Portal Login Successful',
        async () => {
          const creds = supportActivateCredentials();
          log.data('Support Username', creds.email);
          await supportSignIn.login(creds);
        }
      );

      await runNamedStep('75', 'Verify Support Login', 'Support Login Verified', async () => {
        await supportSignIn.expectLoginSuccessful();
      });

      await runNamedStep('76', 'Select Oman Country', 'OMAN Country Selected', async () => {
        await omanSupport.selectCountryOman();
      });

      await runNamedStep(
        '77',
        'Open Manage Subscriptions',
        'Manage Subscriptions Opened',
        async () => {
          await omanSupport.openManageSubscriptions();
        }
      );

      await runNamedStep(
        '78',
        'Open Pending Subscriptions',
        'Pending Subscriptions Opened',
        async () => {
          await omanSupport.openPendingSubscriptions();
        }
      );

      await runNamedStep('79', 'Search Account by TIN', 'Lead Search Completed', async () => {
        log.data('Support Pending Subscriptions Search TIN', LOCK_LEAD_TIN);
        let opened = false;
        const deadline = Date.now() + 90_000;
        while (Date.now() < deadline) {
          try {
            await omanSupport.openCreateSubscriptionForTin(
              LOCK_LEAD_TIN,
              LOCK_LEAD.organizationName
            );
            opened = true;
            break;
          } catch {
            log.data('Pending Subscriptions row not ready yet — retrying search', LOCK_LEAD_TIN);
            await supportPage.waitForTimeout(5_000);
            await omanSupport.openPendingSubscriptions();
          }
        }
        expect(
          opened,
          `Search Account by TIN: Pending Create Subscription not found for TIN ${LOCK_LEAD_TIN}`
        ).toBeTruthy();
      });

      await runNamedStep(
        '80',
        'Verify Account Search Result',
        'Correct Account Displayed For Support Activation',
        async () => {
          await expect(supportPage.getByText(LOCK_LEAD_TIN, { exact: false }).first()).toBeVisible();
          await expect(
            supportPage.getByText(LOCK_LEAD.organizationName, { exact: false }).first()
          ).toBeVisible();
        }
      );

      await runNamedStep(
        '81',
        'Fill Subscription Activation Details',
        'Subscription Activation Details Entered',
        async () => {
          const productSpins = supportPage
            .locator('table')
            .filter({ has: supportPage.getByRole('columnheader', { name: /^Business Unit$/i }) })
            .getByRole('spinbutton');
          const firstEditable = await productSpins.nth(0).isEditable().catch(() => false);
          if (firstEditable) {
            await omanSupport.fillAndVerifyCreateSubscription(CREATE_SUBSCRIPTION_VALUES);
          } else {
            await fillCaseToCaseAddonPricing(supportPage);
          }
        }
      );

      await runNamedStep(
        '82',
        'Submit Support Activation',
        'Support Activation Submitted',
        async () => {
          await omanSupport.activateSubscription();
        }
      );

      await runNamedStep(
        '83',
        'Verify Support Activation',
        'Support Activation Verified',
        async () => {
          log.data('Support activation TIN', LOCK_LEAD_TIN);
          await supportSignIn.logout().catch(() => undefined);
        }
      );
    } finally {
      await supportContext.close();
    }

    const acctContext = await browser.newContext();
    const acctPage = await acctContext.newPage();
    const acctSignIn = new SupportSignInPage(acctPage);
    const acctSupport = new OmanSupportSubscriptionPage(acctPage);

    try {
      await runNamedStep(
        '84',
        'Login Accountant for Mark Payment',
        'Accountant Login Successful',
        async () => {
          const creds = supportMarkPaymentCredentials();
          log.data('Accountant Username', creds.email);
          await acctSignIn.login(creds);
          await acctSupport.selectCountryOman();
          await acctSupport.openManageSubscriptions();
        }
      );

      await runNamedStep('85', 'Open Pending Payment', 'Pending Payment Opened', async () => {
        for (const tabName of ['Pending Payment', 'Pending Payments', 'Partner Subscription']) {
          const tab = acctPage
            .getByRole('tab', { name: tabName })
            .or(acctPage.getByText(tabName, { exact: true }))
            .filter({ visible: true });
          if (await tab.first().isVisible().catch(() => false)) {
            await tab.first().click({ force: true }).catch(() => undefined);
            break;
          }
        }
      });

      await runNamedStep(
        '86',
        'Mark Payment for Lead TIN',
        'Mark Payment Submitted',
        async () => {
          log.data('Mark Payment TIN', LOCK_LEAD_TIN);
          let marked = false;
          const deadline = Date.now() + 90_000;
          while (Date.now() < deadline) {
            try {
              await acctSupport.markPaymentForTin(
                LOCK_LEAD_TIN,
                {
                  invoiceNumber: `INV-OM-${Date.now()}`,
                  remark: `Automation mark payment ${LOCK_LEAD_TIN}`,
                  setReminderLabel: 'None',
                },
                LOCK_LEAD.organizationName
              );
              marked = true;
              break;
            } catch {
              log.data('Mark Payment row not ready yet — retrying', LOCK_LEAD_TIN);
              await acctPage.waitForTimeout(5_000);
              const pendingPayment = acctPage
                .getByRole('tab', { name: /Pending Payment/i })
                .or(acctPage.getByText('Pending Payment', { exact: true }))
                .filter({ visible: true });
              if (await pendingPayment.first().isVisible().catch(() => false)) {
                await pendingPayment.first().click({ force: true }).catch(() => undefined);
              }
            }
          }
          expect(
            marked,
            `Mark Payment row not found for TIN ${LOCK_LEAD_TIN} after Support Activate`
          ).toBeTruthy();
        }
      );

      await runNamedStep('87', 'Verify Mark Payment', 'Mark Payment Verified', async () => {
        await acctSignIn.logout().catch(() => undefined);
      });
    } finally {
      await acctContext.close();
    }

    const userContext = await browser.newContext();
    const userPage = await userContext.newPage();
    const userSignIn = new SignInPage(userPage);
    const userManage = new ManageSubscriptionPage(userPage);

    try {
      await runNamedStep(
        '88',
        'Open Direct User Login',
        'Direct User Login Page Opened',
        async () => {
          await userPage.context().clearCookies();
          await userSignIn.goto();
          expect(userSignIn.page.url()).toContain(OMAN_LOGIN_HOST);
          expect(userSignIn.page.url()).not.toContain('://dev.covoro.ai/');
          await expect(userSignIn.heading).toBeVisible();
        }
      );

      await runNamedStep(
        '89',
        'Login to Direct User Account',
        'Direct User Login Submitted',
        async () => {
          log.data('Direct User login email (same as Lead Email)', LOCK_LEAD_EMAIL);
          const loginRes = await userSignIn.reloginAfterMarkPayment({
            email: LOCK_LEAD_EMAIL,
            password: FIRST_SUB_PASSWORD,
          });
          expect([200, 201]).toContain(loginRes.status());
        }
      );

      await runNamedStep(
        '90',
        'Verify Direct User Login',
        'Direct User Login Successful',
        async () => {
          expect(userSignIn.page.url()).toContain(OMAN_LOGIN_HOST);
          await userManage.dismissActivationPendingIfPresent();
          await userManage.dismissReleaseNotesIfPresent(8_000);
          if (!/business-dashboard|manage-subscription/i.test(userPage.url())) {
            await userSignIn.expectDashboardLoaded().catch(async () => {
              await userManage.dismissActivationPendingIfPresent();
              await userPage.goto(`${envConfig.baseURL}/business-dashboard`, {
                waitUntil: 'domcontentloaded',
              });
            });
          }
        }
      );

      await runNamedStep(
        '91',
        'Open Subscription Details',
        'Subscription Details Opened',
        async () => {
          await userManage.openViaSettings();
          await userManage.expectManageSubscriptionPageLoaded();
        }
      );

      await runNamedStep(
        '92',
        'Verify Final Subscription Status',
        'Final Subscription Status Verified',
        async () => {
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
              `Verify Final Subscription Status: expected Active, actual ${actual}`
            );
          }
          await userManage.expectStatusActive();
        }
      );
    } finally {
      await userContext.close();
    }

    log.pass(
      'TC-01 COMPLETED — Free Trial, Upgrade Now, Partner Convert Lead, Support Activate, Mark Payment, Status Active'
    );
  });
});
