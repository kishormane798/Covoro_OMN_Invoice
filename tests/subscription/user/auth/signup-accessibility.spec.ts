/**
 * Sign Up — Accessibility: tab order, keyboard, focus, ARIA
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { demoStep, highlightElement, screenshotStep } from '../../../../utils/subscription/uiDemo';

test.describe('Oman Sign Up — Accessibility', () => {
  test.beforeEach(async ({ signupPage }) => {
    await signupPage.goto();
  });

  test('Tab navigation moves focus across primary fields', async ({ signupPage }) => {
    await demoStep(
      'Tab through primary fields',
      async () => {
        await signupPage.tabThroughPrimaryFields();
      },
      signupPage.page
    );
  });

  test('Keyboard navigation can reach Sign Up button', async ({ signupPage, page }) => {
    await demoStep(
      'Focus first field',
      async () => {
        await highlightElement(signupPage.firstNameInput);
        await signupPage.firstNameInput.focus();
      },
      page
    );

    await demoStep(
      'Tab until Sign Up is focused',
      async () => {
        let focusedSignUp = false;
        for (let i = 0; i < 20; i++) {
          await page.keyboard.press('Tab');
          const isFocused = await signupPage.signUpButton.evaluate(
            (el) => el === document.activeElement
          );
          if (isFocused) {
            focusedSignUp = true;
            break;
          }
        }
        expect(focusedSignUp).toBeTruthy();
      },
      page
    );
  });

  test('Password visibility toggles expose ARIA labels', async ({ signupPage }) => {
    await demoStep(
      'Verify ARIA labels on password toggles',
      async () => {
        await signupPage.expectAriaOnPasswordToggles();
      },
      signupPage.page
    );
  });

  test('Required inputs expose required semantics', async ({ signupPage }) => {
    await demoStep(
      'Verify required semantics on mandatory fields',
      async () => {
        await expect(signupPage.firstNameInput).toHaveAttribute('required', '');
        await expect(signupPage.lastNameInput).toHaveAttribute('required', '');
        await expect(signupPage.mobileInput).toHaveAttribute('required', '');
        await expect(signupPage.emailInput).toHaveAttribute('required', '');
      },
      signupPage.page
    );
  });

  test('Focus ring / focusable state on First Name', async ({ signupPage, page }) => {
    await demoStep(
      'Focus First Name input',
      async () => {
        await highlightElement(signupPage.firstNameInput);
        await signupPage.firstNameInput.focus();
        await expect(signupPage.firstNameInput).toBeFocused();
      },
      page
    );
  });

  test('Enter key on Sign Up submits when focused', async ({ signupPage, page }) => {
    await demoStep(
      'Focus Sign Up button',
      async () => {
        await highlightElement(signupPage.signUpButton);
        await signupPage.signUpButton.focus();
      },
      page
    );

    await demoStep(
      'Press Enter and verify mandatory validation',
      async () => {
        await page.keyboard.press('Enter');
        await signupPage.expectSignupUrl();
        await expect(signupPage.page.getByText('Please enter first name.')).toBeVisible();
      },
      page
    );

    await screenshotStep(page, 'accessibility-enter-submit-validation');
  });
});
