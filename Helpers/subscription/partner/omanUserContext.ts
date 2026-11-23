/**
 * Isolated Oman User portal context. Language init matches fixtures/test.fixture.ts
 * so the Select Language modal does not block Sign Up / Sign In.
 */

import type { Browser, BrowserContext, Page } from '@playwright/test';

export async function openOmanUserContext(
  browser: Browser
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    try {
      localStorage.setItem('i18nextLng', 'en');
      localStorage.setItem('language', 'en');
      localStorage.setItem('selectedLanguage', 'en');
      sessionStorage.setItem('languageSelected', 'true');
    } catch {
      /* ignore */
    }
  });
  const page = await context.newPage();
  return { context, page };
}

export async function withOmanUserContext<T>(
  browser: Browser,
  action: (page: Page) => Promise<T>
): Promise<T> {
  const { context, page } = await openOmanUserContext(browser);
  try {
    return await action(page);
  } finally {
    await context.close();
  }
}
