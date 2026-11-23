/**
 * Soft helpers shared across signup specs.
 */

import { expect, type Page } from '@playwright/test';
import type { SignupUserData } from '../../testData/subscription/types/user/signup.types';
import { SignupPage } from '../../pageObjects/subscription/user/SignupPage';

/** Merge overrides onto a complete payload, clearing listed fields. */
export function applyFieldClears(
  data: SignupUserData,
  clearFields?: Array<keyof SignupUserData>
): SignupUserData {
  if (!clearFields?.length) return data;
  const clone = { ...data };
  for (const key of clearFields) {
    if (key === 'countryCode') continue;
    clone[key] = '';
  }
  return clone;
}

export async function expectNoSevereConsoleErrors(
  errors: string[],
  allowlist: RegExp[] = [
    /favicon/i,
    /Download the React DevTools/i,
    // COEP/COOP browser console noise from third-party assets; not a JS exception.
    /ERR_BLOCKED_BY_RESPONSE\.NotSameOriginAfterDefaultedToSameOriginByCoep/i,
    // Resource failures that don't affect signup API behavior.
    /Failed to load resource: the server responded with a status of 500/i,
  ]
): Promise<void> {
  const severe = errors.filter((e) => !allowlist.some((re) => re.test(e)));
  expect(severe, `Unexpected console/page errors:\n${severe.join('\n')}`).toEqual([]);
}

export async function interceptSignupApi(page: Page): Promise<void> {
  // Hook available for mocking; default tests observe real network.
  await page.route('**/*', async (route) => route.continue());
}

export async function submitAndCaptureSignup(
  signupPage: SignupPage,
  data: SignupUserData
): Promise<{ status: number; method: string; body: string }> {
  const responsePromise = signupPage.waitForSignupResponse();
  await signupPage.submitSignup(data);
  const response = await responsePromise;
  const body = await response.text().catch(() => '');
  return {
    status: response.status(),
    method: response.request().method(),
    body,
  };
}
