/**
 * Forgot Password popup — TC_001 … TC_013 (popup scope only).
 * Does not cover email inbox, reset link, or new-password page.
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { ForgotPasswordPage } from '../../../../pageObjects/subscription/user/ForgotPasswordPage';
import {
  emailWithLeadingSpaces,
  emailWithTrailingSpaces,
  INVALID_EMAIL_SAMPLES,
  registeredEmail,
  unregisteredEmail,
  uppercaseRegisteredEmail,
} from '../../../../testData/subscription/user/forgotPasswordTestData';

test.describe('Oman Forgot Password — Popup Flow', () => {
  let forgotPasswordPage: ForgotPasswordPage;

  test.beforeEach(async ({ page }) => {
    forgotPasswordPage = new ForgotPasswordPage(page);
    await forgotPasswordPage.gotoSignIn();
  });

  // ---------------------------------------------------------------------------
  // Positive
  // ---------------------------------------------------------------------------

  test('TC_001 | Verify Forgot Password button is displayed', async () => {
    await test.step('Verify Forgot Password button is visible and enabled', async () => {
      await forgotPasswordPage.expectForgotPasswordButtonVisible();
      await expect(forgotPasswordPage.forgotPasswordButton).toContainText('Forgot Password?');
    });
  });

  test('TC_002 | Verify Forgot Password popup opens', async () => {
    await test.step('Open Forgot Password popup from Sign In', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    await test.step('Verify popup title is visible', async () => {
      await expect(forgotPasswordPage.modalTitle).toBeVisible();
      await expect(forgotPasswordPage.modalTitle).toHaveText('Forgot Password?');
    });
  });

  test('TC_003 | Verify Email field and Submit button are displayed', async () => {
    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    await test.step('Verify Email field and Submit button', async () => {
      await forgotPasswordPage.expectEmailAndSubmitDisplayed();
    });
  });

  test('TC_004 | Verify registered email submits successfully and success message is displayed', async () => {
    const email = registeredEmail();

    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup(email);
    });

    await test.step(`Enter registered email: ${email}`, async () => {
      await forgotPasswordPage.fillPopupEmail(email);
    });

    await test.step('Click Submit', async () => {
      await forgotPasswordPage.clickSubmit();
    });

    await test.step('Verify success message for password reset link', async () => {
      await forgotPasswordPage.expectSuccessMessage();
    });
  });

  test('TC_005 | Verify Cancel button is displayed', async () => {
    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    await test.step('Verify Cancel is visible and enabled', async () => {
      await forgotPasswordPage.expectCancelDisplayed();
    });
  });

  test('TC_006 | Verify clicking Cancel closes the popup', async () => {
    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    await test.step('Click Cancel', async () => {
      await forgotPasswordPage.clickCancel();
    });

    await test.step('Verify popup closed and Sign In remains visible', async () => {
      await forgotPasswordPage.expectPopupClosed();
    });
  });

  test('TC_007 | Verify popup can be reopened after clicking Cancel', async () => {
    await test.step('Open popup, Cancel, then reopen', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
      await forgotPasswordPage.clickCancel();
      await forgotPasswordPage.expectPopupClosed();
    });

    await test.step('Click Forgot Password again and verify popup opens', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
      await forgotPasswordPage.expectPopupOpen();
    });
  });

  // ---------------------------------------------------------------------------
  // Negative
  // ---------------------------------------------------------------------------

  test('TC_008 | Verify Forgot Password using an unregistered email', async () => {
    const email = unregisteredEmail();

    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    await test.step(`Submit unregistered email: ${email}`, async () => {
      await forgotPasswordPage.submitEmail(email);
    });

    await test.step('Verify unregistered email error is displayed', async () => {
      await forgotPasswordPage.expectUnregisteredError();
    });
  });

  test('TC_009 | Verify blank Email validation', async () => {
    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    await test.step('Leave Email blank and click Submit', async () => {
      await forgotPasswordPage.clearPopupEmail();
      await forgotPasswordPage.clickSubmit();
    });

    await test.step('Verify blank email validation message', async () => {
      await forgotPasswordPage.expectBlankEmailValidation();
    });
  });

  test('TC_010 | Verify invalid email format validation', async () => {
    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    for (const invalid of INVALID_EMAIL_SAMPLES) {
      await test.step(`Submit invalid email: ${invalid}`, async () => {
        await forgotPasswordPage.fillPopupEmail(invalid);
        await forgotPasswordPage.clickSubmit();
        await forgotPasswordPage.expectInvalidEmailValidation();
      });
    }
  });

  test('TC_011 | Verify leading/trailing spaces handling', async () => {
    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    await test.step('Submit email with leading spaces — expect invalid/not accepted', async () => {
      await forgotPasswordPage.fillPopupEmail(emailWithLeadingSpaces());
      await forgotPasswordPage.clickSubmit();
      await forgotPasswordPage.expectInvalidEmailValidation();
    });

    await test.step('Submit email with trailing spaces — expect invalid/not accepted', async () => {
      await forgotPasswordPage.fillPopupEmail(emailWithTrailingSpaces());
      await forgotPasswordPage.clickSubmit();
      await forgotPasswordPage.expectInvalidEmailValidation();
    });
  });

  test('TC_012 | Verify uppercase email is accepted', async () => {
    const email = uppercaseRegisteredEmail();

    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    await test.step(`Submit uppercase email: ${email}`, async () => {
      await forgotPasswordPage.submitEmail(email);
    });

    await test.step('Verify success message', async () => {
      await forgotPasswordPage.expectSuccessMessage();
    });
  });

  test('TC_013 | Verify Submit without entering Email', async () => {
    await test.step('Open Forgot Password popup', async () => {
      await forgotPasswordPage.openForgotPasswordPopup();
    });

    await test.step('Click Submit with empty Email field', async () => {
      await forgotPasswordPage.clearPopupEmail();
      await forgotPasswordPage.clickSubmit();
    });

    await test.step('Verify required email validation', async () => {
      await forgotPasswordPage.expectBlankEmailValidation();
      await expect(forgotPasswordPage.modalTitle).toBeVisible();
    });
  });
});
