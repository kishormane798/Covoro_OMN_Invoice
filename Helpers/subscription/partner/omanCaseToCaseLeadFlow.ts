/**
 * Oman Case-to-Case Lead registration helpers.
 * Reuses PartnerAddLeadPage. Does not change Bulk Deal or Support automation.
 */

import { expect, type Page } from '@playwright/test';
import { PartnerAddLeadPage } from '../../../pageObjects/subscription/partner/PartnerAddLeadPage';
import { PartnerLockLeadPage } from '../../../pageObjects/subscription/partner/PartnerLockLeadPage';
import { PartnerSignInPage } from '../../../pageObjects/subscription/partner/PartnerSignInPage';
import {
  CASE_TO_CASE_EMAIL_PATTERN,
  CASE_TO_CASE_EXPECTED_STATUS,
  CASE_TO_CASE_LEAD_TYPE,
  CASE_TO_CASE_SUBMITTED_STATUS,
  CASE_TO_CASE_SUCCESS_MESSAGE,
  TIN_PATTERN,
  buildOmanCaseToCaseLead,
  persistUsedTin,
  type OmanCaseToCaseLead,
} from '../../../testData/subscription/partner/omanCaseToCaseLeadTestData';
import { OMAN_LEAD_ROUTES } from '../../../testData/subscription/partner/omanBulkDealLeadTestData';
import { log, loggedStep } from '../../../utils/subscription/logger';

export function verifyOmanCaseToCaseLeadData(lead: OmanCaseToCaseLead): void {
  expect(lead.suffix).toMatch(/^\d{3}$/);
  expect(lead.email).toMatch(CASE_TO_CASE_EMAIL_PATTERN);
  expect(lead.email).toBe(`mayur.telke+omanc2c${lead.suffix}@perennialsys.com`);
  expect(lead.tin).toMatch(TIN_PATTERN);
  expect(lead.tin).toHaveLength(12);
  expect(lead.leadType).toBe(CASE_TO_CASE_LEAD_TYPE);
}

export function verifySameCaseToCaseLeadData(
  lead: OmanCaseToCaseLead,
  leadEmail: string,
  omanTin: string,
  organizationName?: string
): void {
  expect(leadEmail, 'leadEmail must remain the Add Lead email').toBe(lead.email);
  expect(omanTin, 'omanTin must remain the Add Lead TIN').toBe(lead.tin);
  expect(leadEmail).toMatch(CASE_TO_CASE_EMAIL_PATTERN);
  expect(omanTin).toMatch(TIN_PATTERN);
  if (organizationName !== undefined) {
    expect(organizationName).toBe(lead.organizationName);
  }
}

export function generateCaseToCaseLeadData(): OmanCaseToCaseLead {
  log.step('Creating Case-to-Case Lead');
  log.step('Generating unique Lead Email');
  log.step('Generating Oman TIN');
  const lead = buildOmanCaseToCaseLead();
  verifyOmanCaseToCaseLeadData(lead);
  log.data('Lead Email generated successfully', lead.email);
  log.data('Oman TIN generated successfully', lead.tin);
  log.pass('Unique Case-to-Case Lead Email generated');
  log.pass('Oman TIN generated with OM + 10 digits');
  return lead;
}

export class OmanCaseToCaseLeadFlow {
  readonly addLeadPage: PartnerAddLeadPage;

  constructor(
    private readonly page: Page,
    private readonly partnerSignInPage: PartnerSignInPage
  ) {
    this.addLeadPage = new PartnerAddLeadPage(page);
  }

  async loginAsOmanCaseToCasePartner(): Promise<void> {
    await loggedStep('Oman Partner Login (Case-to-Case)', async () => {
      await this.addLeadPage.gotoOmanPartnerLogin();
      await expect(this.page).toHaveURL(OMAN_LEAD_ROUTES.login);
      await this.addLeadPage.loginAsOmanCaseToCasePartner();
      await this.partnerSignInPage.expectPartnerDashboard();
      log.pass('Oman Case-to-Case Partner Login successful');
    });
    await loggedStep('Release Notes — Cancel if displayed', async () => {
      await this.addLeadPage.dismissReleaseNotesIfPresent();
    });
  }

  async openCaseToCaseAddLead(): Promise<void> {
    await loggedStep('Settings → Manage Leads → Add New Lead', async () => {
      await this.addLeadPage.navigateToCaseToCaseAddLead();
      await this.addLeadPage.expectCaseToCaseAddLeadFormDisplayed();
    });
  }

  async selectCaseToCaseLeadType(): Promise<void> {
    await loggedStep('Select/verify Case-to-Case Lead type', async () => {
      await this.addLeadPage.selectOrVerifyCaseToCaseLeadType();
      log.pass('Case-to-Case lead type selected or confirmed for this Partner account');
    });
  }

