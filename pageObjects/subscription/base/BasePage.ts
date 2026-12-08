/**
 * BasePage — shared navigation and UI helpers for Partner and User portals.
 */

import { type Locator, type Page } from '@playwright/test';

export abstract class BasePage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /** Dismiss language modal when present (first visit / new context).
   * English is already the default — only click Continue; never re-select English. */
  async dismissLanguageModalIfPresent(): Promise<void> {
    const modal = this.page.locator('.language-selection-modal');
    const continueBtn = this.page.getByRole('button', { name: 'Continue' });

    const modalVisible = await modal
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    const continueVisible = await continueBtn
      .waitFor({ state: 'visible', timeout: modalVisible ? 5_000 : 1_500 })
      .then(() => true)
      .catch(() => false);

    if (!modalVisible && !continueVisible) {
      return;
    }

    // Do not click English / العربية — leave the default selection and Continue.
    await continueBtn.click({ timeout: 10_000, force: true });
    await modal.waitFor({ state: 'detached', timeout: 15_000 }).catch(async () => {
      await modal.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => undefined);
    });
    // Ensure modal no longer blocks interactions.
    await modal.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => undefined);
  }

  /** Alias: continue with default language (English already selected). */
  async continueWithDefaultLanguage(): Promise<void> {
    await this.dismissLanguageModalIfPresent();
  }

  /**
   * Navigate with retries for transient network errors
   * (ERR_NETWORK_CHANGED, DNS, aborted frames, etc.).
   */
  protected async gotoWithRetry(url: string, attempts = 5): Promise<void> {
    let lastError: unknown;
    for (let i = 1; i <= attempts; i++) {
      try {
        await this.page.goto(url, { waitUntil: 'domcontentloaded' });
        return;
      } catch (err) {
        lastError = err;
        const message = String(err);
        const transient =
          /ERR_ABORTED|ERR_NETWORK_CHANGED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_RESET|ERR_NAME_NOT_RESOLVED|Timeout|frame was detached/i.test(
            message
          );
        if (!transient || i === attempts) throw err;
        await new Promise<void>((resolve) => setTimeout(resolve, 1000 * i));
      }
    }
    throw lastError;
  }

  async waitForAppLoaderToClear(): Promise<void> {
    const loader = this.page.locator('.app-loader, [aria-label="Loading"]');
    await loader.waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
  }

  protected isSlowTypingEnabled(): boolean {
    return (
      process.env.DEMO_UI === '1' ||
      process.env.DEMO_UI === 'true' ||
      process.env.PWDEBUG === '1' ||
      !!process.env.PWDEBUG
    );
  }

  /** Type into an input slowly in demo/debug so each keystroke is visible. */
  protected async typeValue(locator: Locator, value: string): Promise<void> {
    await locator.click();
    await locator.fill('');
    if (this.isSlowTypingEnabled()) {
      await locator.pressSequentially(value, { delay: 120 });
    } else {
      await locator.fill(value);
    }
  }
}
