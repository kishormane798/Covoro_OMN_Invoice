import type { AccountSetupAddress } from '../types/user/accountSetup.types';
import { PARTNER_RESELLER_CODE, VALID_MOBILE } from './accountSetupTestData';

export const FIRST_SUB_PASSWORD = '12345678@aA';
export const FIRST_SUB_MAX_UAT_INDEX = 20;

export function buildUatEmail(index: number): string {
  return `mayur.telke+uat${index}@perennialsys.com`;
}

export function organizationNameForFirstSub(uatIndex: number): string {
  return `Oman First Sub UAT ${uatIndex}`;
}

/** 9-digit Oman local mobile (no +968 prefix) — unique per UAT index. */
export function signupMobileFor(index: number): string {
  return `9${String(index).padStart(8, '0')}`;
}

export const FIRST_SUB_SIGNUP_PROFILE = {
  firstName: 'Oman',
  lastName: 'Uat',
  mobile: signupMobileFor(1),
  countryCode: '+968',
} as const;

/**
 * Alphabetic-only last name unique per UAT index (no digits).
 * Examples: index 1 → UatA, 2 → UatB, 27 → UatAA
 */
export function signupLastNameFor(index: number): string {
  let n = Math.max(1, index);
  let suffix = '';
  while (n > 0) {
    n -= 1;
    suffix = String.fromCharCode(65 + (n % 26)) + suffix;
    n = Math.floor(n / 26);
  }
  return `${FIRST_SUB_SIGNUP_PROFILE.lastName}${suffix}`;
}

/** Alphabetic-only first name (no digits). */
export function signupFirstNameFor(_index: number): string {
  return FIRST_SUB_SIGNUP_PROFILE.firstName;
}

/** Address required by this E2E (overrides shared REGISTERED_ADDRESS casing/city). */
export const FIRST_SUB_ADDRESS: AccountSetupAddress = {
  addressLine1: 'Test',
  addressLine2: 'Test',
  addressLine3: 'Test',
  postalCode: '111222',
  city: 'test',
  country: 'Oman',
  state: 'Al Mazunah Free Zone',
};

export const FIRST_SUB_PARTNER_CODE = PARTNER_RESELLER_CODE; // RGSTH000
export const FIRST_SUB_MOBILE = VALID_MOBILE;

/** Configurable Create Subscription values — not screenshot hard-codes. */
export const CREATE_SUBSCRIPTION_VALUES = {
  product: 'E-INVOICE',
  plan: 'Essential Plan',
  businessUnit: '1',
  userCount: '1',
  apiCount: '1000',
  assessment: '10',
  implementation: '20',
  amc: '30',
  perApiPrice: '1',
  perBusinessUnitPrice: '1',
  perUserPrice: '1',
  billTo: 'Customer' as const,
  discountPercent: '0',
  additionalChargePercent: '0',
  currency: 'OMR',
};

/**
 * Length checks on Create Subscription editable fields BEFORE Activate.
 * Oversized probe values are applied, then replaced with valid CREATE_SUBSCRIPTION_VALUES.
 */
export const CREATE_SUBSCRIPTION_FIELD_LIMITS = {
  /** Digits used for the over-length probe (before filling valid values). */
  oversizedProbe: '9'.repeat(40),
  /** Soft upper bound when input has no maxlength attribute. */
  softMaxDigits: 20,
  fields: [
    { key: 'businessUnit', label: /business\s*unit/i, xpathLabel: 'Business Unit' },
    { key: 'userCount', label: /^user$|user\s*count|no\.?\s*of\s*user/i, xpathLabel: 'User' },
    { key: 'apiCount', label: /api\s*count/i, xpathLabel: 'API Count' },
    { key: 'assessment', label: /assessment/i, xpathLabel: 'Assessment' },
    { key: 'implementation', label: /implementation/i, xpathLabel: 'Implementation' },
    { key: 'amc', label: /^amc$|a\.?m\.?c/i, xpathLabel: 'AMC' },
    { key: 'perApiPrice', label: /per\s*api\s*price/i, xpathLabel: 'Per API Price' },
    {
      key: 'perBusinessUnitPrice',
      label: /per\s*business\s*unit\s*price/i,
      xpathLabel: 'Per Business Unit Price',
    },
    { key: 'perUserPrice', label: /per\s*user\s*price/i, xpathLabel: 'Per User Price' },
  ] as const,
};

export { PARTNER_RESELLER_CODE, VALID_MOBILE };
