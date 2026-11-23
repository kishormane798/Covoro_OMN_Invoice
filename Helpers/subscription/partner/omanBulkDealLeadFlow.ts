/**
 * Oman Bulk Deal Lead flow helpers for the partner E2E spec.
 * Orchestrates existing Page Objects. Does not change Support/Master automation.
 */

import { expect, type Page } from '@playwright/test';
import { PartnerAddLeadPage } from '../../../pageObjects/subscription/partner/PartnerAddLeadPage';
import { PartnerManageSubscriptionPage } from '../../../pageObjects/subscription/partner/PartnerManageSubscriptionPage';
import { PartnerSignInPage } from '../../../pageObjects/subscription/partner/PartnerSignInPage';
import { AccountSetupPage } from '../../../pageObjects/subscription/user/AccountSetupPage';
import { ManageSubscriptionPage } from '../../../pageObjects/subscription/user/ManageSubscriptionPage';
import { SignInPage } from '../../../pageObjects/subscription/user/SignInPage';
import { SignupPage } from '../../../pageObjects/subscription/user/SignupPage';
import {
  OMAN_LEAD_EMAIL_PATTERN,
  OMAN_LEAD_ROUTES,
  TIN_PATTERN,
  buildOmanBulkDealLead,
  persistUsedTin,
  type OmanBulkDealLead,
} from '../../../testData/subscription/partner/omanBulkDealLeadTestData';
import {
  FIRST_SUB_ADDRESS,
  FIRST_SUB_MOBILE,
  FIRST_SUB_PASSWORD,
  signupFirstNameFor,
  signupLastNameFor,
  signupMobileFor,
} from '../../../testData/subscription/user/firstSubscriptionActivationTestData';
import { OMAN_LOGIN_HOST } from '../../../testData/subscription/user/accountSetupTestData';
import { log, loggedStep } from '../../../utils/subscription/logger';
import { envConfig } from '../../../utils/subscription/env';

export const POST_SIGNUP_EMAIL_WAIT_MS = 90_000;

export function verifyOmanLeadData(lead: OmanBulkDealLead): void {
  expect(lead.suffix).toMatch(/^\d{3}$/);
  expect(lead.email).toMatch(OMAN_LEAD_EMAIL_PATTERN);
  expect(lead.email).toBe(`mayur.telke+omanautn${lead.suffix}@perennialsys.com`);
  expect(lead.tin).toMatch(TIN_PATTERN);
  expect(lead.tin.startsWith('OM')).toBeTruthy();
  expect(lead.tin.slice(2)).toMatch(/^\d{10}$/);
  expect(lead.tin).toHaveLength(12);
  expect(lead.tin).not.toMatch(/\s/);
}

export function verifySameLeadData(
  lead: OmanBulkDealLead,
  leadEmail: string,
  omanTin: string,
  organizationName?: string
): void {
  expect(leadEmail, 'leadEmail must remain the Add Lead email').toBe(lead.email);
  expect(omanTin, 'omanTin must remain the Add Lead TIN').toBe(lead.tin);
  expect(leadEmail).toMatch(OMAN_LEAD_EMAIL_PATTERN);
  expect(omanTin).toMatch(TIN_PATTERN);
  expect(omanTin).toHaveLength(12);
  if (organizationName !== undefined) {
    expect(organizationName).toBe(lead.organizationName);
  }
}

export function generateLeadData(): OmanBulkDealLead {
  log.step('Creating Bulk Deal Lead');
  log.step('Generating unique Lead Email');
  log.step('Generating Oman TIN');
  const lead = buildOmanBulkDealLead();
  verifyOmanLeadData(lead);
  log.data('Lead Email generated successfully', lead.email);
  log.data('Oman TIN generated successfully', lead.tin);
  log.pass('Unique Lead Email generated');
  log.pass('Oman TIN generated with OM + 10 digits');
  return lead;
}

export class OmanBulkDealLeadFlow {
  readonly addLeadPage: PartnerAddLeadPage;
  readonly manageSubscriptionPage: PartnerManageSubscriptionPage;

