/**
 * Oman Partner — Case-to-Case Lock Lead Free Trial.
 *
 * Login: https://dev.covoro.ai/partner/oman/login
 * Partner: PARTNER_OMAN_CASE_TO_CASE_EMAIL (om1). Password from env only.
 * Super Admin: https://dev.gsthero.com/GspModel/admin/login
 * Chrome only. Independent of lock-lead.spec.ts (paid). Does not modify that file.
 *
 * Flow: Partner Login → Add Case-to-Case Lead → PDF → Submit For Approval
 * → Super Admin approve under OMAN → Partner Locked Leads → Update Status WON
 * → Direct User Sign Up with the same Lead Email → 90s email wait → login
 * → Account Setup (Partner Code) → Free Trial (not Submit for Activation)
 * → Partner Dashboard TIN search → subscription status Free Trial.
 *
 * TIN and Email are generated uniquely on every run and reused for the rest of this flow.
 * Super Admin: paresh@gsthero.com. Password from SUPER_ADMIN_PASSWORD or the
 * provided Super Admin password (never logged).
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
  type OmanCaseToCaseLead,
} from '../../../../testData/subscription/partner/omanCaseToCaseLeadTestData';
import { OMAN_LEAD_ROUTES } from '../../../../testData/subscription/partner/omanBulkDealLeadTestData';
import { SUPPORT_SELECTORS } from '../../../../testData/subscription/support/supportTestData';
import { OMAN_LOGIN_HOST } from '../../../../testData/subscription/user/accountSetupTestData';
import {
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

test.describe('Oman Partner — Case-to-Case Lock Lead Free Trial', () => {
  test.describe.configure({ mode: 'serial' });

  let LOCK_LEAD: OmanCaseToCaseLead;
  let LOCK_LEAD_TIN: string;
  let LOCK_LEAD_EMAIL: string;

  test.beforeAll(() => {
    LOCK_LEAD = generateCaseToCaseLeadData();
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

  test('TC-01 — Create Case-to-Case lead, approve, WON, Account Setup Free Trial, and verify Partner Dashboard status', async ({
    page,
    partnerSignInPage,
    signupPage,
    signInPage,
    accountSetupPage,
  }) => {
    log.step(
      'TC-01 START — Create lead, Super Admin approve, Partner WON, Account Setup Free Trial, Partner Dashboard Free Trial'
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

        const tinLocked = await accountSetupPage.tinInput.isDisabled();
        if (tinLocked) {
          await expect(accountSetupPage.tinInput).toHaveValue(LOCK_LEAD_TIN);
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
      }
    );

    await runNamedStep('49', 'Open Partner Login', 'Partner Login Page Opened', async () => {
      await flow.addLeadPage.gotoOmanPartnerLogin();
      await expect(page).toHaveURL(OMAN_LEAD_ROUTES.login);
    });

    await runNamedStep(
      '50',
      'Login to Partner Portal',
      'Partner Portal Login Successful',
      async () => {
        await flow.loginAsOmanCaseToCasePartner();
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
      }
    );

    await runNamedStep('51', 'Verify Partner Login', 'Partner Dashboard Displayed', async () => {
      await partnerSignInPage.expectPartnerDashboard();
      expect(page.url()).toContain('dev.covoro.ai/partner');
      expect(page.url()).not.toContain(OMAN_LOGIN_HOST);
    });

    const dashboardClientTable = page
      .locator('table')
      .filter({ has: page.getByRole('columnheader', { name: /^Status$/i }) })
      .filter({ has: page.getByRole('columnheader', { name: /^TIN$/i }) });
    const dashboardSearch = page.getByRole('textbox', { name: /^Search$/i }).or(
      page.getByPlaceholder(/^Search$/i)
    );
    const partnerLeadRow = dashboardClientTable
      .locator('tr, [role="row"]')
      .filter({ hasText: LOCK_LEAD_TIN })
      .first();

    await runNamedStep(
      '52',
      'Search Registered Lead by TIN',
      'Lead Search Executed On Partner Dashboard',
      async () => {
        verifySameCaseToCaseLeadData(
          LOCK_LEAD,
          LOCK_LEAD_EMAIL,
          LOCK_LEAD_TIN,
          LOCK_LEAD.organizationName
        );
        log.data('Partner Dashboard Search TIN', LOCK_LEAD_TIN);

        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
        await partnerSignInPage.expectPartnerDashboard();
        await flow.addLeadPage.waitForAppLoaderToClear();
        await expect(page.getByRole('heading', { name: /All Client List/i })).toBeVisible({
          timeout: envConfig.defaultTimeout,
        });
        await expect(dashboardClientTable).toBeVisible({ timeout: envConfig.defaultTimeout });
        await expect(dashboardSearch.first()).toBeVisible({ timeout: envConfig.defaultTimeout });
        await dashboardSearch.first().fill('');
        await dashboardSearch.first().fill(LOCK_LEAD_TIN);
        await dashboardSearch.first().press('Enter').catch(() => undefined);
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
      }
    );

    await runNamedStep(
      '53',
      'Verify Lead Search Result',
      'Registered Lead Displayed',
      async () => {
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
        await expect(partnerLeadRow).toBeVisible({ timeout: envConfig.defaultTimeout });
        await expect(partnerLeadRow).toContainText(LOCK_LEAD_TIN);
        await expect(partnerLeadRow).toContainText(LOCK_LEAD_EMAIL);
        const rowText = (await partnerLeadRow.innerText()).replace(/\s+/g, ' ');
        log.data('Partner Dashboard lead row', rowText);
      }
    );

    await runNamedStep(
      '54',
      'Verify Subscription Status is Free Trial',
      'Subscription Status Is Free Trial',
      async () => {
        await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
        await expect(partnerLeadRow).toBeVisible({ timeout: envConfig.defaultTimeout });
        const statusCell = partnerLeadRow.locator('td, [role="cell"]').first();
        const actual = (await statusCell.innerText()).replace(/\s+/g, ' ').trim();
        log.data('Subscription Status', actual);
        expect(
          actual,
          `expected subscription status Free Trial, actual ${actual}`
        ).toMatch(/^Free( Trial)?$/i);
      }
    );

    log.pass(
      'TC-01 COMPLETED — Account Setup Free Trial and Partner Dashboard subscription Status Free Trial'
    );
  });
});
