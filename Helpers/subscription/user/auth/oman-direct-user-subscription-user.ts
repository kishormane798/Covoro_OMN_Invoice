/**
 * Source of truth for the Oman Direct User Subscription E2E user.
 * Persists to oman-direct-user-subscription-user.json — isolated from master
 * (tests/user/auth/first-subscription-user.json).
 */

import fs from 'fs';
import path from 'path';
import type { ManageSubscriptionAddonValues } from '../../../../testData/subscription/types/user/manageSubscription.types';

export interface OmanDirectUserSubscriptionUser {
  email: string;
  password: string;
  uatIndex: number;
  savedAt: string;
  tin?: string;
  organizationName?: string;
  /** Values entered on Support Create Subscription — used for User Portal comparison. */
  expectedSubscriptionData?: ManageSubscriptionAddonValues;
}

const FILE_PATH = path.join(__dirname, 'oman-direct-user-subscription-user.json');

/** In-memory cache — refreshed from disk on load/save. */
export let OMAN_DIRECT_USER_SUBSCRIPTION_USER: OmanDirectUserSubscriptionUser | null = null;

function readFromDisk(): OmanDirectUserSubscriptionUser | null {
  try {
    if (!fs.existsSync(FILE_PATH)) return null;
    const raw = fs.readFileSync(FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as OmanDirectUserSubscriptionUser;
    if (!parsed?.email || typeof parsed.uatIndex !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function loadOmanDirectUserSubscriptionUser(): OmanDirectUserSubscriptionUser | null {
  OMAN_DIRECT_USER_SUBSCRIPTION_USER = readFromDisk();
  return OMAN_DIRECT_USER_SUBSCRIPTION_USER;
}

export function saveOmanDirectUserSubscriptionUser(user: OmanDirectUserSubscriptionUser): void {
  OMAN_DIRECT_USER_SUBSCRIPTION_USER = user;
  fs.writeFileSync(FILE_PATH, JSON.stringify(user, null, 2), 'utf8');
}

export function getOmanDirectUserSubscriptionUser(): OmanDirectUserSubscriptionUser {
  if (!OMAN_DIRECT_USER_SUBSCRIPTION_USER) {
    OMAN_DIRECT_USER_SUBSCRIPTION_USER = readFromDisk();
  }
  if (!OMAN_DIRECT_USER_SUBSCRIPTION_USER) {
    throw new Error(
      'OMAN_DIRECT_USER_SUBSCRIPTION_USER is not set. Run Oman Direct User Subscription signup E2E first.'
    );
  }
  return OMAN_DIRECT_USER_SUBSCRIPTION_USER;
}

export function updateOmanDirectUserSubscriptionUser(
  partial: Partial<OmanDirectUserSubscriptionUser>
): void {
  const current = getOmanDirectUserSubscriptionUser();
  saveOmanDirectUserSubscriptionUser({ ...current, ...partial });
}