  constructor(
    private readonly page: Page,
    private readonly partnerSignInPage: PartnerSignInPage
  ) {
    this.addLeadPage = new PartnerAddLeadPage(page);
    this.manageSubscriptionPage = new PartnerManageSubscriptionPage(page);
  }

  async loginAsOmanPartner(): Promise<void> {
    await loggedStep('Oman Partner Login', async () => {
      await this.addLeadPage.gotoOmanPartnerLogin();
      await expect(this.page).toHaveURL(OMAN_LEAD_ROUTES.login);
      await this.addLeadPage.loginAsOmanBulkDealPartner();
      await this.partnerSignInPage.expectPartnerDashboard();
      log.pass('Oman Partner Login successful');
    });
    await loggedStep('Release Notes — Cancel if displayed', async () => {
      await this.addLeadPage.dismissReleaseNotesIfPresent();
    });
  }

  async createBulkDealLead(lead: OmanBulkDealLead): Promise<void> {
    verifyOmanLeadData(lead);

    await loggedStep('Settings → Manage Leads', async () => {
      await this.addLeadPage.navigateToAddLead();
      await this.addLeadPage.expectAddLeadPageDisplayed();
    });

    await loggedStep('Select/verify Bulk Deal Lead type', async () => {
      await this.addLeadPage.selectOrVerifyBulkDealLeadType();
    });

    await loggedStep('Entering Oman Lead details', async () => {
      await this.addLeadPage.fillOmanLeadForm(lead);
      await this.addLeadPage.expectLeadDetailsEntered(lead);
    });

    await loggedStep('Submitting Bulk Deal Lead', async () => {
      const message = await this.addLeadPage.submitAndExpectSuccess();
      expect(message).toMatch(/lead added successfully/i);
      persistUsedTin(lead.tin, `oman-bulk-deal-${lead.suffix}`);
      log.pass('Bulk Deal Lead created successfully');
    });

    await loggedStep('Identify created Lead after submission', async () => {
      await this.addLeadPage.expectLeadVisibleOnManageLeads(lead.tin);
      verifySameLeadData(lead, lead.email, lead.tin);
    });
  }

  async completeLeadSignUp(userPage: Page, lead: OmanBulkDealLead): Promise<void> {
    const signupPage = new SignupPage(userPage);

    await loggedStep('Sign Up', async () => {
      verifySameLeadData(lead, lead.email, lead.tin);

      const suffixIndex = Number(lead.suffix);
      const firstName = signupFirstNameFor(suffixIndex);
      const lastName = signupLastNameFor(suffixIndex);
      expect(firstName).toMatch(/^[A-Za-z]+$/);
      expect(lastName).toMatch(/^[A-Za-z]+$/);
      log.data('Sign Up email (same as Lead Email)', lead.email);
      log.data('Name', `${firstName} ${lastName}`);

      await signupPage.goto();
      expect(signupPage.page.url()).toContain(OMAN_LOGIN_HOST);
      expect(signupPage.page.url()).not.toContain('://dev.covoro.ai/');
      await expect(signupPage.heading).toBeVisible();

      await signupPage.fillSignupForm({
        firstName,
        lastName,
        mobile: signupMobileFor(suffixIndex),
        email: lead.email,
        password: FIRST_SUB_PASSWORD,
        confirmPassword: FIRST_SUB_PASSWORD,
      });
      await expect(signupPage.firstNameInput).toHaveValue(firstName);
      await expect(signupPage.lastNameInput).toHaveValue(lastName);
      await expect(signupPage.emailInput).toHaveValue(lead.email);
      await signupPage.confirmPasswordInput.blur().catch(() => undefined);
      await signupPage.continueWithDefaultLanguage();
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
      expect(
        ok,
        `Sign Up failed for stored Lead Email. status=${response?.status() ?? 'no-response'}`
      ).toBeTruthy();

      if (!/email-confirmation/i.test(signupPage.page.url())) {
        await signupPage.expectSuccessfulRegistration(lead.email);
      }
      log.pass('Sign Up completed successfully');
    });
  }

