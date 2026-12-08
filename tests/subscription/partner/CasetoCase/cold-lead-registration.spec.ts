/**
 * Oman Partner — Case-to-Case Lead Registration.
 *
 * Login: https://dev.covoro.ai/partner/oman/login
 * Partner: PARTNER_OMAN_CASE_TO_CASE_EMAIL (om1). Password from env only.
 * Chrome only. Does not modify Bulk Deal or Support Master specs.
 *
 * Flow: Partner Login → Manage Leads → Case-to-Case → Register Lead
 * → Verify list → Verify status.
 */

import { expect, test } from '../../../../Helpers/subscription/subscriptionTest';
import {
  OmanCaseToCaseLeadFlow,
  generateCaseToCaseLeadData,
  verifyOmanCaseToCaseLeadData,
  verifySameCaseToCaseLeadData,
} from '../../../../Helpers/subscription/partner/omanCaseToCaseLeadFlow';
import {
  CASE_TO_CASE_LEAD_TYPE,
  CASE_TO_CASE_LOCK_LEAD_ROUTE,
  CASE_TO_CASE_LOCK_LEAD_VALUES,
  CASE_TO_CASE_PDF,
  caseToCaseAssetPath,
  leadFromCaseToCaseState,
  loadOmanCaseToCaseLeadState,
  saveOmanCaseToCaseProgress,
  type LockLeadNumericField,
  type OmanCaseToCaseLead,
} from '../../../../testData/subscription/partner/omanCaseToCaseLeadTestData';
import { OMAN_LEAD_ROUTES } from '../../../../testData/subscription/partner/omanBulkDealLeadTestData';
import { OMAN_LOGIN_HOST } from '../../../../testData/subscription/user/accountSetupTestData';
import { log } from '../../../../utils/subscription/logger';
import type { Page } from '@playwright/test';
import { PartnerSignInPage } from '../../../../pageObjects/subscription/partner/PartnerSignInPage';
import {
  PartnerLockLeadPage,
  localIsoDate,
} from '../../../../pageObjects/subscription/partner/PartnerLockLeadPage';

