/**
 * Partner authenticated session helpers.
 * Partner app stores auth in sessionStorage (`persist:root`), which Playwright
 * storageState does not capture — we persist it alongside storageState.
 */

import fs from 'fs';
import path from 'path';

/** Relative to project root (Playwright resolves from cwd). */
export const PARTNER_AUTH_FILE = path.join('playwright', '.auth', 'partner-auth.json');

/** sessionStorage dump (redux-persist auth) — required for Partner session reuse. */
export const PARTNER_SESSION_FILE = path.join('playwright', '.auth', 'partner-session.json');

/** Spec folders that require an authenticated Partner session (not auth UI tests). */
export const PARTNER_AUTHENTICATED_TEST_MATCH = [
  'partner/addon/**/*.spec.ts',
  'partner/dashboard/**/*.spec.ts',
  'partner/leads/**/*.spec.ts',
  'partner/subscription/**/*.spec.ts',
  'partner/payment/**/*.spec.ts',
];

export function ensurePartnerAuthDir(): void {
  fs.mkdirSync(path.dirname(PARTNER_AUTH_FILE), { recursive: true });
}

export function writePartnerSessionStorage(data: Record<string, string>): void {
  ensurePartnerAuthDir();
  fs.writeFileSync(PARTNER_SESSION_FILE, JSON.stringify(data, null, 2), 'utf8');
}

/** Raw JSON string for addInitScript, or null if missing. */
export function readPartnerSessionStorageRaw(): string | null {
  if (!fs.existsSync(PARTNER_SESSION_FILE)) return null;
  return fs.readFileSync(PARTNER_SESSION_FILE, 'utf8');
}
