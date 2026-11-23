/**
 * CENTRAL SOURCE OF TRUTH for all OMAN User test accounts.
 *
 * APPEND-ONLY:
 * - Never overwrite an existing account
 * - Never delete an existing account
 * - Never reuse an account number or omauto email suffix
 *
 * Future tests must read accounts from here (e.g. getUserAccount('USER_ACCOUNT_3')).
 */

import fs from 'fs';
import path from 'path';

export type OmanUserAccountStatus = 'CREATED';

export interface OmanUserAccount {
  accountNumber: number;
  accountName: string;
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  password: string;
  status: OmanUserAccountStatus;
}

/** In-memory registry — kept in sync with this file on disk after each successful signup. */
export const USER_ACCOUNTS: Record<string, OmanUserAccount> = {
  // --- BEGIN_ACCOUNTS ---
  USER_ACCOUNT_1: {
    accountNumber: 1,
    accountName: 'USER_ACCOUNT_1',
    firstName: 'OmanAutoA',
    lastName: 'Test',
    email: 'mayur.telke+omauto5051@perennialsys.com',
    mobile: '932904510',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_2: {
    accountNumber: 2,
    accountName: 'USER_ACCOUNT_2',
    firstName: 'OmanAutoB',
    lastName: 'Test',
    email: 'mayur.telke+omauto2339@perennialsys.com',
    mobile: '950987599',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_3: {
    accountNumber: 3,
    accountName: 'USER_ACCOUNT_3',
    firstName: 'OmanAutoC',
    lastName: 'Test',
    email: 'mayur.telke+omauto5761@perennialsys.com',
    mobile: '943175145',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_4: {
    accountNumber: 4,
    accountName: 'USER_ACCOUNT_4',
    firstName: 'OmanAutoD',
    lastName: 'Test',
    email: 'mayur.telke+omauto4214@perennialsys.com',
    mobile: '933649876',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_5: {
    accountNumber: 5,
    accountName: 'USER_ACCOUNT_5',
    firstName: 'OmanAutoE',
    lastName: 'Test',
    email: 'mayur.telke+omauto8150@perennialsys.com',
    mobile: '937339432',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_6: {
    accountNumber: 6,
    accountName: 'USER_ACCOUNT_6',
    firstName: 'OmanAutoF',
    lastName: 'Test',
    email: 'mayur.telke+omauto5734@perennialsys.com',
    mobile: '914599589',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_7: {
    accountNumber: 7,
    accountName: 'USER_ACCOUNT_7',
    firstName: 'OmanAutoG',
    lastName: 'Test',
    email: 'mayur.telke+omauto5803@perennialsys.com',
    mobile: '969820429',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_8: {
    accountNumber: 8,
    accountName: 'USER_ACCOUNT_8',
    firstName: 'OmanAutoH',
    lastName: 'Test',
    email: 'mayur.telke+omauto6312@perennialsys.com',
    mobile: '910249169',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_9: {
    accountNumber: 9,
    accountName: 'USER_ACCOUNT_9',
    firstName: 'OmanAutoI',
    lastName: 'Test',
    email: 'mayur.telke+omauto5670@perennialsys.com',
    mobile: '934522264',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_10: {
    accountNumber: 10,
    accountName: 'USER_ACCOUNT_10',
    firstName: 'OmanAutoJ',
    lastName: 'Test',
    email: 'mayur.telke+omauto5521@perennialsys.com',
    mobile: '929859289',
    password: 'OmanAuto1@',
    status: 'CREATED',
  },
  USER_ACCOUNT_11: {
    accountNumber: 11,
    accountName: 'USER_ACCOUNT_11',
    firstName: 'OmanAutoK',
    lastName: 'Test',
    email: 'mayur.telke+omauto8868@perennialsys.com',
    mobile: '938876725',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_12: {
    accountNumber: 12,
    accountName: 'USER_ACCOUNT_12',
    firstName: 'OmanAutoL',
    lastName: 'Test',
    email: 'mayur.telke+omauto5626@perennialsys.com',
    mobile: '917884221',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_13: {
    accountNumber: 13,
    accountName: 'USER_ACCOUNT_13',
    firstName: 'OmanAutoM',
    lastName: 'Test',
    email: 'mayur.telke+omauto9954@perennialsys.com',
    mobile: '934501450',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_14: {
    accountNumber: 14,
    accountName: 'USER_ACCOUNT_14',
    firstName: 'OmanAutoN',
    lastName: 'Test',
    email: 'mayur.telke+omauto7715@perennialsys.com',
    mobile: '966820241',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_15: {
    accountNumber: 15,
    accountName: 'USER_ACCOUNT_15',
    firstName: 'OmanAutoO',
    lastName: 'Test',
    email: 'mayur.telke+omauto1175@perennialsys.com',
    mobile: '969702357',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_16: {
    accountNumber: 16,
    accountName: 'USER_ACCOUNT_16',
    firstName: 'OmanAutoP',
    lastName: 'Test',
    email: 'mayur.telke+omauto8232@perennialsys.com',
    mobile: '981639803',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_17: {
    accountNumber: 17,
    accountName: 'USER_ACCOUNT_17',
    firstName: 'OmanAutoQ',
    lastName: 'Test',
    email: 'mayur.telke+omauto7840@perennialsys.com',
    mobile: '921347022',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_18: {
    accountNumber: 18,
    accountName: 'USER_ACCOUNT_18',
    firstName: 'OmanAutoR',
    lastName: 'Test',
    email: 'mayur.telke+omauto4341@perennialsys.com',
    mobile: '961348712',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_19: {
    accountNumber: 19,
    accountName: 'USER_ACCOUNT_19',
    firstName: 'OmanAutoS',
    lastName: 'Test',
    email: 'mayur.telke+omauto9717@perennialsys.com',
    mobile: '984899149',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_20: {
    accountNumber: 20,
    accountName: 'USER_ACCOUNT_20',
    firstName: 'OmanAutoT',
    lastName: 'Test',
    email: 'mayur.telke+omauto3998@perennialsys.com',
    mobile: '948920547',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_21: {
    accountNumber: 21,
    accountName: 'USER_ACCOUNT_21',
    firstName: 'OmanAutoU',
    lastName: 'Test',
    email: 'mayur.telke+omauto8845@perennialsys.com',
    mobile: '931373955',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_22: {
    accountNumber: 22,
    accountName: 'USER_ACCOUNT_22',
    firstName: 'OmanAutoV',
    lastName: 'Test',
    email: 'mayur.telke+omauto2621@perennialsys.com',
    mobile: '968682203',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_23: {
    accountNumber: 23,
    accountName: 'USER_ACCOUNT_23',
    firstName: 'OmanAutoW',
    lastName: 'Test',
    email: 'mayur.telke+omauto8704@perennialsys.com',
    mobile: '936289266',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_24: {
    accountNumber: 24,
    accountName: 'USER_ACCOUNT_24',
    firstName: 'OmanAutoX',
    lastName: 'Test',
    email: 'mayur.telke+omauto1496@perennialsys.com',
    mobile: '912163000',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_25: {
    accountNumber: 25,
    accountName: 'USER_ACCOUNT_25',
    firstName: 'OmanAutoY',
    lastName: 'Test',
    email: 'mayur.telke+omauto6863@perennialsys.com',
    mobile: '988526555',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_26: {
    accountNumber: 26,
    accountName: 'USER_ACCOUNT_26',
    firstName: 'OmanAutoZ',
    lastName: 'Test',
    email: 'mayur.telke+omauto3699@perennialsys.com',
    mobile: '968794785',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_27: {
    accountNumber: 27,
    accountName: 'USER_ACCOUNT_27',
    firstName: 'OmanAutoAA',
    lastName: 'Test',
    email: 'mayur.telke+omauto2193@perennialsys.com',
    mobile: '944421806',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_28: {
    accountNumber: 28,
    accountName: 'USER_ACCOUNT_28',
    firstName: 'OmanAutoAB',
    lastName: 'Test',
    email: 'mayur.telke+omauto2912@perennialsys.com',
    mobile: '935375758',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_29: {
    accountNumber: 29,
    accountName: 'USER_ACCOUNT_29',
    firstName: 'OmanAutoAC',
    lastName: 'Test',
    email: 'mayur.telke+omauto2656@perennialsys.com',
    mobile: '981848994',
    password: '12345678@aA',
    status: 'CREATED',
  },
  USER_ACCOUNT_30: {
    accountNumber: 30,
    accountName: 'USER_ACCOUNT_30',
    firstName: 'OmanAutoAD',
    lastName: 'Test',
    email: 'mayur.telke+omauto7952@perennialsys.com',
    mobile: '953429070',
    password: '12345678@aA',
    status: 'CREATED',
  },
  // --- END_ACCOUNTS ---
};

const ACCOUNTS_FILE = path.join(__dirname, 'user-accounts.ts');
const OMAN_EMAIL_PREFIX = 'mayur.telke+omauto';
const OMAN_EMAIL_DOMAIN = '@perennialsys.com';
const OMAN_EMAIL_PATTERN = /^mayur\.telke\+omauto(\d{4})@perennialsys\.com$/i;

export function accountNameFor(accountNumber: number): string {
  return `USER_ACCOUNT_${accountNumber}`;
}

export function getUserAccount(accountRef: string | number): OmanUserAccount {
  let normalized: string;
  if (typeof accountRef === 'number') {
    normalized = accountNameFor(accountRef);
  } else {
    const cleaned = accountRef.trim().toUpperCase().replace(/\s+/g, '_');
    if (/^USER_ACCOUNT_\d+$/.test(cleaned)) {
      normalized = cleaned;
    } else {
      const digits = cleaned.match(/(\d+)/);
      if (!digits) {
        throw new Error(`Invalid account reference: ${accountRef}`);
      }
      normalized = accountNameFor(Number(digits[1]));
    }
  }

  const account = USER_ACCOUNTS[normalized];
  if (!account) {
    throw new Error(
      `Account ${normalized} not found in tests/user/auth/user-accounts.ts. ` +
        `Available: ${Object.keys(USER_ACCOUNTS).join(', ') || '(none)'}`
    );
  }
  return account;
}

export function getHighestAccountNumber(): number {
  const numbers = Object.values(USER_ACCOUNTS).map((a) => a.accountNumber);
  return numbers.length === 0 ? 0 : Math.max(...numbers);
}

export function getNextAccountNumber(): number {
  return getHighestAccountNumber() + 1;
}

export function listUsedEmails(): Set<string> {
  return new Set(Object.values(USER_ACCOUNTS).map((a) => a.email.toLowerCase()));
}

export function listUsedOmautoCodes(): Set<string> {
  const codes = new Set<string>();
  for (const email of listUsedEmails()) {
    const match = email.match(OMAN_EMAIL_PATTERN);
    if (match) codes.add(match[1]);
  }
  return codes;
}

export function listUsedMobiles(): Set<string> {
  return new Set(Object.values(USER_ACCOUNTS).map((a) => a.mobile));
}

/** Build mayur.telke+omautoXXXX@perennialsys.com with a unique 4-digit XXXX. */
export function generateUniqueOmautoEmail(extraUsedEmails: Iterable<string> = []): string {
  const extras = [...extraUsedEmails].map((e) => e.toLowerCase());
  const used = new Set([...listUsedEmails(), ...extras]);
  const usedCodes = listUsedOmautoCodes();
  for (const email of extras) {
    const match = email.match(OMAN_EMAIL_PATTERN);
    if (match) usedCodes.add(match[1]);
  }

  for (let attempt = 0; attempt < 500; attempt++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (usedCodes.has(code)) continue;
    const email = `${OMAN_EMAIL_PREFIX}${code}${OMAN_EMAIL_DOMAIN}`;
    if (used.has(email.toLowerCase())) continue;
    usedCodes.add(code);
    return email;
  }

  throw new Error('Unable to generate a unique mayur.telke+omautoXXXX@perennialsys.com email');
}

/** Password used only for NEW accounts created by OMAN User Sign Up. Existing stored passwords are never changed. */
export function buildOmanSignupPassword(): string {
  return '12345678@aA';
}

/**
 * First name must be letters-only (app validation).
 * USER_ACCOUNT_1 → OmanAutoA, 2 → OmanAutoB, … 27 → OmanAutoAA
 */
export function buildOmanFirstName(accountNumber: number): string {
  let n = accountNumber;
  let suffix = '';
  while (n > 0) {
    n -= 1;
    suffix = String.fromCharCode(65 + (n % 26)) + suffix;
    n = Math.floor(n / 26);
  }
  return `OmanAuto${suffix || 'A'}`;
}

/** Unique 9-digit mobile (matches app FIELD_LIMITS.mobile.min = 9). */
export function generateUniqueOmanMobile(extraUsed: Iterable<string> = []): string {
  const used = new Set([...listUsedMobiles(), ...extraUsed]);
  for (let attempt = 0; attempt < 500; attempt++) {
    const mobile = `9${String(Math.floor(100_000_000 + Math.random() * 899_999_999)).slice(0, 8)}`;
    if (mobile.length === 9 && !used.has(mobile)) return mobile;
  }
  throw new Error('Unable to generate a unique Oman mobile number');
}

/**
 * Persist a successfully created account (append-only).
 * Mutates USER_ACCOUNTS and rewrites this TypeScript file.
 */
export function appendCreatedAccount(account: OmanUserAccount): void {
  const key = account.accountName;
  if (USER_ACCOUNTS[key]) {
    throw new Error(`Refusing to overwrite existing account ${key}`);
  }
  if (account.status !== 'CREATED') {
    throw new Error(`Only CREATED accounts may be persisted (got status=${account.status})`);
  }

  const emailLower = account.email.toLowerCase();
  for (const existing of Object.values(USER_ACCOUNTS)) {
    if (existing.email.toLowerCase() === emailLower) {
      throw new Error(`Email already stored for ${existing.accountName}: ${account.email}`);
    }
  }

  USER_ACCOUNTS[key] = account;
  rewriteAccountsFile();
}

function serializeAccount(account: OmanUserAccount): string {
  return [
    `  ${account.accountName}: {`,
    `    accountNumber: ${account.accountNumber},`,
    `    accountName: '${account.accountName}',`,
    `    firstName: '${escapeTs(account.firstName)}',`,
    `    lastName: '${escapeTs(account.lastName)}',`,
    `    email: '${escapeTs(account.email)}',`,
    `    mobile: '${escapeTs(account.mobile)}',`,
    `    password: '${escapeTs(account.password)}',`,
    `    status: 'CREATED',`,
    `  },`,
  ].join('\n');
}

function escapeTs(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function rewriteAccountsFile(): void {
  const source = fs.readFileSync(ACCOUNTS_FILE, 'utf8');
  const startMarker = '  // --- BEGIN_ACCOUNTS ---';
  const endMarker = '  // --- END_ACCOUNTS ---';
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker);
  if (start < 0 || end < 0 || end < start) {
    throw new Error('user-accounts.ts markers BEGIN_ACCOUNTS / END_ACCOUNTS are missing');
  }

  const sorted = Object.values(USER_ACCOUNTS).sort((a, b) => a.accountNumber - b.accountNumber);
  const block =
    sorted.length === 0
      ? `${startMarker}\n${endMarker}`
      : `${startMarker}\n${sorted.map(serializeAccount).join('\n')}\n${endMarker}`;

  const next = source.slice(0, start) + block + source.slice(end + endMarker.length);
  fs.writeFileSync(ACCOUNTS_FILE, next, 'utf8');
}
