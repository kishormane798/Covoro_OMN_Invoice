/**
 * Subscription specs start from a logged-out browser every test.
 * `freshPage` matches OMN_Login_Test: no storageState and no saved session.
 */

import { expect, type ConsoleMessage } from '@playwright/test';
import { test as base } from '../../Src/baseTest';
import { PartnerAddOnPage } from '../../pageObjects/subscription/partner/PartnerAddOnPage';
import { PartnerSignInPage } from '../../pageObjects/subscription/partner/PartnerSignInPage';
import { PartnerSignupPage } from '../../pageObjects/subscription/partner/PartnerSignupPage';
import { OmanSupportSubscriptionPage } from '../../pageObjects/subscription/support/OmanSupportSubscriptionPage';
import { SupportSignInPage } from '../../pageObjects/subscription/support/SupportSignInPage';
import { SupportSubscriptionPage } from '../../pageObjects/subscription/support/SupportSubscriptionPage';
import { AccountSetupPage } from '../../pageObjects/subscription/user/AccountSetupPage';
import { ForgotPasswordPage } from '../../pageObjects/subscription/user/ForgotPasswordPage';
import { ManageSubscriptionPage } from '../../pageObjects/subscription/user/ManageSubscriptionPage';
import { SignInPage } from '../../pageObjects/subscription/user/SignInPage';
import { SignupPage } from '../../pageObjects/subscription/user/SignupPage';
import { envConfig } from '../../utils/subscription/env';

type ConsoleCollector = {
  errors: string[];
  attach: () => void;
};

type PortalFixtures = {
  signupPage: SignupPage;
  signInPage: SignInPage;
  forgotPasswordPage: ForgotPasswordPage;
  accountSetupPage: AccountSetupPage;
  partnerSignInPage: PartnerSignInPage;
  partnerSignupPage: PartnerSignupPage;
  partnerAddOnPage: PartnerAddOnPage;
  supportSignInPage: SupportSignInPage;
  supportSubscriptionPage: SupportSubscriptionPage;
  omanSupportSubscriptionPage: OmanSupportSubscriptionPage;
  manageSubscriptionPage: ManageSubscriptionPage;
  consoleCollector: ConsoleCollector;
};

export const test = base.extend<PortalFixtures>({
  page: async ({ freshPage }, use) => {
    await freshPage.addInitScript(() => {
      try {
        localStorage.setItem('i18nextLng', 'en');
        localStorage.setItem('language', 'en');
        localStorage.setItem('selectedLanguage', 'en');
        sessionStorage.setItem('languageSelected', 'true');
      } catch {
        /* ignore */
      }
    });
    await use(freshPage);
  },

  signupPage: async ({ page }, use) => {
    await use(new SignupPage(page));
  },

  signInPage: async ({ page }, use) => {
    await use(new SignInPage(page));
  },

  forgotPasswordPage: async ({ page }, use) => {
    await use(new ForgotPasswordPage(page));
  },

  accountSetupPage: async ({ page }, use) => {
    await use(new AccountSetupPage(page));
  },

  partnerSignInPage: async ({ page }, use) => {
    await use(new PartnerSignInPage(page));
  },

  partnerSignupPage: async ({ page }, use) => {
    await use(new PartnerSignupPage(page));
  },

  partnerAddOnPage: async ({ page }, use) => {
    await use(new PartnerAddOnPage(page));
  },

  supportSignInPage: async ({ page }, use) => {
    await use(new SupportSignInPage(page));
  },

  supportSubscriptionPage: async ({ page }, use) => {
    await use(new SupportSubscriptionPage(page));
  },

  omanSupportSubscriptionPage: async ({ page }, use) => {
    await use(new OmanSupportSubscriptionPage(page));
  },

  manageSubscriptionPage: async ({ page }, use) => {
    await use(new ManageSubscriptionPage(page));
  },

  consoleCollector: async ({ page }, use) => {
    const errors: string[] = [];

    const onConsole = (msg: ConsoleMessage) => {
      if (msg.type() === 'error') {
        errors.push(`[console.error] ${msg.text()}`);
      }
    };

    const onPageError = (err: Error) => {
      errors.push(`[pageerror] ${err.message}`);
    };

    page.on('console', onConsole);
    page.on('pageerror', onPageError);

    const collector: ConsoleCollector = {
      errors,
      attach: () => {
        page.off('console', onConsole);
        page.off('pageerror', onPageError);
      },
    };

    await use(collector);
    collector.attach();
  },
});

export { expect, envConfig };
