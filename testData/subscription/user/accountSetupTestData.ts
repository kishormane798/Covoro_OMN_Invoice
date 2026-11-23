/**
 * OMAN User Account Setup — config, TIN registry, and shared test data.
 *
 * Credentials come ONLY from tests/user/auth/user-accounts.ts.
 * Change START_ACCOUNT / END_ACCOUNT for the next execution range (defaults only).
 */

import fs from 'fs';
import path from 'path';
import type {
  AccountSetupAddress,
  UsedTinRecord,
} from '../types/user/accountSetup.types';

/** Default configurable range — override via ACCOUNT_SETUP_START / ACCOUNT_SETUP_END for a single run. */
export const START_ACCOUNT = Number(process.env.ACCOUNT_SETUP_START ?? 11);
export const END_ACCOUNT = Number(process.env.ACCOUNT_SETUP_END ?? 11);

export const ACCOUNT_SETUP_ROUTE = '/setup-account';
export const OMAN_LOGIN_HOST = 'devom.covoro.ai';

export const VALID_MOBILE = '7410741074';
export const PARTNER_RESELLER_CODE = 'RGSTH000';

export const REGISTERED_ADDRESS: AccountSetupAddress = {
  addressLine1: 'Test',
  addressLine2: 'test',
  addressLine3: 'tst',
  postalCode: '111222',
  city: 'test',
  country: 'Oman',
  state: 'Al Mazunah Free Zone',
};

/** Observed live validation (https://devom.covoro.ai/setup-account). */
export const ACCOUNT_SETUP_MESSAGES = {
  tinInvalid: "Invalid TIN. It must start with 'OM' and contain 10 digits.",
} as const;

export const TIN_PATTERN = /^OM\d{10}$/;

const TIN_STORE_FILE = path.join(__dirname, 'used-tins.json');

function readTinStore(): UsedTinRecord[] {
  try {
    if (!fs.existsSync(TIN_STORE_FILE)) return [];
    const raw = fs.readFileSync(TIN_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as UsedTinRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTinStore(records: UsedTinRecord[]): void {
  fs.writeFileSync(TIN_STORE_FILE, JSON.stringify(records, null, 2), 'utf8');
}

export function listUsedTins(): Set<string> {
  return new Set(readTinStore().map((r) => r.tin.toUpperCase()));
}

/** Generate unique OM + 10 digits (exactly 12 chars). Persist after successful Validate. */
export function generateUniqueTin(accountName: string, extraUsed: Iterable<string> = []): string {
  const used = new Set([...listUsedTins(), ...[...extraUsed].map((t) => t.toUpperCase())]);
  // Reserve probe TIN from manual discovery so we never collide with it.
  used.add('OM1234567890');

  for (let attempt = 0; attempt < 500; attempt++) {
    const digits = String(Math.floor(1_000_000_000 + Math.random() * 9_000_000_000)).slice(0, 10);
    const tin = `OM${digits}`;
    if (!TIN_PATTERN.test(tin)) continue;
    if (used.has(tin)) continue;
    return tin;
  }
  throw new Error(`Unable to generate unique TIN for ${accountName}`);
}

export function persistUsedTin(tin: string, accountName: string): void {
  if (!TIN_PATTERN.test(tin)) {
    throw new Error(`Refusing to persist invalid TIN: ${tin}`);
  }
  const records = readTinStore();
  if (records.some((r) => r.tin.toUpperCase() === tin.toUpperCase())) return;
  records.push({
    tin: tin.toUpperCase(),
    accountName,
    usedAt: new Date().toISOString(),
  });
  writeTinStore(records);
}

export function organizationNameFor(accountNumber: number): string {
  return `Test User Account ${accountNumber}`;
}

export function accountNumbersInRange(start: number, end: number): number[] {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
    throw new Error(`Invalid account range: START_ACCOUNT=${start}, END_ACCOUNT=${end}`);
  }
  const nums: number[] = [];
  for (let n = start; n <= end; n++) nums.push(n);
  return nums;
}

/** Org name boundary probes — app has no documented maxlength; assert live UI behavior. */
export const ORG_NAME_CASES = {
  empty: '',
  minOneChar: 'A',
  valid: 'Test Org Valid',
  long64: 'A'.repeat(64),
  long65: 'A'.repeat(65),
  spaced: '  Test Org  ',
} as const;

export const MOBILE_CASES = {
  valid8: '74107410',
  valid9: '741074107',
  valid10: '7410741074',
  valid11: '74107410741',
  valid12: '741074107412',
  tooShort7: '7410741',
  tooLong13: '7410741074123',
  alpha: 'abcdefgh',
  special: '7410@#$%',
  spaces: '7410 7410',
} as const;

export const TIN_CASES = {
  valid: 'OM1122334455',
  tooShort: 'OM12345',
  tooLong: 'OM12345678901',
  noPrefix: '123456789012',
  alphaInDigits: 'OM12345ABCDE',
  special: 'OM12345@#$%',
  spaces: 'OM1234 56789',
} as const;