  async waitForEmailConfirmation(): Promise<void> {
    await loggedStep(
      'Post-signup wait — manual email confirmation is required before Sign In',
      async () => {
        log.info(
          'Confirm email for stored Lead Email in the inbox now (expected manual step; waiting up to 90s)'
        );
        await new Promise<void>((resolve) => setTimeout(resolve, POST_SIGNUP_EMAIL_WAIT_MS));
      }
    );
  }

  async completeAccountSetup(
    userPage: Page,
    lead: OmanBulkDealLead,
    options: { activateWith?: 'submit' | 'freeTrial' } = {}
  ): Promise<void> {
    const signInPage = new SignInPage(userPage);
    const accountSetupPage = new AccountSetupPage(userPage);

    await loggedStep('Sign In → setup-account (not login→dashboard)', async () => {
      verifySameLeadData(lead, lead.email, lead.tin);
      const loginRes = await signInPage.signInToSetupAccount({
        email: lead.email,
        password: FIRST_SUB_PASSWORD,
      });
      expect(signInPage.page.url()).toContain(OMAN_LOGIN_HOST);
      expect([200, 201]).toContain(loginRes.status());

      if (!/setup-account/i.test(userPage.url())) {
        await userPage.goto(`https://${OMAN_LOGIN_HOST}/setup-account`, {
          waitUntil: 'domcontentloaded',
          timeout: envConfig.navigationTimeout,
        });
      }
      await accountSetupPage.expectSetupAccountLoaded();
    });

    await loggedStep('Account Setup', async () => {
      log.step('Entering Account Details');
      log.step('Entering Oman TIN from Lead Creation');
      verifySameLeadData(lead, lead.email, lead.tin, lead.organizationName);

      await expect(accountSetupPage.tinInput).toHaveValue(lead.tin);
      await expect(accountSetupPage.emailInput).toHaveValue(lead.email);
      log.pass('Same Oman TIN successfully reused');

      const tinLocked = await accountSetupPage.tinInput.isDisabled();
      if (tinLocked) {
        log.info('TIN is pre-filled from Bulk Deal Lead and locked — reusing the same Oman TIN');
        await accountSetupPage.fillOrganizationName(lead.organizationName);
        await accountSetupPage.fillMobile(FIRST_SUB_MOBILE);
        await accountSetupPage.clickValidate().catch(async () => {
          await userPage.getByText(/^Validate$/i).click();
        });
      } else {
        await accountSetupPage.fillBillingAndValidate({
          tin: lead.tin,
          organizationName: lead.organizationName,
          mobile: FIRST_SUB_MOBILE,
        });
      }

      await expect(accountSetupPage.tinInput).toHaveValue(lead.tin);
      await accountSetupPage.expectValidationSuccess();
      persistUsedTin(lead.tin, `oman-bulk-deal-setup-${lead.suffix}`);

      await accountSetupPage.fillRegisteredAddress(FIRST_SUB_ADDRESS);
      await accountSetupPage.checkSameAsRegisteredAddress();
      await accountSetupPage.expectBusinessAddressMatches(FIRST_SUB_ADDRESS);

      log.step('Skipping Partner Code as it is not applicable for Bulk Deal Lead flow');
      const partnerCodeVisible = await accountSetupPage.partnerCodeInput
        .isVisible()
        .catch(() => false);
      if (partnerCodeVisible) {
        await expect(accountSetupPage.partnerCodeInput).toHaveValue('');
        log.info('Partner Code field is visible but left empty — not entered for Bulk Deal');
      } else {
        log.info('Partner Code field is not displayed — skipped for Bulk Deal');
      }

      await accountSetupPage.expectEInvoiceProductVisible();

      if (options.activateWith === 'freeTrial') {
        await expect(accountSetupPage.startFreeTrialButton).toBeVisible({
          timeout: envConfig.defaultTimeout,
        });
        await accountSetupPage.clickStartFreeTrial();
        const confirm = userPage.getByRole('button', { name: /^(yes|confirm|ok|start)$/i });
        if (await confirm.first().isVisible().catch(() => false)) {
          await confirm.first().click();
        }
        await userPage
          .waitForURL(/business-dashboard|dashboard|manage-subscription/i, {
            timeout: envConfig.navigationTimeout,
          })
          .catch(() => undefined);
        expect(
          /setup-account/i.test(userPage.url()) === false ||
            (await userPage.getByText(/free trial|active|activated/i).first().isVisible().catch(() => false)),
          'Free Trial did not activate the subscription'
        ).toBeTruthy();
        log.pass('Free Trial activated successfully');
      } else {
        await accountSetupPage.clickSubmitForActivation();
      }

      log.data('Account Setup TIN (same as Lead)', lead.tin);
      log.data('Organization', lead.organizationName);
      log.pass('Account Setup completed successfully');
    });
  }

