import { chromium, FullConfig, type Page } from '@playwright/test';
import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import dotenv from 'dotenv';
import path from 'path';
import { LoginPage } from '../pageObjects/OMN_LoginPage';
import { resolveBaseUrl } from './appConfig';
import {
  clearSiteUnavailableMarker,
  writeSiteUnavailableMarker,
} from './siteUnavailableMarker';
import { clearConsecutiveFailSkipMarker } from './consecutiveFailSkip';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const REPO_ROOT = path.resolve(__dirname, '..');
const STORAGE_STATE_FILE = path.join(REPO_ROOT, 'storageState.json');
const SESSION_STORAGE_FILE = path.join(REPO_ROOT, 'sessionStorage.json');

/** Headed locally so /login can reach DOMContentLoaded; CI stays headless. */
function resolveGlobalSetupHeadless(): boolean {
  const raw = process.env.PW_HEADED?.trim().toLowerCase();
  if (raw === "1" || raw === "true") return false;
  if (raw === "0" || raw === "false") return true;
  return Boolean(process.env.CI);
}

function deleteAuthSnapshots(): void {
  for (const file of [STORAGE_STATE_FILE, SESSION_STORAGE_FILE]) {
    if (existsSync(file)) {
      unlinkSync(file);
    }
  }
}

async function captureSessionStorage(page: Page): Promise<Record<string, string>> {
  // App auth is Redux persist in sessionStorage (`persist:root`), not cookies.
  // CI is slower than local: dashboard URL can land before persist flushes.
  await page.waitForFunction(
    () => {
      try {
        return window.sessionStorage.getItem('persist:root') != null;
      } catch {
        return false;
      }
    },
    undefined,
    { timeout: 30_000 }
  );
  return page.evaluate(() => {
    const store: Record<string, string> = {};
    try {
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const key = window.sessionStorage.key(i);
        if (!key) continue;
        store[key] = window.sessionStorage.getItem(key) ?? '';
      }
    } catch {
      /* opaque origin */
    }
    return store;
  });
}

/** True when this Playwright invocation is subscription-only (no invoice storageState). */
function isSubscriptionOnlyRun(): boolean {
  const args = process.argv.join(' ');
  return (
    /--project(?:=|\s+)chromium-subscription\b/.test(args) ||
    /[\\/]tests[\\/]subscription\b/.test(args)
  );
}

async function globalSetup(config: FullConfig) {
  const configuredBaseUrl = config.projects[0]?.use?.baseURL;
  const baseUrl = resolveBaseUrl(
    process.env.BASE_URL?.trim() ||
      (typeof configuredBaseUrl === 'string' ? configuredBaseUrl : undefined)
  );
  const email = process.env.TEST_USER_EMAIL;
  const password = process.env.TEST_USER_PASSWORD;
  clearSiteUnavailableMarker();
  clearConsecutiveFailSkipMarker();

  // Subscription project uses empty storageState and its own auth; skip invoice login.
  if (isSubscriptionOnlyRun()) {
    deleteAuthSnapshots();
    writeFileSync(STORAGE_STATE_FILE, JSON.stringify({ cookies: [], origins: [] }, null, 2));
    console.log('[global-setup] subscription-only run — skipped invoice login');
    return;
  }

  if (!email || !password) {
    throw new Error(
      'Missing TEST_USER_EMAIL or TEST_USER_PASSWORD. Add them to `.env`.'
    );
  }

  // Bundled Playwright Chromium often never reaches DOMContentLoaded on
  // https://devom.covoro.ai. Installed Chrome matches manual login.
  // Local runs use headed Chrome (headless goto times out at 30s and rewrites
  // site-unavailable.json). CI stays headless unless PW_HEADED=1.
  const headless = resolveGlobalSetupHeadless();
  console.log(`[global-setup] launching Chrome headless=${headless}`);
  let browser;
  try {
    browser = await chromium.launch({
      channel: "chrome",
      headless,
    });
  } catch {
    browser = await chromium.launch({ headless });
  }
  try {
    const page = await browser.newPage({ ignoreHTTPSErrors: true });
    const loginPage = new LoginPage(page);
    try {
      await loginPage.loginAtBaseUrl(baseUrl, email, password);
    } catch (error) {
      deleteAuthSnapshots();
      const message = error instanceof Error ? error.message : String(error);
      writeSiteUnavailableMarker(baseUrl, message);
      return;
    }

    const sessionData = await captureSessionStorage(page);
    if (!sessionData['persist:root']) {
      deleteAuthSnapshots();
      throw new Error(
        'Login reached dashboard but sessionStorage persist:root was empty. Tests cannot reuse the SPA session (CI field validation would run logged out).'
      );
    }

    const storageState = await page.context().storageState();
    // Playwright storageState is cookies + origins only. Extra keys are ignored
    // (or rejected) when creating contexts — persist sessionStorage separately.
    writeFileSync(STORAGE_STATE_FILE, JSON.stringify(storageState, null, 2));
    writeFileSync(SESSION_STORAGE_FILE, JSON.stringify(sessionData, null, 2));
    console.log(
      `[global-setup] saved sessionStorage (${Object.keys(sessionData).join(', ')}) for origin ${baseUrl}`
    );
  } finally {
    await browser.close();
  }
}
export default globalSetup;
