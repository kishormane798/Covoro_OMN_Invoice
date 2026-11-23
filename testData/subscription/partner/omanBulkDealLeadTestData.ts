/**
 * Oman Partner — Bulk Deal Add Lead test data and generators.
 * Credentials come from env; password is never logged.
 */

import fs from 'fs';
import path from 'path';
import type { PartnerSignInCredentials } from './partnerSigninTestData';
import { partnerEnv } from '../../../utils/subscription/env';
import {
  TIN_PATTERN,
  VALID_MOBILE,
  generateUniqueTin,
  persistUsedTin,
} from '../user/accountSetupTestData';

export { TIN_PATTERN, persistUsedTin };

export const OMAN_PARTNER_LOGIN_PATH =
  process.env.PARTNER_OMAN_LOGIN_PATH?.trim() || '/partner/oman/login';

export function omanPartnerLoginUrl(): string {
  return `${partnerEnv.baseURL}${OMAN_PARTNER_LOGIN_PATH}`;
}

export const OMAN_LEAD_EMAIL_PATTERN =
  /^mayur\.telke\+omanautn(\d{3})@perennialsys\.com$/;

export const OMAN_LEAD_ROUTES = {
  login: /\/partner\/oman\/login/i,
  dashboard: /\/partner\/dashboard/i,
  manageLead: /\/partner\/manage-lead/i,
  addNewLead: /\/partner\/add-new-lead/i,
  manageSubscriptions: /\/partner\/manage-subscriptions/i,
  subscriptionSummary: /\/partner\/subscription-summary/i,
} as const;

export const OMAN_LEAD_UI = {
  leadType: 'Bulk Deal',
  country: 'Oman',
  currency: 'OMR',
  manageLeads: 'Manage Leads',
  addNewLead: 'Add New Lead',
  manageSubscriptions: 'Manage Subscriptions',
  pendingSubscription: /Pending Subscription/i,
  createSubscription: /Create Subscription/i,
  activateSubscription: /Active(?:ate)? Subscription/i,
  successMessage: /Lead added successfully/i,
} as const;

export const OMAN_BULK_DEAL_SUBSCRIPTION_DEFAULTS = {
  plan: /Essential/i,
  business: '1',
  user: '1',
  api: '1000',
} as const;

export const OMAN_BULK_DEAL_SUBSCRIPTION_UPDATES = {
  business: '10',
  user: '10',
  api: '1000',
} as const;

export type OmanBulkDealLead = {
  suffix: string;
  email: string;
  tin: string;
  organizationName: string;
  industry: string;
  remark: string;
  customerName: string;
  mobile: string;
  country: string;
  leadType: string;
};

/** Oman Bulk Deal Partner login — password from env only. */
export function omanBulkDealPartnerCredentials(): PartnerSignInCredentials {
  const email =
    process.env.PARTNER_OMAN_BULK_DEAL_EMAIL?.trim() ||
    'mayur.telke+om7@perennialsys.com';
  const password =
    process.env.PARTNER_OMAN_BULK_DEAL_PASSWORD?.trim() ||
    process.env.PARTNER_SIGNIN_PASSWORD?.trim() ||
    partnerEnv.signInPassword;

  if (!email) {
    throw new Error('PARTNER_OMAN_BULK_DEAL_EMAIL is required');
  }
  if (!password) {
    throw new Error(
      'Set PARTNER_OMAN_BULK_DEAL_PASSWORD or PARTNER_SIGNIN_PASSWORD in .env'
    );
  }

  return { email, password };
}

/** Unique 3-digit suffix (100–999) for mayur.telke+omanautnXXX@... */
export function generateOmanLeadEmailSuffix(): string {
  const fromTime = Date.now() % 900;
  const fromRandom = Math.floor(Math.random() * 900);
  const suffix = String(100 + ((fromTime + fromRandom) % 900));
  if (!/^\d{3}$/.test(suffix)) {
    throw new Error(`Lead email suffix must be exactly 3 digits, got: ${suffix.length}`);
  }
  return suffix;
}

export function generateOmanLeadEmail(
  suffix: string = generateOmanLeadEmailSuffix()
): string {
  const email = `mayur.telke+omanautn${suffix}@perennialsys.com`;
  if (!OMAN_LEAD_EMAIL_PATTERN.test(email)) {
    throw new Error('Lead email does not match mayur.telke+omanautnXXX@perennialsys.com');
  }
  return email;
}

