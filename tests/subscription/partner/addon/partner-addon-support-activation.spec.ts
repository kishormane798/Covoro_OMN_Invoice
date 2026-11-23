/**
 * Partner Add-On → Support Activate Subscription → Mark Payment
 *
 * File: partner-addon-support-activation.spec.ts
 *
 * Limited regression:
 *  TC_001 — Partner Subscription Plan Add-On
 *  TC_002 — Partner API Count Add-On
 *  TC_003 — Partner User Count Add-On
 *  TC_004 — Support Activate Subscription
 *  TC_005 — Support Mark Payment
 *  TC_006 — End-to-end Partner → Support Activate → Mark Payment
 *
 * Notes (Dev):
 *  - Literal "Enable Create Subscription" not present; mapped to Create Subscription row action.
 *  - Support login visible submit is value="Continue".
 *  - Mark Payment uses `button.markPayment` (enabled only for eligible role/row).
 *  - TODO: Exact Activate / Mark Payment success toast copy not confirmed.
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { PartnerAddOnPage } from '../../../../pageObjects/subscription/partner/PartnerAddOnPage';
import { PartnerSignInPage } from '../../../../pageObjects/subscription/partner/PartnerSignInPage';
import { SupportSignInPage } from '../../../../pageObjects/subscription/support/SupportSignInPage';
import { SupportSubscriptionPage } from '../../../../pageObjects/subscription/support/SupportSubscriptionPage';
import {
  ADDON_TEST_VALUES,
  ADDON_TITLES,
} from '../../../../testData/subscription/partner/partnerAddOnTestData';
import {
  SUPPORT_ACTIVATE,
  supportActivateCredentials,
  supportMarkPaymentCredentials,
} from '../../../../testData/subscription/support/supportTestData';

test.describe('Partner Add-On → Support Activation & Mark Payment', () => {
  // TC_001–TC_005 are independent; TC_006 is a self-contained E2E.

  // ===========================================================================
  // TC_001 — TC_003 — Partner Portal Add-On submissions
  // ===========================================================================

  test.describe('Partner Portal — Add-On requests', () => {
    let addOnPage: PartnerAddOnPage;
    let partnerSignIn: PartnerSignInPage;

    test.beforeEach(async ({ page }) => {
      addOnPage = new PartnerAddOnPage(page);
      partnerSignIn = new PartnerSignInPage(page);
      await addOnPage.login();
      await addOnPage.expectDashboardLoaded();
    });

    test('TC_001 | Verify Partner can submit Subscription Plan Add-On request', async () => {
      await test.step('Open Buy Now / Request Subscription popup', async () => {
        await addOnPage.expectSubscriptionSectionVisible();
        await addOnPage.clickSubscriptionBuyNow();
        await addOnPage.expectPopupOpen(ADDON_TITLES.subscription);
      });

      await test.step('Submit valid Subscription Plan request (or assert pending)', async () => {
        const result = await addOnPage.submitPurchaseOrAssertPending(async () => {
          await addOnPage.fillSubscriptionForm({
            essentialPlan: ADDON_TEST_VALUES.subscription.validEssential,
            apiPlan: ADDON_TEST_VALUES.subscription.validApiPlan,
            enterprisePlan: ADDON_TEST_VALUES.subscription.validEnterprise,
          });
        });
        expect(['submitted', 'pending']).toContain(result);
        if (result === 'submitted') {
          await addOnPage.expectPopupClosed();
        }
        await addOnPage.expectStillOnDashboard();
      });
    });

    test('TC_002 | Verify Partner can submit API Count Add-On request', async () => {
      await test.step('Open API Count Buy More popup', async () => {
        await addOnPage.expectApiCountSectionVisible();
        await addOnPage.clickApiBuyMore();
        await addOnPage.expectPopupOpen(ADDON_TITLES.apiCount);
      });

      await test.step('Submit valid API Count request (or assert pending)', async () => {
        const result = await addOnPage.submitPurchaseOrAssertPending(async () => {
          await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.validMinimum);
        });
        expect(['submitted', 'pending']).toContain(result);
        if (result === 'submitted') {
          await addOnPage.expectPopupClosed();
        }
        await addOnPage.expectStillOnDashboard();
      });
    });

    test('TC_003 | Verify Partner can submit User Count Add-On request', async () => {
      await test.step('Open User Count Buy More popup', async () => {
        await addOnPage.expectUserCountSectionVisible();
        await addOnPage.clickUserBuyMore();
        await addOnPage.expectPopupOpen(ADDON_TITLES.userCount);
      });

      await test.step('Submit valid User Count request (or assert pending)', async () => {
        const result = await addOnPage.submitPurchaseOrAssertPending(async () => {
          await addOnPage.fillUserForm(ADDON_TEST_VALUES.user.validMinimum);
        });
        expect(['submitted', 'pending']).toContain(result);
        if (result === 'submitted') {
          await addOnPage.expectPopupClosed();
        }
        await addOnPage.expectStillOnDashboard();
      });

      await test.step('Logout Partner', async () => {
        // Close any open modal first so Sign Out is reachable.
        if (await addOnPage.modal.isVisible().catch(() => false)) {
          await addOnPage.closePopup().catch(async () => {
            await addOnPage.cancel().catch(() => undefined);
          });
        }
        await partnerSignIn.logout();
        await partnerSignIn.expectStillOnLogin();
      });
    });
  });

  // ===========================================================================
  // TC_004 — Support Activate Subscription
  // ===========================================================================

  test('TC_004 | Verify Support User can Activate Subscription', async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000);

    // Fresh context — Support portal is a different origin from Partner storageState.
    const context = await browser.newContext();
    const supportPage = await context.newPage();
    const supportSignIn = new SupportSignInPage(supportPage);
    const supportSub = new SupportSubscriptionPage(supportPage);

    try {
      await test.step('Login Support (Activate user)', async () => {
        await supportSignIn.login(supportActivateCredentials());
        await supportSignIn.expectLoginSuccessful();
      });

      await test.step('Select UAE and open Partner Subscription', async () => {
        await supportSub.goToUaePartnerSubscription();
        await supportSub.expectPartnerSubscriptionOpened();
      });

      await test.step('Enable Create Subscription (Create Subscription row action)', async () => {
        await supportSub.enableCreateSubscription();
      });

      await test.step('Activate Subscription with description Test', async () => {
        await supportSub.activateSubscription(SUPPORT_ACTIVATE.description);
        await supportSub.expectActivationSuccessful();
      });

      await test.step('Logout Support user', async () => {
        await supportSignIn.logout();
        await supportSignIn.expectLogoutSuccessful();
      });
    } finally {
      await context.close();
      void page;
    }
  });

  // ===========================================================================
  // TC_005 — Support Mark Payment
  // ===========================================================================

  test('TC_005 | Verify Support User can Mark Payment successfully', async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000);

    const context = await browser.newContext();
    const supportPage = await context.newPage();
    const supportSignIn = new SupportSignInPage(supportPage);
    const supportSub = new SupportSubscriptionPage(supportPage);

    try {
      await test.step('Login Support (Mark Payment user)', async () => {
        await supportSignIn.login(supportMarkPaymentCredentials());
        await supportSignIn.expectLoginSuccessful();
      });

      await test.step('Select UAE and open Partner Subscription', async () => {
        await supportSub.goToUaePartnerSubscription();
        await supportSub.expectPartnerSubscriptionOpened();
      });

      await test.step('Mark Payment — fill mandatory fields and submit', async () => {
        await supportSub.markPayment();
        await supportSub.expectMarkPaymentSuccessful();
      });

      await test.step('Logout Support user', async () => {
        await supportSignIn.logout();
        await supportSignIn.expectLogoutSuccessful();
      });
    } finally {
      await context.close();
      void page;
    }
  });

  // ===========================================================================
  // TC_006 — Full E2E
  // ===========================================================================

  test('TC_006 | Complete End-to-End validation from Partner Add-On to Support Activation and Mark Payment', async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);

    const addOnPage = new PartnerAddOnPage(page);
    const partnerSignIn = new PartnerSignInPage(page);

    await test.step('Partner login / dashboard', async () => {
      await addOnPage.login();
      await addOnPage.expectDashboardLoaded();
    });

    await test.step('Submit Subscription Plan Add-On', async () => {
      await addOnPage.clickSubscriptionBuyNow();
      const result = await addOnPage.submitPurchaseOrAssertPending(async () => {
        await addOnPage.fillSubscriptionForm({
          essentialPlan: ADDON_TEST_VALUES.subscription.validEssential,
          apiPlan: ADDON_TEST_VALUES.subscription.validApiPlan,
          enterprisePlan: ADDON_TEST_VALUES.subscription.validEnterprise,
        });
      });
      expect(['submitted', 'pending']).toContain(result);
      if (await addOnPage.modal.isVisible().catch(() => false)) {
        await addOnPage.closePopup().catch(async () => addOnPage.cancel());
      }
    });

    await test.step('Submit API Count Add-On', async () => {
      await addOnPage.clickApiBuyMore();
      const result = await addOnPage.submitPurchaseOrAssertPending(async () => {
        await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.validMinimum);
      });
      expect(['submitted', 'pending']).toContain(result);
      if (await addOnPage.modal.isVisible().catch(() => false)) {
        await addOnPage.closePopup().catch(async () => addOnPage.cancel());
      }
    });

    await test.step('Submit User Count Add-On', async () => {
      await addOnPage.clickUserBuyMore();
      const result = await addOnPage.submitPurchaseOrAssertPending(async () => {
        await addOnPage.fillUserForm(ADDON_TEST_VALUES.user.validMinimum);
      });
      expect(['submitted', 'pending']).toContain(result);
      if (await addOnPage.modal.isVisible().catch(() => false)) {
        await addOnPage.closePopup().catch(async () => addOnPage.cancel());
      }
    });

    await test.step('Logout Partner', async () => {
      await partnerSignIn.logout();
      await partnerSignIn.expectStillOnLogin();
    });

    const activateContext = await browser.newContext();
    const activatePage = await activateContext.newPage();
    const activateSignIn = new SupportSignInPage(activatePage);
    const activateSub = new SupportSubscriptionPage(activatePage);

    try {
      await test.step('Support login (Activate) + UAE Partner Subscription', async () => {
        await activateSignIn.login(supportActivateCredentials());
        await activateSignIn.expectLoginSuccessful();
        await activateSub.goToUaePartnerSubscription();
      });

      await test.step('Activate Subscription', async () => {
        await activateSub.enableCreateSubscription();
        await activateSub.activateSubscription(SUPPORT_ACTIVATE.description);
        await activateSub.expectActivationSuccessful();
      });

      await test.step('Logout Activate Support user', async () => {
        await activateSignIn.logout();
        await activateSignIn.expectLogoutSuccessful();
      });
    } finally {
      await activateContext.close();
    }

    const paymentContext = await browser.newContext();
    const paymentPage = await paymentContext.newPage();
    const paymentSignIn = new SupportSignInPage(paymentPage);
    const paymentSub = new SupportSubscriptionPage(paymentPage);

    try {
      await test.step('Support login (Mark Payment) + UAE Partner Subscription', async () => {
        await paymentSignIn.login(supportMarkPaymentCredentials());
        await paymentSignIn.expectLoginSuccessful();
        await paymentSub.goToUaePartnerSubscription();
      });

      await test.step('Mark Payment', async () => {
        await paymentSub.markPayment();
        await paymentSub.expectMarkPaymentSuccessful();
      });

      await test.step('Logout Mark Payment Support user', async () => {
        await paymentSignIn.logout();
        await paymentSignIn.expectLogoutSuccessful();
      });
    } finally {
      await paymentContext.close();
    }
  });
});
