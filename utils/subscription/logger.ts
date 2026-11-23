/**
 * Easy-to-read console + Playwright report logs for signup tests.
 * Use these helpers so anyone reading the terminal/report can follow the flow.
 */

import { test } from '@playwright/test';

function stamp(): string {
  return new Date().toISOString().slice(11, 23); // HH:mm:ss.SSS
}

function line(prefix: string, message: string): string {
  return `[${stamp()}] ${prefix} ${message}`;
}

/** Write a readable log to console and attach it to the HTML report. */
function write(prefix: string, message: string): void {
  const text = line(prefix, message);
  // eslint-disable-next-line no-console
  console.log(text);
  try {
    test.info().annotations.push({ type: prefix.trim(), description: message });
  } catch {
    // Outside a test context (safe no-op)
  }
}

export const log = {
  /** Start of a numbered test case */
  start(tcId: string, title: string): void {
    write('▶ START', `${tcId} — ${title}`);
  },

  /** Logical step inside a case */
  step(message: string): void {
    write('→ STEP ', message);
  },

  /** Extra detail (data, status, message text, etc.) */
  info(message: string): void {
    write('  INFO ', message);
  },

  /** Key/value style detail */
  data(label: string, value: unknown): void {
    const printed = typeof value === 'string' ? value : JSON.stringify(value);
    write('  DATA ', `${label}: ${printed}`);
  },

  /** Successful checkpoint */
  pass(message: string): void {
    write('✓ PASS ', message);
  },

  /** Soft warning (non-fatal) */
  warn(message: string): void {
    write('! WARN ', message);
  },

  /** End of a numbered test case */
  end(tcId: string): void {
    write('■ END  ', `${tcId} completed`);
  },
};

/**
 * Run a named Playwright step and also print a readable log line.
 */
export async function loggedStep(title: string, action: () => Promise<void>): Promise<void> {
  log.step(title);
  await test.step(title, action);
}
