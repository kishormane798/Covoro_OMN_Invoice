/**
 * Sign Up — Responsive viewports (Desktop / Laptop / Tablet / Mobile)
 * Console hygiene checks included.
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { VIEWPORTS } from '../../../../utils/subscription/constants';
import { expectNoSevereConsoleErrors } from '../../../../utils/subscription/signupHelpers';
import { demoStep, screenshotStep } from '../../../../utils/subscription/uiDemo';

const presets = [
  VIEWPORTS.desktop,
  VIEWPORTS.laptop,
  VIEWPORTS.tablet,
  VIEWPORTS.mobile,
] as const;

test.describe('Oman Sign Up — Responsive & Console', () => {
  for (const viewport of presets) {
    test(`Signup form usable on ${viewport.name} (${viewport.width}x${viewport.height})`, async ({
      signupPage,
      page,
      consoleCollector,
    }) => {
      await demoStep(
        `Set viewport ${viewport.width}x${viewport.height}`,
        async () => {
          await page.setViewportSize({ width: viewport.width, height: viewport.height });
        },
        page
      );

      await demoStep(
        'Open signup page',
        async () => {
          await signupPage.goto();
        },
        page
      );

      await test.step('Core controls visible', async () => {
        await signupPage.expectHeadingVisible();
        await expect(signupPage.firstNameInput).toBeVisible();
        await expect(signupPage.emailInput).toBeVisible();
        await expect(signupPage.signUpButton).toBeVisible();
        await screenshotStep(page, `responsive-core-controls-${viewport.name}`);
      });

      await test.step('No severe console errors / JS exceptions', async () => {
        await expectNoSevereConsoleErrors(consoleCollector.errors);
        await screenshotStep(page, `responsive-console-check-${viewport.name}`);
      });
    });
  }

  test('No console errors on initial signup load (desktop)', async ({
    signupPage,
    page,
    consoleCollector,
  }) => {
    await demoStep(
      'Open signup page on desktop',
      async () => {
        await signupPage.goto();
      },
      page
    );
    await demoStep(
      'Verify heading and console stability',
      async () => {
        await signupPage.expectHeadingVisible();
        await expectNoSevereConsoleErrors(consoleCollector.errors);
      },
      page
    );
  });
});
