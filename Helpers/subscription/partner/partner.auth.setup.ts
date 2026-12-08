/**
 * Partner auth setup — login once, save storageState + sessionStorage for reuse.
 */

import { test as setup, expect } from '@playwright/test';
import { PartnerSignInPage } from '../../../pageObjects/subscription/partner/PartnerSignInPage';
import { validPartnerCredentials } from '../../../testData/subscription/partner/partnerSigninTestData';
import { PARTNER_ROUTES } from '../../../testData/subscription/partner/partnerSignupTestData';
import {
  ensurePartnerAuthDir,
  PARTNER_AUTH_FILE,
  writePartnerSessionStorage,
} from '../../../utils/subscription/partnerAuth';

setup('authenticate Partner and save storageState', async ({ page }) => {
  ensurePartnerAuthDir();

  const partnerSignIn = new PartnerSignInPage(page);
  await partnerSignIn.gotoLogin();
  await partnerSignIn.login(validPartnerCredentials());
  await partnerSignIn.expectPartnerDashboard();
  await expect(page).toHaveURL(new RegExp(PARTNER_ROUTES.dashboard));

  // Partner auth lives in sessionStorage (redux-persist) — capture explicitly.
  const sessionStorageData = await page.evaluate(() => {
    const out: Record<string, string> = {};
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (!key) continue;
      out[key] = sessionStorage.getItem(key) ?? '';
    }
    return out;
  });
  writePartnerSessionStorage(sessionStorageData);

  await page.context().storageState({ path: PARTNER_AUTH_FILE });
});