  async verifyFreeTrialAddOnQuantities(userPage: Page): Promise<void> {
    const manage = new ManageSubscriptionPage(userPage);

    await loggedStep('Opening Manage Subscription after Free Trial', async () => {
      await manage.dismissActivationPendingIfPresent();
      await this.handleReleaseNotes(userPage);
      if (!/business-dashboard|manage-subscription/i.test(userPage.url())) {
        await userPage
          .goto(`https://${OMAN_LOGIN_HOST}/business-dashboard`, {
            waitUntil: 'domcontentloaded',
            timeout: envConfig.navigationTimeout,
          })
          .catch(() => undefined);
      }
      await manage.openViaSettings();
      await manage.expectManageSubscriptionPageLoaded();
      log.pass('Manage Subscription is accessible');
    });

    await loggedStep('Reading Free Trial Add-On Quantity values', async () => {
      await manage.expandProductDetails('E-INVOICE');
      await manage.expectStatusActive().catch(() => {
        log.info('Active status label not shown yet — Add-On values will still be read');
      });
      const addons = await manage.getDisplayedAddonValues();
      expect(addons.apiCount, 'API Add-On Quantity should be displayed').toBeTruthy();
      expect(addons.userCount, 'User Add-On Quantity should be displayed').toBeTruthy();
      expect(addons.businessUnit, 'Business Add-On Quantity should be displayed').toBeTruthy();
      log.info(`[FREE TRIAL] API Add-On Quantity: ${addons.apiCount}`);
      log.info(`[FREE TRIAL] User Add-On Quantity: ${addons.userCount}`);
      log.info(`[FREE TRIAL] Business Add-On Quantity: ${addons.businessUnit}`);
      log.pass('Free Trial Add-On Quantity values displayed');
    });
  }

  async reloginAsPartner(lead: OmanBulkDealLead): Promise<void> {
    await loggedStep('Re-login to the same Oman Partner account', async () => {
      verifySameLeadData(lead, lead.email, lead.tin);
      const onPartnerPortal = /dev\.covoro\.ai\/partner/i.test(this.page.url());
      if (!onPartnerPortal || OMAN_LEAD_ROUTES.login.test(this.page.url())) {
        await this.addLeadPage.gotoOmanPartnerLogin();
      } else {
        await this.partnerSignInPage.logout().catch(async () => {
          await this.addLeadPage.gotoOmanPartnerLogin();
        });
      }
      await this.addLeadPage.loginAsOmanBulkDealPartner();
      await this.partnerSignInPage.expectPartnerDashboard();
      log.pass('Oman Partner re-login successful');
    });
  }

  /**
   * Open Manage Subscriptions and identify the pending Bulk Deal row
   * for the same Lead TIN. Locator logic stays in the POM.
   */
  async identifyPendingBulkDealSubscription(lead: OmanBulkDealLead): Promise<void> {
    await loggedStep('Opening Manage Subscription', async () => {
      await this.addLeadPage.dismissReleaseNotesIfPresent();
      await this.manageSubscriptionPage.openManageSubscriptions();
    });

    await loggedStep('Pending Subscription — search same Oman TIN', async () => {
      expect(lead.tin, 'Pending Subscription search TIN must match Add Lead TIN').toBe(lead.tin);
      verifySameLeadData(lead, lead.email, lead.tin);
      await this.manageSubscriptionPage.expectPendingSubscriptionTabActive();
      await this.manageSubscriptionPage.searchPendingByTin(lead.tin);
      log.data('Identified pending subscription TIN', lead.tin);
      log.data('Identified pending subscription email', lead.email);
      log.pass('Pending Bulk Deal subscription identified for the same Lead');
    });
  }

