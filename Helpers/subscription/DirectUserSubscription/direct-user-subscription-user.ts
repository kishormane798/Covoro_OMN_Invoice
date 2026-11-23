/**
 * Source of truth for the Direct User Subscription automation COPY.
 * Persists to direct-user-subscription-user.json — isolated from master
 * (tests/user/auth/first-subscription-user.json).
 */

import fs from 'fs';
import path from 'path';
import type { ManageSubscriptionAddonValues } from '../../../testData/subscription/types/user/manageSubscription.types';

export interface DirectUserSubscriptionUser {
  email: string;
  password: string;
  uatIndex: number;
  savedAt: string;
  tin?: string;
  organizationName?: string;
  /** Values entered on Support Create Subscription — used for User Portal comparison. */
  expectedSubscriptionData?: ManageSubscriptionAddonValues;
}

const FILE_PATH = path.join(__dirname, 'direct-user-subscription-user.json');

/** In-memory cache — refreshed from disk on load/save. */
export let DIRECT_USER_SUBSCRIPTION_USER: DirectUserSubscriptionUser | null = null;

function readFromDisk(): DirectUserSubscriptionUser | null {
  try {
    if (!fs.existsSync(FILE_PATH)) return null;
    const raw = fs.readFileSync(FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DirectUserSubscriptionUser;
    if (!parsed?.email || typeof parsed.uatIndex !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function loadDirectUserSubscriptionUser(): DirectUserSubscriptionUser | null {
  DIRECT_USER_SUBSCRIPTION_USER = readFromDisk();
  return DIRECT_USER_SUBSCRIPTION_USER;
}

export function saveDirectUserSubscriptionUser(user: DirectUserSubscriptionUser): void {
  DIRECT_USER_SUBSCRIPTION_USER = user;
  fs.writeFileSync(FILE_PATH, JSON.stringify(user, null, 2), 'utf8');
}

export function getDirectUserSubscriptionUser(): DirectUserSubscriptionUser {
  if (!DIRECT_USER_SUBSCRIPTION_USER) {
    DIRECT_USER_SUBSCRIPTION_USER = readFromDisk();
  }
  if (!DIRECT_USER_SUBSCRIPTION_USER) {
    throw new Error(
      'DIRECT_USER_SUBSCRIPTION_USER is not set. Run DirectUserSubscriptionautomation signup E2E first.'
    );
  }
  return DIRECT_USER_SUBSCRIPTION_USER;
}

export function updateDirectUserSubscriptionUser(
  partial: Partial<DirectUserSubscriptionUser>
): void {
  const current = getDirectUserSubscriptionUser();
  saveDirectUserSubscriptionUser({ ...current, ...partial });
}
