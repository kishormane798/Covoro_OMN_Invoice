/**
 * Persistence for Direct User Free Trial automation.
 * Isolated from DirectUserSubscriptionautomation and Support Master.
 * Password is never stored — login uses FIRST_SUB_PASSWORD from test-data.
 */

import fs from 'fs';
import path from 'path';

export interface DirectUserFreeTrialUser {
  email: string;
  uatIndex: number;
  savedAt: string;
  tin?: string;
  organizationName?: string;
  freeTrialActivated?: boolean;
}

const FILE_PATH = path.join(__dirname, 'direct-user-free-trial-user.json');

export let DIRECT_USER_FREE_TRIAL_USER: DirectUserFreeTrialUser | null = null;

function readFromDisk(): DirectUserFreeTrialUser | null {
  try {
    if (!fs.existsSync(FILE_PATH)) return null;
    const parsed = JSON.parse(fs.readFileSync(FILE_PATH, 'utf8')) as DirectUserFreeTrialUser;
    if (!parsed?.email || typeof parsed.uatIndex !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function loadDirectUserFreeTrialUser(): DirectUserFreeTrialUser | null {
  DIRECT_USER_FREE_TRIAL_USER = readFromDisk();
  return DIRECT_USER_FREE_TRIAL_USER;
}

export function saveDirectUserFreeTrialUser(user: DirectUserFreeTrialUser): void {
  DIRECT_USER_FREE_TRIAL_USER = user;
  fs.writeFileSync(FILE_PATH, JSON.stringify(user, null, 2), 'utf8');
}

export function getDirectUserFreeTrialUser(): DirectUserFreeTrialUser {
  if (!DIRECT_USER_FREE_TRIAL_USER) {
    DIRECT_USER_FREE_TRIAL_USER = readFromDisk();
  }
  if (!DIRECT_USER_FREE_TRIAL_USER) {
    throw new Error(
      'DIRECT_USER_FREE_TRIAL_USER is not set. Run direct-user-free-trial-subscription signup first.'
    );
  }
  return DIRECT_USER_FREE_TRIAL_USER;
}

export function updateDirectUserFreeTrialUser(
  partial: Partial<DirectUserFreeTrialUser>
): void {
  const current = getDirectUserFreeTrialUser();
  saveDirectUserFreeTrialUser({ ...current, ...partial });
}

export const UFREE_EMAIL_PREFIX = 'ufree';
export const UFREE_MAX_INDEX = 999;
export const UFREE_EMAIL_PATTERN =
  /^mayur\.telke\+ufree(\d{3})@perennialsys\.com$/;

export function buildUfreeEmail(index: number): string {
  const suffix = String(index).padStart(3, '0');
  if (!/^\d{3}$/.test(suffix)) {
    throw new Error(`ufree suffix must be 3 digits, got: ${suffix}`);
  }
  return `mayur.telke+${UFREE_EMAIL_PREFIX}${suffix}@perennialsys.com`;
}

/** Next unused ufree index from saved sequence (001 if none / non-ufree email). */
export function nextUfreeStartIndex(saved: DirectUserFreeTrialUser | null): number {
  const match = saved?.email?.match(UFREE_EMAIL_PATTERN);
  if (match) {
    return Math.min(Number(match[1]) + 1, UFREE_MAX_INDEX);
  }
  if (saved?.uatIndex && saved.email?.includes('+ufree')) {
    return Math.min(saved.uatIndex + 1, UFREE_MAX_INDEX);
  }
  return 1;
}
