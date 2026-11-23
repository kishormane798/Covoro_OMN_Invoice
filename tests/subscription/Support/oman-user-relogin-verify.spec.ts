/**
 * OMAN — User Portal relogin only (Continue only on language modal).
 * Pass UAT_EMAIL env or defaults to saved first-subscription user.
 */

import { expect } from '@playwright/test';
import { test } from '../../../Helpers/subscription/subscriptionTest';
import { SignInPage } from '../../../pageObjects/subscription/user/SignInPage';
import { ManageSubscriptionPage } from '../../../pageObjects/subscription/user/ManageSubscriptionPage';
import { loadFirstSubscriptionUser } from '../../../Helpers/subscription/user/auth/first-subscription-user';
import { OMAN_LOGIN_HOST } from '../../../testData/subscription/user/accountSetupTestData';
import { log, loggedStep } from '../../../utils/subscription/logger';

const targetEmail = process.env.UAT_EMAIL ?? 'mayur.telke+uat8@perennialsys.com';

test(`OMAN | user account relogin — ${targetEmail}`, async ({ browser }) => {
  test.setTimeout(10 * 60_000);

  const saved = loadFirstSubscriptionUser();
  expect(saved?.email, `Saved user must be ${targetEmail}`).toBe(targetEmail);
  expect(saved?.password).toBeTruthy();

  const userContext = await browser.newContext();
  const userPage = await userContext.newPage();
  const userSignIn = new SignInPage(userPage);
  const manage = new ManageSubscriptionPage(userPage);

  try {
    await loggedStep('User relogin — fresh context, Continue only on language modal', async () => {
      await userPage.context().clearCookies();
      await userSignIn.reloginAfterMarkPayment({
        email: saved!.email,
        password: saved!.password,
      });
      expect(userSignIn.page.url()).toContain(OMAN_LOGIN_HOST);
      await manage.dismissActivationPendingIfPresent();
      await userSignIn.expectDashboardLoaded();
      log.pass(`Relogin succeeded for ${saved!.email}`);
      if (saved!.tin) log.data('TIN', saved!.tin);
    });
  } finally {
    await userContext.close();
  }
});