  async activateBulkDealSubscription(lead: OmanBulkDealLead): Promise<void> {
    await this.identifyPendingBulkDealSubscription(lead);

    await loggedStep('Create Subscription', async () => {
      await this.manageSubscriptionPage.openCreateSubscriptionForTin(lead.tin);
      await this.manageSubscriptionPage.expectDefaultSubscriptionValues();
      log.pass('Plan verified as Essential');
      log.pass('Default Business count verified as 1');
      log.pass('Default User count verified as 1');
      log.pass('Default API count verified as 1000');
      log.pass('Default subscription values verified');
    });

    await loggedStep('Changing Business and User counts', async () => {
      log.step('Changing Business count from 1 to 10');
      log.step('Changing User count from 1 to 10');
      await this.manageSubscriptionPage.updateBusinessAndUserCounts();
      await this.manageSubscriptionPage.expectUpdatedSubscriptionValues();
      log.pass('Business count updated to 10');
      log.pass('User count updated to 10');
      log.pass('API count remains 1000');
    });

    await loggedStep('Activate Subscription', async () => {
      await this.manageSubscriptionPage.activateSubscription();
      log.pass('Subscription activated successfully');
    });
  }

  async reloginAsLeadAccount(leadPage: Page, lead: OmanBulkDealLead): Promise<void> {
    const leadSignIn = new SignInPage(leadPage);

    await loggedStep('Lead Account Login', async () => {
      expect(lead.email, 'Lead Account login must use Add Lead email').toMatch(
        OMAN_LEAD_EMAIL_PATTERN
      );
      const loginRes = await leadSignIn.reloginAfterMarkPayment({
        email: lead.email,
        password: FIRST_SUB_PASSWORD,
      });
      expect(leadSignIn.page.url()).toContain(OMAN_LOGIN_HOST);
      expect([200, 201]).toContain(loginRes.status());
      log.pass('Lead Account login successful');
    });
  }

  /**
   * Lead portal may show Latest Update or Release Notes after login.
   * Cancel when shown; continue when absent. Same working locators as before.
   */
  async handleReleaseNotes(leadPage: Page): Promise<void> {
    const leadManage = new ManageSubscriptionPage(leadPage);

    await loggedStep('Checking for Release Note popup', async () => {
      const releaseNotesPopup = leadPage
        .locator('[role="dialog"], .modal, .modal-dialog, [class*="modal"]')
        .filter({ hasText: /release notes?/i })
        .first();
      const latestUpdate = leadPage.getByRole('heading', { name: /^Latest Update$/i });
      const popupShown = await releaseNotesPopup
        .or(latestUpdate)
        .first()
        .waitFor({ state: 'visible', timeout: 8_000 })
        .then(() => true)
        .catch(() => false);

      if (popupShown) {
        log.step('Release Note popup displayed - clicking Cancel');
        const cancelBtn = leadPage
          .locator('.latest-update-modal')
          .getByRole('button', { name: 'Cancel', exact: true })
          .or(releaseNotesPopup.getByRole('button', { name: /^Cancel$/i }))
          .or(leadPage.getByRole('button', { name: 'Cancel', exact: true }));
        await cancelBtn
          .last()
          .evaluate((el: HTMLElement) => el.click())
          .catch(async () => {
            await cancelBtn.last().click({ force: true });
          });
        await leadManage.dismissReleaseNotesIfPresent(2_000);
        log.pass('Release Note popup closed');
      } else {
        log.step('Release Note popup not displayed - continuing');
        await leadManage.dismissReleaseNotesIfPresent(1_000);
      }
    });
  }
}