/** Oman TIN: OM + exactly 10 digits (12 characters, no spaces). */
export function generateOmanLeadTin(): string {
  const tin = generateUniqueTin('oman-bulk-deal-lead');
  if (!TIN_PATTERN.test(tin) || tin.length !== 12 || /\s/.test(tin)) {
    throw new Error('Oman TIN must be OM + 10 digits (12 characters, no spaces)');
  }
  return tin;
}

export function buildOmanBulkDealLead(): OmanBulkDealLead {
  const suffix = generateOmanLeadEmailSuffix();
  return {
    suffix,
    email: generateOmanLeadEmail(suffix),
    tin: generateOmanLeadTin(),
    organizationName: `Oman Bulk Org ${suffix}`,
    industry: `Trading ${suffix}`,
    remark: 'Oman bulk deal automation',
    customerName: `Oman Lead ${suffix}`,
    mobile: VALID_MOBILE,
    country: OMAN_LEAD_UI.country,
    leadType: OMAN_LEAD_UI.leadType,
  };
}

/** Incomplete-run resume only. Password is never stored. */
export type OmanBulkDealLeadState = {
  suffix: string;
  email: string;
  tin: string;
  organizationName: string;
  signupCompleted: boolean;
  accountSetupCompleted?: boolean;
  flowCompleted?: boolean;
};

const DEFAULT_BULK_DEAL_STATE_FILE = 'oman-bulk-deal-lead-state.json';
export const OMAN_BULK_DEAL_FREE_TRIAL_STATE_FILE =
  'oman-bulk-deal-free-trial-state.json';

function bulkDealStatePath(
  fileName: string = DEFAULT_BULK_DEAL_STATE_FILE
): string {
  return path.join(__dirname, fileName);
}

export function loadOmanBulkDealLeadState(
  fileName: string = DEFAULT_BULK_DEAL_STATE_FILE
): OmanBulkDealLeadState | null {
  try {
    const statePath = bulkDealStatePath(fileName);
    if (!fs.existsSync(statePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8')) as OmanBulkDealLeadState;
    if (!parsed?.email || !parsed?.tin || !parsed?.suffix) return null;
    if (!OMAN_LEAD_EMAIL_PATTERN.test(parsed.email) || !TIN_PATTERN.test(parsed.tin)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveOmanBulkDealLeadState(
  state: OmanBulkDealLeadState,
  fileName: string = DEFAULT_BULK_DEAL_STATE_FILE
): void {
  fs.writeFileSync(bulkDealStatePath(fileName), JSON.stringify(state, null, 2), 'utf8');
}

export function leadFromResumeState(state: OmanBulkDealLeadState): OmanBulkDealLead {
  return {
    suffix: state.suffix,
    email: state.email,
    tin: state.tin,
    organizationName: state.organizationName,
    industry: `Trading ${state.suffix}`,
    remark: 'Oman bulk deal automation',
    customerName: `Oman Lead ${state.suffix}`,
    mobile: VALID_MOBILE,
    country: OMAN_LEAD_UI.country,
    leadType: OMAN_LEAD_UI.leadType,
  };
}

export type OmanBulkDealResumeMode = 'fresh' | 'signIn' | 'partnerActivate';

export type OmanBulkDealResume = {
  mode: OmanBulkDealResumeMode;
  lead: OmanBulkDealLead | null;
};

export function resolveOmanBulkDealResume(
  fileName: string = DEFAULT_BULK_DEAL_STATE_FILE
): OmanBulkDealResume {
  const saved = loadOmanBulkDealLeadState(fileName);
  if (!saved?.email || !saved.tin || !saved.suffix || saved.flowCompleted) {
    return { mode: 'fresh', lead: null };
  }
  if (saved.accountSetupCompleted) {
    return { mode: 'partnerActivate', lead: leadFromResumeState(saved) };
  }
  if (saved.signupCompleted) {
    return { mode: 'signIn', lead: leadFromResumeState(saved) };
  }
  return { mode: 'fresh', lead: leadFromResumeState(saved) };
}

export type OmanBulkDealProgressStage =
  | 'leadCreated'
  | 'signup'
  | 'accountSetup'
  | 'completed';

export function saveOmanBulkDealProgress(
  lead: OmanBulkDealLead,
  stage: OmanBulkDealProgressStage,
  fileName: string = DEFAULT_BULK_DEAL_STATE_FILE
): void {
  saveOmanBulkDealLeadState(
    {
      suffix: lead.suffix,
      email: lead.email,
      tin: lead.tin,
      organizationName: lead.organizationName,
      signupCompleted: stage !== 'leadCreated',
      accountSetupCompleted: stage === 'accountSetup' || stage === 'completed',
      flowCompleted: stage === 'completed',
    },
    fileName
  );
}
