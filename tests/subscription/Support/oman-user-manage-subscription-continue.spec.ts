/**
 * OMAN — Continue from logged-in user (no Sign Up / Support restart).
 * Login → Release Notes Cancel → Settings → Manage Subscription → expand product → verify Add-Ons.
 */

import { expect } from '@playwright/test';
import { test } from '../../../Helpers/subscription/subscriptionTest';
import { SignInPage } from '../../../pageObjects/subscription/user/SignInPage';
import { ManageSubscriptionPage } from '../../../pageObjects/subscription/user/ManageSubscriptionPage';
import { loadFirstSubscriptionUser } from '../../../Helpers/subscription/user/auth/first-subscription-user';
import { CREATE_SUBSCRIPTION_VALUES } from '../../../testData/subscription/user/firstSubscriptionActivationTestData';
import { OMAN_LOGIN_HOST } from '../../../testData/subscription/user/accountSetupTestData';
import { log, loggedStep } from '../../../utils/subscription/logger';

const targetEmail = process.env.UAT_EMAIL ?? 'mayur.telke+uat8@perennialsys.com';

test(`OMAN | continue Manage Subscription Add-On verify — ${targetEmail}`, async ({ browser }) => {
  test.setTimeout(10 * 60_000);

  const saved = loadFirstSubscriptionUser();
  expect(saved?.email).toBe(targetEmail);
  expect(saved?.password).toBeTruthy();
  expect(
    saved?.expectedSubscriptionData,
    'expectedSubscriptionData must be saved from Create Subscription step'
  ).toBeTruthy();

  const userContext = await browser.newContext();
  const userPage = await userContext.newPage();
  const userSignIn = new SignInPage(userPage);
  const manage = new ManageSubscriptionPage(userPage);

  try {
    await loggedStep('Login — Continue only (English default)', async () => {
      await userPage.context().clearCookies();
      await userSignIn.reloginAfterMarkPayment({
        email: saved!.email,
        password: saved!.password,
      });
      expect(userSignIn.page.url()).toContain(OMAN_LOGIN_HOST);
      await manage.dismissActivationPendingIfPresent();
      log.pass(`Logged in as ${saved!.email}`);
    });

    await loggedStep('Release Notes — Cancel if displayed', async () => {
      await manage.dismissReleaseNotesIfPresent();
    });

    await loggedStep('Settings → Manage Subscription', async () => {
      await manage.openViaSettings();
      log.pass('Manage Subscription page loaded');
    });

    await loggedStep('Expand product and verify Add-On values', async () => {
      const productName = await manage.expandProductDetails(CREATE_SUBSCRIPTION_VALUES.product);
      log.data('Product Name', productName);

      const expected = saved!.expectedSubscriptionData!;
      log.data('Create Subscription values', JSON.stringify(expected));

      const displayed = await manage.expectAddonValuesMatch(expected);
      log.data('Manage Subscription values', JSON.stringify(displayed));
      log.pass('API Count, User Count, and Business Count matched');
    });
  } finally {
    await userContext.close();
  }
});