  async createCaseToCaseLead(lead: OmanCaseToCaseLead): Promise<void> {
    verifyOmanCaseToCaseLeadData(lead);

    await loggedStep('Handling Case-to-Case TIN', async () => {
      const tinMode = await this.addLeadPage.handleCaseToCaseTin(lead.tin);
      if (tinMode === 'entered') {
        log.data('Case-to-Case TIN entered', lead.tin);
        log.pass('TIN field is required and editable — unique Oman TIN entered');
      } else if (tinMode === 'locked') {
        log.info('TIN is locked on Case-to-Case Add Lead — not overwritten');
      } else {
        log.info('TIN field is not displayed on Case-to-Case Add Lead — skipped');
      }
    });

    await loggedStep('Entering Case-to-Case Lead details', async () => {
      await this.addLeadPage.fillCaseToCaseLeadForm(lead);
      await this.addLeadPage.expectLeadDetailsEntered(lead);
    });

    await loggedStep('Submitting Case-to-Case Lead', async () => {
      const message = await this.addLeadPage.submitAndExpectSuccess();
      expect(message).toMatch(CASE_TO_CASE_SUCCESS_MESSAGE);
      persistUsedTin(lead.tin, `oman-case-to-case-${lead.suffix}`);
      log.pass('Case-to-Case Lead created successfully');
    });
  }

  async verifyLeadOnManageLeads(lead: OmanCaseToCaseLead): Promise<void> {
    await loggedStep('Identify created Case-to-Case Lead', async () => {
      await this.addLeadPage.expectLeadVisibleOnManageLeads(lead.tin);
      await this.addLeadPage.expectLeadVisibleOnManageLeadsByEmail(lead.email);
      verifySameCaseToCaseLeadData(lead, lead.email, lead.tin);
      log.pass('Created Case-to-Case Lead is visible on Manage Leads');
    });
  }

  async verifyLeadStatusAfterRegistration(lead: OmanCaseToCaseLead): Promise<void> {
    await loggedStep('Verify Case-to-Case Lead status after registration', async () => {
      await this.addLeadPage.expectLeadStatusOnManageLeads(
        lead.tin,
        CASE_TO_CASE_EXPECTED_STATUS
      );
      log.data('Expected status', CASE_TO_CASE_EXPECTED_STATUS.source);
      log.pass('Case-to-Case Lead status verified after registration');
    });
  }

  async findCreatedLead(lead: OmanCaseToCaseLead): Promise<void> {
    await this.addLeadPage.openManageLeadsFromSettings();
    await this.addLeadPage.waitForAppLoaderToClear();
    await this.addLeadPage.expectLeadVisibleOnManageLeads(lead.tin);
  }

  async verifySubmittedLeadInSearch(lead: OmanCaseToCaseLead): Promise<string> {
    await loggedStep('Search submitted Case-to-Case Lead on Manage Leads', async () => {
      await this.addLeadPage.openManageLeadsFromSettings();
      await this.addLeadPage.waitForAppLoaderToClear();
      await expect(this.addLeadPage.searchInput).toBeVisible();
    });

    await loggedStep('Search by Oman TIN', async () => {
      await this.addLeadPage.expectLeadVisibleOnManageLeads(lead.tin);
    });

    await loggedStep('Search by Lead Email', async () => {
      await this.addLeadPage.expectLeadVisibleOnManageLeadsByEmail(lead.email);
    });

    const row = this.page.locator('tr, [role="row"]').filter({ hasText: lead.tin }).first();
    await expect(row).toBeVisible();
    const rowText = (await row.innerText()).replace(/\s+/g, ' ');
    expect(rowText).toMatch(lead.email);
    expect(rowText).toMatch(lead.organizationName);
    expect(rowText).toMatch(CASE_TO_CASE_SUBMITTED_STATUS);
    log.data('Submitted lead row', rowText);
    log.pass('Submitted Case-to-Case Lead is displayed in Manage Leads search');
    return rowText;
  }

  async openLeadOptions(lead: OmanCaseToCaseLead): Promise<void> {
    await this.findCreatedLead(lead);
    const row = this.page.locator('tr, [role="row"]').filter({ hasText: lead.tin }).first();
    await expect(row).toBeVisible();
    await row.getByText(/^Options$/i).first().click();
    await expect(this.page.getByText(/^Lock Lead$/i).first()).toBeVisible({
      timeout: 10_000,
    });
  }

  async openLockLead(lead: OmanCaseToCaseLead): Promise<PartnerLockLeadPage> {
    await loggedStep('Open Lock Lead for created Case-to-Case Lead', async () => {
      await this.openLeadOptions(lead);
      await this.page.getByText(/^Lock Lead$/i).first().click();
    });
    const lockPage = new PartnerLockLeadPage(this.page);
    await lockPage.expectLockLeadPageLoaded();
    return lockPage;
  }
}
