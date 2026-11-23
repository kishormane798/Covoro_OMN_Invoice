/**
 * Oman Partner — Case-to-Case Add Lead test data and generators.
 * Credentials come from env; password is never logged.
 */

import fs from 'fs';
import path from 'path';
import type { PartnerSignInCredentials } from './partnerSigninTestData';
import { partnerEnv } from '../../../utils/subscription/env';
import {
  generateOmanLeadEmailSuffix,
  generateOmanLeadTin,
  persistUsedTin,
  TIN_PATTERN,
  type OmanBulkDealLead,
} from './omanBulkDealLeadTestData';
import { VALID_MOBILE } from '../user/accountSetupTestData';

export { persistUsedTin, TIN_PATTERN };

export const CASE_TO_CASE_LEAD_TYPE = 'Case-to-Case';

export const CASE_TO_CASE_EMAIL_PATTERN =
  /^mayur\.telke\+omanc2c(\d{3})@perennialsys\.com$/;

export const CASE_TO_CASE_EXPECTED_STATUS = /Cold Lead/i;

export const CASE_TO_CASE_SUBMITTED_STATUS = /Pending for Approval/i;

export const CASE_TO_CASE_SUCCESS_MESSAGE = /Lead added successfully/i;

export const CASE_TO_CASE_LOCK_LEAD_ROUTE = /\/partner\/lock-lead/i;

export const CASE_TO_CASE_SUBMIT_APPROVAL_BUTTON = /submit for approval/i;

/** Observed HTML maxlength on Lock Lead (live om1 form). */
export const CASE_TO_CASE_LOCK_LEAD_VALUES = {
  fields: {
    numberOfEntity: { valid: '100', over: '1234', boundary: '999', maxLength: 3 },
    numberOfErp: { valid: '10', over: '123', boundary: '99', maxLength: 2 },
    annualApRecords: { valid: '100', over: '1234', boundary: '999', maxLength: 9 },
    assessment: { valid: '1000', over: '12345', boundary: '9999', maxLength: 7 },
    amc: { valid: '1000', over: '12345', boundary: '9999', maxLength: 7 },
    subscription: { valid: '1000', over: '12345', boundary: '9999', maxLength: 7 },
    implementation: { valid: '1000', over: '12345', boundary: '9999', maxLength: 7 },
  },
} as const;

export type LockLeadNumericField = keyof typeof CASE_TO_CASE_LOCK_LEAD_VALUES.fields;

export const CASE_TO_CASE_PDF = {
  valid: 'COVORO Invoice.pdf',
  nearLimit: 'COVORO Invoice 200kb.pdf',
  oversize: 'COVORO Invoice oversize.pdf',
  nonPdf: 'COVORO Invoice.txt',
} as const;

export function caseToCaseAssetPath(fileName: string): string {
  return path.join(__dirname, 'assets', fileName);
}

export type OmanCaseToCaseLead = OmanBulkDealLead;

/** Oman Case-to-Case Partner login — password from env only. */
export function omanCaseToCasePartnerCredentials(): PartnerSignInCredentials {
  const email =
    process.env.PARTNER_OMAN_CASE_TO_CASE_EMAIL?.trim() ||
    'mayur.telke+om1@perennialsys.com';
  const password =
    process.env.PARTNER_OMAN_CASE_TO_CASE_PASSWORD?.trim() ||
    process.env.PARTNER_SIGNIN_PASSWORD?.trim() ||
    partnerEnv.signInPassword;

  if (!email) {
    throw new Error('PARTNER_OMAN_CASE_TO_CASE_EMAIL is required');
  }
  if (!password) {
    throw new Error(
      'Set PARTNER_OMAN_CASE_TO_CASE_PASSWORD or PARTNER_SIGNIN_PASSWORD in .env'
    );
  }

  return { email, password };
}

export function generateCaseToCaseLeadEmail(
  suffix: string = generateOmanLeadEmailSuffix()
): string {
  const email = `mayur.telke+omanc2c${suffix}@perennialsys.com`;
  if (!CASE_TO_CASE_EMAIL_PATTERN.test(email)) {
    throw new Error(
      'Lead email does not match mayur.telke+omanc2cXXX@perennialsys.com'
    );
  }
  return email;
}

export function buildOmanCaseToCaseLead(): OmanCaseToCaseLead {
  const suffix = generateOmanLeadEmailSuffix();
  return {
    suffix,
    email: generateCaseToCaseLeadEmail(suffix),
    tin: generateOmanLeadTin(),
    organizationName: `Oman C2C Org ${suffix}`,
    industry: `Trading ${suffix}`,
    remark: 'Oman case-to-case automation',
    customerName: `Oman C2C Lead ${suffix}`,
    mobile: VALID_MOBILE,
    country: 'Oman',
    leadType: CASE_TO_CASE_LEAD_TYPE,
  };
}

export type OmanCaseToCaseLeadState = {
  suffix: string;
  email: string;
  tin: string;
  organizationName: string;
  leadCreated?: boolean;
  submittedForApproval?: boolean;
  flowCompleted?: boolean;
};

const CASE_TO_CASE_STATE_FILE = 'oman-case-to-case-lead-state.json';

function statePath(): string {
  return path.join(__dirname, CASE_TO_CASE_STATE_FILE);
}

export function loadOmanCaseToCaseLeadState(): OmanCaseToCaseLeadState | null {
  try {
    if (!fs.existsSync(statePath())) return null;
    const parsed = JSON.parse(
      fs.readFileSync(statePath(), 'utf8')
    ) as OmanCaseToCaseLeadState;
    if (!parsed?.email || !parsed?.tin || !parsed?.suffix) return null;
    if (!CASE_TO_CASE_EMAIL_PATTERN.test(parsed.email) || !TIN_PATTERN.test(parsed.tin)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveOmanCaseToCaseLeadState(state: OmanCaseToCaseLeadState): void {
  fs.writeFileSync(statePath(), JSON.stringify(state, null, 2), 'utf8');
}

export function leadFromCaseToCaseState(
  state: OmanCaseToCaseLeadState
): OmanCaseToCaseLead {
  return {
    suffix: state.suffix,
    email: state.email,
    tin: state.tin,
    organizationName: state.organizationName,
    industry: `Trading ${state.suffix}`,
    remark: 'Oman case-to-case automation',
    customerName: `Oman C2C Lead ${state.suffix}`,
    mobile: VALID_MOBILE,
    country: 'Oman',
    leadType: CASE_TO_CASE_LEAD_TYPE,
  };
}

export function saveOmanCaseToCaseProgress(
  lead: OmanCaseToCaseLead,
  stage: 'leadCreated' | 'submittedForApproval' | 'completed'
): void {
  saveOmanCaseToCaseLeadState({
    suffix: lead.suffix,
    email: lead.email,
    tin: lead.tin,
    organizationName: lead.organizationName,
    leadCreated: true,
    submittedForApproval: stage === 'submittedForApproval' || stage === 'completed',
    flowCompleted: stage === 'completed',
  });
}
