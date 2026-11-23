/**
 * UI demo helpers — highlight before interaction + step screenshots for reports.
 */

import fs from 'fs';
import path from 'path';
import { test, type Locator, type Page } from '@playwright/test';

const DEMO_SCREENSHOT_DIR = path.join(process.cwd(), 'test-results', 'ui-demo-screenshots');

export function isDemoMode(): boolean {
  return process.env.DEMO_UI === '1' || process.env.DEMO_UI === 'true';
}

/** Outline an element briefly so the action is visible in headed/slowMo runs. */
export async function highlightElement(locator: Locator, holdMs = 350): Promise<void> {
  const handle = await locator.elementHandle();
  if (!handle) return;

  await handle.evaluate((el) => {
    const htmlEl = el as HTMLElement;
    htmlEl.setAttribute('data-pw-prev-outline', htmlEl.style.outline);
    htmlEl.setAttribute('data-pw-prev-shadow', htmlEl.style.boxShadow);
    htmlEl.style.outline = '3px solid #E3D50C';
    htmlEl.style.boxShadow = '0 0 0 4px rgba(28, 129, 251, 0.45)';
    htmlEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });

  await locator.page().waitForTimeout(holdMs);

  await handle.evaluate((el) => {
    const htmlEl = el as HTMLElement;
    htmlEl.style.outline = htmlEl.getAttribute('data-pw-prev-outline') ?? '';
    htmlEl.style.boxShadow = htmlEl.getAttribute('data-pw-prev-shadow') ?? '';
    htmlEl.removeAttribute('data-pw-prev-outline');
    htmlEl.removeAttribute('data-pw-prev-shadow');
  });
}

/** Highlight, then click (demo-friendly). */
export async function clickWithHighlight(
  locator: Locator,
  options?: { timeout?: number }
): Promise<void> {
  await locator.waitFor({ state: 'visible', timeout: options?.timeout ?? 15_000 });
  await highlightElement(locator);
  await locator.click({ timeout: options?.timeout ?? 15_000 });
}

/** Capture a screenshot and attach it to the Playwright HTML report. */
export async function screenshotStep(page: Page, name: string): Promise<void> {
  fs.mkdirSync(DEMO_SCREENSHOT_DIR, { recursive: true });
  const safe = name.replace(/[^\w.-]+/g, '_').slice(0, 80);
  const filePath = path.join(DEMO_SCREENSHOT_DIR, `${Date.now()}_${safe}.png`);
  await page.screenshot({ path: filePath, fullPage: true });
  await test.info().attach(name, { path: filePath, contentType: 'image/png' });
}

/** Run a named step, optionally screenshotting after it. */
export async function demoStep(
  title: string,
  action: () => Promise<void>,
  page?: Page,
  screenshot = true
): Promise<void> {
  await test.step(title, async () => {
    await action();
    if (screenshot && page) {
      await screenshotStep(page, title);
    }
  });
}