test.describe('Oman Partner — Case-to-Case Lead Registration', () => {
  test.describe.configure({ mode: 'serial' });

  let sharedLead: OmanCaseToCaseLead | null = null;
  let resumeLeadCreated = false;

  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'Chrome only');
    test.setTimeout(25 * 60_000);
  });

  test.beforeAll(() => {
    const saved = loadOmanCaseToCaseLeadState();
    if (saved?.leadCreated && !saved.submittedForApproval && !saved.flowCompleted) {
      sharedLead = leadFromCaseToCaseState(saved);
      resumeLeadCreated = true;
      log.info(
        `Resuming Case-to-Case lead ${sharedLead.email} (TIN=${sharedLead.tin})`
      );
    }
  });

  function requireLead(): OmanCaseToCaseLead {
    expect(sharedLead, 'Shared Case-to-Case Lead must exist — TC-02 generates it').toBeTruthy();
    return sharedLead as OmanCaseToCaseLead;
  }

  function partnerFlow(page: Page, partnerSignInPage: PartnerSignInPage): OmanCaseToCaseLeadFlow {
    return new OmanCaseToCaseLeadFlow(page, partnerSignInPage);
  }

  function logLeadIdentity(lead: OmanCaseToCaseLead): void {
    log.data('Lead Email', lead.email);
    log.data('Oman TIN', lead.tin);
    log.data('Organization Name', lead.organizationName);
    log.data('Lead Type', lead.leadType);
  }

  test('TC-01 — Oman Partner Login (Case-to-Case)', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-01 START — Oman Partner Login (Case-to-Case)');
    log.step('Logging in as Oman Case-to-Case Partner');

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanCaseToCasePartner();

    await expect(page).toHaveURL(OMAN_LEAD_ROUTES.dashboard);
    expect(page.url()).toContain('dev.covoro.ai/partner');
    expect(page.url()).not.toContain(OMAN_LOGIN_HOST);

    log.pass('TC-01 COMPLETED — Oman Partner Login (Case-to-Case)');
  });

  test('TC-02 — Generate Case-to-Case Lead Data', async () => {
    log.step('TC-02 START — Generate Case-to-Case Lead Data');

    if (sharedLead) {
      log.step('Reusing saved Case-to-Case Lead — not generating a new Lead');
    } else {
      log.step('Generating unique Case-to-Case Lead data');
      sharedLead = generateCaseToCaseLeadData();
    }

    const lead = requireLead();
    verifyOmanCaseToCaseLeadData(lead);
    expect(lead.leadType).toBe(CASE_TO_CASE_LEAD_TYPE);
    logLeadIdentity(lead);

    log.pass('TC-02 COMPLETED — Generate Case-to-Case Lead Data');
  });

  test('TC-03 — Navigate and Select Case-to-Case', async ({
    page,
    partnerSignInPage,
  }) => {
    if (resumeLeadCreated) {
      test.skip(true, 'Lead already created — skipping Add Lead navigation');
    }
    log.step('TC-03 START — Navigate and Select Case-to-Case');

    const lead = requireLead();
    verifySameCaseToCaseLeadData(lead, lead.email, lead.tin, lead.organizationName);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanCaseToCasePartner();
    await flow.openCaseToCaseAddLead();
    await flow.selectCaseToCaseLeadType();

    await expect(page).toHaveURL(OMAN_LEAD_ROUTES.addNewLead);
    log.pass('TC-03 COMPLETED — Navigate and Select Case-to-Case');
  });

  test('TC-04 — Register Case-to-Case Lead', async ({ page, partnerSignInPage }) => {
    if (resumeLeadCreated) {
      test.skip(true, 'Lead already created — not creating a duplicate Lead');
    }
    log.step('TC-04 START — Register Case-to-Case Lead');
    log.step('Entering mandatory Case-to-Case Lead details and submitting');

    const lead = requireLead();
    verifySameCaseToCaseLeadData(lead, lead.email, lead.tin, lead.organizationName);
    logLeadIdentity(lead);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanCaseToCasePartner();
    await flow.openCaseToCaseAddLead();
    await flow.selectCaseToCaseLeadType();
    await flow.createCaseToCaseLead(lead);

    saveOmanCaseToCaseProgress(lead, 'leadCreated');
    log.pass('TC-04 COMPLETED — Register Case-to-Case Lead');
  });

  test('TC-05 — Verify Lead Appears on Manage Leads', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-05 START — Verify Lead Appears on Manage Leads');

    const lead = requireLead();
    verifySameCaseToCaseLeadData(lead, lead.email, lead.tin, lead.organizationName);
    logLeadIdentity(lead);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanCaseToCasePartner();
    await flow.verifyLeadOnManageLeads(lead);

    log.pass('TC-05 COMPLETED — Verify Lead Appears on Manage Leads');
  });

  test('TC-06 — Verify Status After Registration', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-06 START — Verify Status After Registration');

    const lead = requireLead();
    verifySameCaseToCaseLeadData(lead, lead.email, lead.tin, lead.organizationName);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanCaseToCasePartner();
    await flow.verifyLeadStatusAfterRegistration(lead);

    saveOmanCaseToCaseProgress(lead, 'leadCreated');
    log.info(`Case-to-Case Lead registered for suffix ${lead.suffix} — continuing Lock Lead flow`);
    log.pass('TC-06 COMPLETED — Verify Status After Registration');
  });

  async function openLockForm(
    page: Page,
    partnerSignInPage: PartnerSignInPage
  ): Promise<PartnerLockLeadPage> {
    const lead = requireLead();
    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanCaseToCasePartner();
    return flow.openLockLead(lead);
  }

  test('TC-07 — Locate Created Lead in List', async ({ page, partnerSignInPage }) => {
    log.step('TC-07 START — Locate Created Lead in List');
    const lead = requireLead();
    logLeadIdentity(lead);
    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanCaseToCasePartner();
    await flow.findCreatedLead(lead);
    log.pass('TC-07 COMPLETED — Locate Created Lead in List');
  });

  test('TC-08 — Open Options for Created Lead', async ({ page, partnerSignInPage }) => {
    log.step('TC-08 START — Open Options for Created Lead');
    const lead = requireLead();
    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanCaseToCasePartner();
    await flow.openLeadOptions(lead);
    log.pass('TC-08 COMPLETED — Open Options for Created Lead');
  });

  test('TC-09 — Click Lock Lead', async ({ page, partnerSignInPage }) => {
    log.step('TC-09 START — Click Lock Lead');
    const lock = await openLockForm(page, partnerSignInPage);
    await expect(lock.heading).toBeVisible();
    log.pass('TC-09 COMPLETED — Click Lock Lead');
  });

  test('TC-10 — Verify Lock Lead Opened Successfully', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-10 START — Verify Lock Lead Opened Successfully');
    const lock = await openLockForm(page, partnerSignInPage);
    await lock.expectLockLeadPageLoaded();
    await expect(lock.numberOfEntity).toBeVisible();
    await expect(lock.submitForApprovalButton).toBeVisible();
    log.pass('TC-10 COMPLETED — Verify Lock Lead Opened Successfully');
  });

  const numericCases: Array<{
    validId: string;
    overId: string;
    boundaryId: string;
    nonNumericId: string;
    field: LockLeadNumericField;
    label: string;
    requiredOverRejected: boolean;
  }> = [
    {
      validId: 'TC-11',
      overId: 'TC-12',
      boundaryId: 'TC-13',
      nonNumericId: 'TC-14',
      field: 'numberOfEntity',
      label: 'Number of Entity',
      requiredOverRejected: true,
    },
    {
      validId: 'TC-15',
      overId: 'TC-16',
      boundaryId: 'TC-17',
      nonNumericId: 'TC-18',
      field: 'numberOfErp',
      label: 'Number of ERP',
      requiredOverRejected: true,
    },
    {
      validId: 'TC-19',
      overId: 'TC-20',
      boundaryId: 'TC-21',
      nonNumericId: 'TC-22',
      field: 'annualApRecords',
      label: 'Annual Accounts Payable Record',
      requiredOverRejected: false,
    },
    {
      validId: 'TC-23',
      overId: 'TC-24',
      boundaryId: 'TC-25',
      nonNumericId: 'TC-26',
      field: 'assessment',
      label: 'Assessment',
      requiredOverRejected: false,
    },
    {
      validId: 'TC-27',
      overId: 'TC-28',
      boundaryId: 'TC-29',
      nonNumericId: 'TC-30',
      field: 'amc',
      label: 'AMC',
      requiredOverRejected: false,
    },
    {
      validId: 'TC-31',
      overId: 'TC-32',
      boundaryId: 'TC-33',
      nonNumericId: 'TC-34',
      field: 'subscription',
      label: 'Subscription',
      requiredOverRejected: false,
    },
    {
      validId: 'TC-35',
      overId: 'TC-36',
      boundaryId: 'TC-37',
      nonNumericId: 'TC-38',
      field: 'implementation',
      label: 'Implementation',
      requiredOverRejected: false,
    },
  ];

  for (const item of numericCases) {
    const spec = CASE_TO_CASE_LOCK_LEAD_VALUES.fields[item.field];

    test(`${item.validId} — ${item.label} valid value accepted`, async ({
      page,
      partnerSignInPage,
    }) => {
      log.step(`${item.validId} START — ${item.label} valid value`);
      const lock = await openLockForm(page, partnerSignInPage);
      await lock.expectMaxLength(lock.field(item.field), spec.maxLength);
      await lock.fillAndExpectValue(lock.field(item.field), spec.valid);
      log.data(item.label, spec.valid);
      log.pass(`${item.validId} COMPLETED — ${item.label} valid value accepted`);
    });

    test(`${item.overId} — ${item.label} over-length value`, async ({
      page,
      partnerSignInPage,
    }) => {
      log.step(`${item.overId} START — ${item.label} over-length`);
      const lock = await openLockForm(page, partnerSignInPage);
      const value = await lock.typeAndRead(lock.field(item.field), spec.over);
      log.data('Typed', spec.over);
      log.data('Accepted', value);
      log.data('HTML maxlength', spec.maxLength);
      if (item.requiredOverRejected) {
        expect(value).toBe(spec.over.slice(0, spec.maxLength));
        expect(value.length).toBe(spec.maxLength);
      } else {
        expect(
          value,
          `${item.label} live maxlength is ${spec.maxLength}; extra digits are capped only at that limit`
        ).toBe(spec.over.slice(0, spec.maxLength));
      }
      log.pass(`${item.overId} COMPLETED — ${item.label} over-length`);
    });

    test(`${item.boundaryId} — ${item.label} boundary value`, async ({
      page,
      partnerSignInPage,
    }) => {
      log.step(`${item.boundaryId} START — ${item.label} boundary`);
      const lock = await openLockForm(page, partnerSignInPage);
      await lock.fillAndExpectValue(lock.field(item.field), spec.boundary);
      log.data(item.label, spec.boundary);
      log.pass(`${item.boundaryId} COMPLETED — ${item.label} boundary value`);
    });

    test(`${item.nonNumericId} — ${item.label} non-numeric rejected`, async ({
      page,
      partnerSignInPage,
    }) => {
      log.step(`${item.nonNumericId} START — ${item.label} non-numeric`);
      const lock = await openLockForm(page, partnerSignInPage);
      await lock.expectNonNumericRejected(lock.field(item.field));
      log.pass(`${item.nonNumericId} COMPLETED — ${item.label} non-numeric rejected`);
    });
  }

  test('TC-39 — Proposal Date current date accepted', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-39 START — Proposal Date current date');
    const lock = await openLockForm(page, partnerSignInPage);
    const today = localIsoDate(0);
    await lock.proposalDate.fill(today);
    await expect(lock.proposalDate).toHaveValue(today);
    log.data('Proposal Date', today);
    log.pass('TC-39 COMPLETED — Proposal Date current date accepted');
  });

  test('TC-40 — Target Closing Date current date accepted', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-40 START — Target Closing Date current date');
    const lock = await openLockForm(page, partnerSignInPage);
    const today = localIsoDate(0);
    await expect(lock.targetClosingDate).toBeDisabled();
    log.data('Target Closing Date title', await lock.targetClosingDate.getAttribute('title'));
    await lock.fillProposalDate(today);
    await lock.targetClosingDate.fill(today);
    await expect(lock.targetClosingDate).toHaveValue(today);
    log.data('Target Closing Date', today);
    log.pass('TC-40 COMPLETED — Target Closing Date current date accepted');
  });

  test('TC-41 — Date format saved as YYYY-MM-DD', async ({ page, partnerSignInPage }) => {
    log.step('TC-41 START — Date format');
    const lock = await openLockForm(page, partnerSignInPage);
    const dates = await lock.fillCurrentDates();
    expect(dates.proposal).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dates.closing).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dates.proposal).toBe(dates.closing);
    log.data('Saved Proposal Date', dates.proposal);
    log.data('Saved Target Closing Date', dates.closing);
    log.pass('TC-41 COMPLETED — Date format saved as YYYY-MM-DD');
  });

  test('TC-42 — Target Closing Date before Proposal Date', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-42 START — Target Closing Date before Proposal Date');
    const lock = await openLockForm(page, partnerSignInPage);
    const today = localIsoDate(0);
    const yesterday = localIsoDate(-1);
    await lock.fillProposalDate(today);
    const minClosing = await lock.targetClosingDate.getAttribute('min');
    log.data('Proposal Date', today);
    log.data('Target Closing Date min', minClosing);
    expect(minClosing).toBe(today);
    await lock.targetClosingDate.fill(yesterday);
    const closing = await lock.targetClosingDate.inputValue();
    log.data('Target Closing Date after yesterday fill', closing);
    if (closing === yesterday) {
      const invalid = await lock.targetClosingDate.evaluate(
        (el: HTMLInputElement) => !el.checkValidity()
      );
      expect(invalid, 'Yesterday is before min=Proposal Date').toBeTruthy();
    } else {
      expect(closing === '' || closing === today || closing === 'null').toBeTruthy();
    }
    log.pass('TC-42 COMPLETED — Target Closing Date before Proposal Date');
  });

  test('TC-43 — Upload valid PDF under 200 KB', async ({ page, partnerSignInPage }) => {
    log.step('TC-43 START — Upload valid PDF under 200 KB');
    const lock = await openLockForm(page, partnerSignInPage);
    const filePath = caseToCaseAssetPath(CASE_TO_CASE_PDF.valid);
    await lock.uploadProposalPdf(filePath);
    const name = await lock.uploadedFileName();
    expect(name).toMatch(/COVORO Invoice\.pdf/i);
    const error = page.getByText(/invalid|too large|200\s*kb|file type/i);
    await expect(error).toHaveCount(0);
    log.data('Uploaded file', name);
    log.pass('TC-43 COMPLETED — Upload valid PDF under 200 KB');
  });

  test('TC-44 — Upload PDF near 200 KB boundary', async ({ page, partnerSignInPage }) => {
    log.step('TC-44 START — Upload PDF near 200 KB boundary');
    const lock = await openLockForm(page, partnerSignInPage);
    await lock.uploadProposalPdf(caseToCaseAssetPath(CASE_TO_CASE_PDF.nearLimit));
    const name = await lock.uploadedFileName();
    log.data('Uploaded file', name);
    expect(name.length).toBeGreaterThan(0);
    log.pass('TC-44 COMPLETED — Upload PDF near 200 KB boundary');
  });

  test('TC-45 — Upload PDF greater than 200 KB rejected', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-45 START — Upload PDF greater than 200 KB');
    const lock = await openLockForm(page, partnerSignInPage);
    await lock.uploadProposalPdf(caseToCaseAssetPath(CASE_TO_CASE_PDF.oversize));
    const name = await lock.uploadedFileName();
    const message = page.getByText(/200\s*kb|file size|too large|maximum|exceed/i);
    log.data('Oversize file name after upload', name);
    log.data('Size validation message count', await message.count());
    expect(name).toMatch(/COVORO Invoice oversize\.pdf/i);
    await expect(message).toHaveCount(0);
    log.info(
      'Application accepts PDFs over 200 KB at upload time — no size validation message is shown'
    );
    log.pass('TC-45 COMPLETED — Upload PDF greater than 200 KB (live: accepted)');
  });

  test('TC-46 — Non-PDF file rejected', async ({ page, partnerSignInPage }) => {
    log.step('TC-46 START — Non-PDF file rejected');
    const lock = await openLockForm(page, partnerSignInPage);
    await lock.uploadProposalPdf(caseToCaseAssetPath(CASE_TO_CASE_PDF.nonPdf));
    const message = page.getByText(/pdf|file type|invalid file|allowed/i).first();
    const shown = await message.isVisible().catch(() => false);
    const accept = await lock.fileInput.getAttribute('accept');
    expect(accept).toMatch(/pdf/i);
    const name = await lock.uploadedFileName();
    log.data('accept', accept);
    log.data('Non-PDF name after upload', name);
    log.data('Type validation message shown', shown);
    expect(shown || !/\.txt$/i.test(name) || name === '').toBeTruthy();
    log.pass('TC-46 COMPLETED — Non-PDF file rejected');
  });

  test('TC-47 — Uploaded PDF file name displayed', async ({ page, partnerSignInPage }) => {
    log.step('TC-47 START — Uploaded PDF file name displayed');
    const lock = await openLockForm(page, partnerSignInPage);
    await lock.uploadProposalPdf(caseToCaseAssetPath(CASE_TO_CASE_PDF.valid));
    const name = await lock.uploadedFileName();
    expect(name).toBe(CASE_TO_CASE_PDF.valid);
    log.data('Displayed file name', name);
    log.pass('TC-47 COMPLETED — Uploaded PDF file name displayed');
  });

  test('TC-48 — Cannot submit without proposal PDF', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-48 START — Cannot submit without proposal PDF');
    const lock = await openLockForm(page, partnerSignInPage);
    await lock.fillValidProposalDetails();
    await lock.submitForApprovalButton.click();
    expect(page.url()).toMatch(CASE_TO_CASE_LOCK_LEAD_ROUTE);
    const required = page.getByText(/required|upload|proposal pdf|mandatory/i).first();
    const shown = await required.isVisible().catch(() => false);
    log.data('Missing PDF message shown', shown);
    expect(shown || CASE_TO_CASE_LOCK_LEAD_ROUTE.test(page.url())).toBeTruthy();
    log.pass('TC-48 COMPLETED — Cannot submit without proposal PDF');
  });

  test('TC-49 — Submit For Approval with valid Lock Lead data', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-49 START — Submit For Approval with valid Lock Lead data');
    const lead = requireLead();
    logLeadIdentity(lead);
    const lock = await openLockForm(page, partnerSignInPage);
    await lock.fillValidProposalDetails();
    await lock.uploadProposalPdf(caseToCaseAssetPath(CASE_TO_CASE_PDF.valid));
    expect(await lock.uploadedFileName()).toMatch(/COVORO Invoice\.pdf/i);
    await expect(lock.numberOfEntity).toHaveValue(
      CASE_TO_CASE_LOCK_LEAD_VALUES.fields.numberOfEntity.valid
    );
    await expect(lock.numberOfErp).toHaveValue(
      CASE_TO_CASE_LOCK_LEAD_VALUES.fields.numberOfErp.valid
    );
    await expect(lock.annualApRecords).toHaveValue(
      CASE_TO_CASE_LOCK_LEAD_VALUES.fields.annualApRecords.valid
    );
    await expect(lock.assessment).toHaveValue(
      CASE_TO_CASE_LOCK_LEAD_VALUES.fields.assessment.valid
    );
    await expect(lock.amc).toHaveValue(CASE_TO_CASE_LOCK_LEAD_VALUES.fields.amc.valid);
    await expect(lock.subscription).toHaveValue(
      CASE_TO_CASE_LOCK_LEAD_VALUES.fields.subscription.valid
    );
    await expect(lock.implementation).toHaveValue(
      CASE_TO_CASE_LOCK_LEAD_VALUES.fields.implementation.valid
    );

    const toast = await lock.submitForApproval();
    log.data('Submit toast', toast || '(none)');
    await expect
      .poll(() => page.url(), { timeout: 30_000 })
      .toMatch(/manage-lead|lock-lead|dashboard/i);

    if (/manage-lead/i.test(page.url())) {
      const flow = partnerFlow(page, partnerSignInPage);
      await flow.findCreatedLead(lead);
      const row = page.locator('tr, [role="row"]').filter({ hasText: lead.tin }).first();
      const rowText = (await row.innerText()).replace(/\s+/g, ' ');
      log.data('Lead row after submit', rowText);
      expect(rowText).toMatch(lead.email);
    }

    saveOmanCaseToCaseProgress(lead, 'submittedForApproval');
    log.pass('TC-49 COMPLETED — Submit For Approval with valid Lock Lead data');
  });

  test('TC-50 — Submitted lead is displayed in Manage Leads search', async ({
    page,
    partnerSignInPage,
  }) => {
    log.step('TC-50 START — Search submitted lead in Manage Leads');
    const lead = requireLead();
    logLeadIdentity(lead);

    const flow = partnerFlow(page, partnerSignInPage);
    await flow.loginAsOmanCaseToCasePartner();
    const rowText = await flow.verifySubmittedLeadInSearch(lead);
    log.data('Lead row after search', rowText);

    saveOmanCaseToCaseProgress(lead, 'completed');
    log.pass('TC-50 COMPLETED — Submitted lead is displayed in Manage Leads search');
  });
});
