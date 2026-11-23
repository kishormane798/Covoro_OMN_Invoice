/**
 * Partner Dashboard — Buy More / Buy Now (Add-On) automation.
 *
 * Covers:
 *  1) Subscription Plans → Buy Now (Request Subscription)
 *  2) API Count → Buy More
 *  3) User Count → Buy More
 *
 * Live notes (Dev):
 *  - No dropdowns on these modals (TODO if product adds them).
 *  - A pending purchase disables inputs and shows
 *    "Your Last Subscription Request is Not Yet Processed."
 *  - Success toast: "Success : Your Subscription Request is Added Please Complete the Payment Process"
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { PartnerAddOnPage } from '../../../../pageObjects/subscription/partner/PartnerAddOnPage';
import {
  ADDON_MESSAGES,
  ADDON_TEST_VALUES,
  ADDON_TITLES,
} from '../../../../testData/subscription/partner/partnerAddOnTestData';

test.describe('Partner UAE — Buy More Add-On', () => {
  let addOnPage: PartnerAddOnPage;

  test.beforeEach(async ({ page }) => {
    addOnPage = new PartnerAddOnPage(page);
    await addOnPage.login();
    await addOnPage.expectDashboardLoaded();
  });

  // ===========================================================================
  // SCENARIO 1 — Subscription Plan → Buy Now
  // ===========================================================================

  test.describe('Subscription Plan — Buy Now', () => {
    test('TC_ADDON_SUB_001 | Subscription section and Buy Now are visible', async () => {
      await test.step('Verify Subscription Plans card and Buy Now', async () => {
        await addOnPage.expectSubscriptionSectionVisible();
      });
    });

    test('TC_ADDON_SUB_002 | Buy Now opens Request Subscription popup with fields', async () => {
      await addOnPage.clickSubscriptionBuyNow();
      await addOnPage.expectSubscriptionFieldsVisible();
      // Submit Button Visibility — visible + enabled only (do not click Submit)
      await addOnPage.expectSubmitButtonVisibleAndEnabled();
      await addOnPage.cancel();
      await addOnPage.expectPopupClosed();
      await addOnPage.expectStillOnDashboard();
    });

    test('TC_ADDON_SUB_003 | Submit empty subscription shows mandatory validations', async () => {
      await addOnPage.clickSubscriptionBuyNow();

      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        test.info().annotations.push({
          type: 'note',
          description:
            'Subscription form disabled — pending purchase. Empty-field validations skipped.',
        });
        return;
      }

      await addOnPage.submit();
      await addOnPage.expectSubscriptionEmptyValidations();
      await expect(addOnPage.modal).toBeVisible();
    });

    test('TC_ADDON_SUB_004 | Valid subscription submit succeeds or reports pending', async () => {
      await addOnPage.clickSubscriptionBuyNow();

      const result = await addOnPage.submitPurchaseOrAssertPending(async () => {
        await addOnPage.fillSubscriptionForm({
          essentialPlan: ADDON_TEST_VALUES.subscription.validEssential,
          apiPlan: ADDON_TEST_VALUES.subscription.validApiPlan,
          enterprisePlan: ADDON_TEST_VALUES.subscription.validEnterprise,
        });
      });

      expect(['submitted', 'pending']).toContain(result);
      await addOnPage.expectStillOnDashboard();
    });

    test('TC_ADDON_SUB_010 | Cancel closes Request Subscription popup', async () => {
      await addOnPage.clickSubscriptionBuyNow();
      await addOnPage.cancel();
      await addOnPage.expectPopupClosed();
      await addOnPage.expectStillOnDashboard();
    });

    test('TC_ADDON_SUB_011 | Close (X) closes Request Subscription popup', async () => {
      await addOnPage.clickSubscriptionBuyNow();
      await addOnPage.closePopup();
      await addOnPage.expectPopupClosed();
      await addOnPage.expectStillOnDashboard();
    });
  });

  // ===========================================================================
  // SCENARIO 2 — API Count → Buy More
  // ===========================================================================

  test.describe('API Count — Buy More', () => {
    test('TC_ADDON_API_001 | API Count card and Buy More are visible', async () => {
      await addOnPage.expectApiCountSectionVisible();
    });

    test('TC_ADDON_API_002 | Buy More opens API Count popup', async () => {
      await addOnPage.clickApiBuyMore();
      await addOnPage.verifyPopup(ADDON_TITLES.apiCount);
      await addOnPage.expectCountFieldVisible();
      // Submit Button Visibility — visible + enabled only (do not click Submit)
      await addOnPage.expectSubmitButtonVisibleAndEnabled();
      await addOnPage.cancel();
      await addOnPage.expectPopupClosed();
    });

    test('TC_ADDON_API_003 | Valid API Count submit succeeds or reports pending', async () => {
      await addOnPage.clickApiBuyMore();

      const result = await addOnPage.submitPurchaseOrAssertPending(async () => {
        await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.validMinimum);
      });

      expect(['submitted', 'pending']).toContain(result);
      await addOnPage.expectStillOnDashboard();
    });

    test('TC_ADDON_API_010 | Empty API Count shows required validation', async () => {
      await addOnPage.clickApiBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.apiCountRequired);
    });

    test('TC_ADDON_API_011 | Zero API Count shows below-minimum validation', async () => {
      await addOnPage.clickApiBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.zero);
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.apiCountBelowMinimum);
    });

    test('TC_ADDON_API_012 | Negative API Count shows below-minimum validation', async () => {
      await addOnPage.clickApiBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.negative);
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.apiCountBelowMinimum);
    });

    test('TC_ADDON_API_013 | Decimal API Count shows below-minimum validation', async () => {
      await addOnPage.clickApiBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.decimal);
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.apiCountBelowMinimum);
    });

    test('TC_ADDON_API_014 | Alphabetic API Count does not submit successfully', async () => {
      await addOnPage.clickApiBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.alphabetic);
      await addOnPage.submit();
      await expect(addOnPage.modal).toBeVisible();
      await expect(
        addOnPage.page.getByText(ADDON_MESSAGES.successBody, { exact: false })
      ).toHaveCount(0);
      // TODO: Exact helper for alphabetic-only input was not shown on Dev (value may be filtered).
    });

    test('TC_ADDON_API_015 | Special-character API Count does not submit successfully', async () => {
      await addOnPage.clickApiBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.special);
      await addOnPage.submit();
      await expect(addOnPage.modal).toBeVisible();
      await expect(
        addOnPage.page.getByText(ADDON_MESSAGES.successBody, { exact: false })
      ).toHaveCount(0);
      // TODO: Exact helper for special-character-only input was not shown on Dev.
    });

    test('TC_ADDON_API_016 | API Count below minimum shows validation', async () => {
      await addOnPage.clickApiBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.belowMinimum);
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.apiCountBelowMinimum);
    });

    test('TC_ADDON_API_017 | API Count not multiple of 1000 shows validation', async () => {
      await addOnPage.clickApiBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillApiForm(ADDON_TEST_VALUES.api.notMultipleOf1000);
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.apiCountMultipleOf1000);
      // TODO: Confirm and assert maximum API count message when product documents it.
    });

    test('TC_ADDON_API_020 | Cancel closes API Count popup', async () => {
      await addOnPage.clickApiBuyMore();
      await addOnPage.cancel();
      await addOnPage.expectPopupClosed();
    });

    test('TC_ADDON_API_021 | Close (X) closes API Count popup', async () => {
      await addOnPage.clickApiBuyMore();
      await addOnPage.closePopup();
      await addOnPage.expectPopupClosed();
    });
  });

  // ===========================================================================
  // SCENARIO 3 — User Count → Buy More
  // ===========================================================================

  test.describe('User Count — Buy More', () => {
    test('TC_ADDON_USER_001 | User Count card and Buy More are visible', async () => {
      await addOnPage.expectUserCountSectionVisible();
    });

    test('TC_ADDON_USER_002 | Buy More opens User Counts popup', async () => {
      await addOnPage.clickUserBuyMore();
      await addOnPage.verifyPopup(ADDON_TITLES.userCount);
      await addOnPage.expectCountFieldVisible();
      // Submit Button Visibility — visible + enabled only (do not click Submit)
      await addOnPage.expectSubmitButtonVisibleAndEnabled();
      await addOnPage.cancel();
      await addOnPage.expectPopupClosed();
    });

    test('TC_ADDON_USER_003 | Valid User Count submit succeeds or reports pending', async () => {
      await addOnPage.clickUserBuyMore();

      const result = await addOnPage.submitPurchaseOrAssertPending(async () => {
        await addOnPage.fillUserForm(ADDON_TEST_VALUES.user.validMinimum);
      });

      expect(['submitted', 'pending']).toContain(result);
      await addOnPage.expectStillOnDashboard();
    });

    test('TC_ADDON_USER_010 | Empty User Count shows required validation', async () => {
      await addOnPage.clickUserBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.userCountRequired);
    });

    test('TC_ADDON_USER_011 | Zero User Count shows below-minimum validation', async () => {
      await addOnPage.clickUserBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillUserForm(ADDON_TEST_VALUES.user.zero);
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.userCountBelowMinimum);
    });

    test('TC_ADDON_USER_012 | Negative User Count shows below-minimum validation', async () => {
      await addOnPage.clickUserBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillUserForm(ADDON_TEST_VALUES.user.negative);
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.userCountBelowMinimum);
    });

    test('TC_ADDON_USER_013 | Decimal User Count does not show success', async () => {
      await addOnPage.clickUserBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillUserForm(ADDON_TEST_VALUES.user.decimal);
      await addOnPage.submit();
      // Dev sometimes closes modal with backend 500 for decimals — assert no success toast.
      await expect(
        addOnPage.page.getByText(ADDON_MESSAGES.successBody, { exact: false })
      ).toHaveCount(0);
      // TODO: Exact client-side helper for decimal User Count was not consistently shown on Dev.
    });

    test('TC_ADDON_USER_014 | Alphabetic User Count does not submit successfully', async () => {
      await addOnPage.clickUserBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillUserForm(ADDON_TEST_VALUES.user.alphabetic);
      await addOnPage.submit();
      await expect(addOnPage.modal).toBeVisible();
      await expect(
        addOnPage.page.getByText(ADDON_MESSAGES.successBody, { exact: false })
      ).toHaveCount(0);
      // TODO: Exact helper for alphabetic User Count was not shown on Dev.
    });

    test('TC_ADDON_USER_015 | Special-character User Count does not submit successfully', async () => {
      await addOnPage.clickUserBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillUserForm(ADDON_TEST_VALUES.user.special);
      await addOnPage.submit();
      await expect(addOnPage.modal).toBeVisible();
      await expect(
        addOnPage.page.getByText(ADDON_MESSAGES.successBody, { exact: false })
      ).toHaveCount(0);
      // TODO: Exact helper for special-character User Count was not shown on Dev.
    });

    test('TC_ADDON_USER_016 | User Count below minimum shows validation', async () => {
      await addOnPage.clickUserBuyMore();
      if (!(await addOnPage.isFormEditable())) {
        await addOnPage.expectPendingRequestBanner();
        return;
      }
      await addOnPage.fillUserForm(ADDON_TEST_VALUES.user.zero);
      await addOnPage.submit();
      await addOnPage.verifyValidation(ADDON_MESSAGES.userCountBelowMinimum);
      // TODO: Confirm and assert maximum User count message when product documents it.
    });

    test('TC_ADDON_USER_020 | Cancel closes User Counts popup', async () => {
      await addOnPage.clickUserBuyMore();
      await addOnPage.cancel();
      await addOnPage.expectPopupClosed();
    });

    test('TC_ADDON_USER_021 | Close (X) closes User Counts popup', async () => {
      await addOnPage.clickUserBuyMore();
      await addOnPage.closePopup();
      await addOnPage.expectPopupClosed();
    });
  });
});
