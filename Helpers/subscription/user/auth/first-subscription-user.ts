/**
 * Source of truth for the Oman first-subscription E2E user.
 * Persists to first-subscription-user.json when signup succeeds
 * so later cases can reuse the same credentials.
 */

import fs from 'fs';
import path from 'path';
import type { ManageSubscriptionAddonValues } from '../../../../testData/subscription/types/user/manageSubscription.types';

export interface FirstSubscriptionUser {
  email: string;
  password: string;
  uatIndex: number;
  savedAt: string;
  tin?: string;
  organizationName?: string;
  /** Values entered on Support Create Subscription — used for User Portal comparison. */
  expectedSubscriptionData?: ManageSubscriptionAddonValues;
}

const FILE_PATH = path.join(__dirname, 'first-subscription-user.json');

/** In-memory cache — refreshed from disk on load/save. */
export let FIRST_SUBSCRIPTION_USER: FirstSubscriptionUser | null = null;

function readFromDisk(): FirstSubscriptionUser | null {
  try {
    if (!fs.existsSync(FILE_PATH)) return null;
    const raw = fs.readFileSync(FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as FirstSubscriptionUser;
    if (!parsed?.email || typeof parsed.uatIndex !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function loadFirstSubscriptionUser(): FirstSubscriptionUser | null {
  FIRST_SUBSCRIPTION_USER = readFromDisk();
  return FIRST_SUBSCRIPTION_USER;
}

export function saveFirstSubscriptionUser(user: FirstSubscriptionUser): void {
  FIRST_SUBSCRIPTION_USER = user;
  fs.writeFileSync(FILE_PATH, JSON.stringify(user, null, 2), 'utf8');
}

export function getFirstSubscriptionUser(): FirstSubscriptionUser {
  if (!FIRST_SUBSCRIPTION_USER) {
    FIRST_SUBSCRIPTION_USER = readFromDisk();
  }
  if (!FIRST_SUBSCRIPTION_USER) {
    throw new Error('FIRST_SUBSCRIPTION_USER is not set. Run the first-subscription signup E2E first.');
  }
  return FIRST_SUBSCRIPTION_USER;
}

export function updateFirstSubscriptionUser(partial: Partial<FirstSubscriptionUser>): void {
  const current = getFirstSubscriptionUser();
  saveFirstSubscriptionUser({ ...current, ...partial });
}
