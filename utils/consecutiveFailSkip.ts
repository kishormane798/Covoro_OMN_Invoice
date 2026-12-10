import { closeSync, existsSync, openSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";

export const CONSECUTIVE_FAIL_SKIP_FILE = "consecutive-fail-skip.json";
export const CONSECUTIVE_FAIL_SKIP_LOCK = "consecutive-fail-skip.lock";
export const CONSECUTIVE_FAIL_SKIP_THRESHOLD = 20;
export const CONSECUTIVE_FAIL_SKIP_MESSAGE =
  "Skipping because 20 tests failed in a row.";

/** After a login redirect, the next tests run one at a time. Five login-page failures skip the rest. */
export const LOGIN_REDIRECT_SKIP_THRESHOLD = 5;
export const LOGIN_REDIRECT_SKIP_MESSAGE =
  "Skipping because 5 tests in a row were redirected to the login page.";
const LOGIN_REDIRECT_TURN_LOCK = "login-redirect-turn.lock";

type SkipReason = "consecutive" | "login" | null;

type ConsecutiveFailSkipState = {
  streak: number;
  tripped: boolean;
  skipReason: SkipReason;
  loginStreak: number;
  loginCheckActive: boolean;
};

const EMPTY_STATE: ConsecutiveFailSkipState = {
  streak: 0,
  tripped: false,
  skipReason: null,
  loginStreak: 0,
  loginCheckActive: false,
};
const LOCK_WAIT_MS = 5000;
const LOGIN_TURN_WAIT_MS = 12 * 60 * 1000;

let loginTurnFd: number | null = null;

function sleepMs(ms: number): void {
  const buf = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(buf, 0, 0, ms);
}

function readStateUnlocked(): ConsecutiveFailSkipState {
  if (!existsSync(CONSECUTIVE_FAIL_SKIP_FILE)) {
    return { ...EMPTY_STATE };
  }
  try {
    const parsed = JSON.parse(readFileSync(CONSECUTIVE_FAIL_SKIP_FILE, "utf-8")) as {
      streak?: unknown;
      tripped?: unknown;
      skipReason?: unknown;
      loginStreak?: unknown;
      loginCheckActive?: unknown;
    };
    const streak =
      typeof parsed.streak === "number" && Number.isFinite(parsed.streak)
        ? Math.max(0, Math.floor(parsed.streak))
        : 0;
    const tripped = parsed.tripped === true;
    const loginStreak =
      typeof parsed.loginStreak === "number" && Number.isFinite(parsed.loginStreak)
        ? Math.max(0, Math.floor(parsed.loginStreak))
        : 0;
    const skipReason: SkipReason =
      parsed.skipReason === "login" || parsed.skipReason === "consecutive"
        ? parsed.skipReason
        : tripped
          ? "consecutive"
          : null;
    return {
      streak,
      tripped,
      skipReason,
      loginStreak,
      loginCheckActive: parsed.loginCheckActive === true,
    };
  } catch {
    return { ...EMPTY_STATE };
  }
}

function writeStateUnlocked(state: ConsecutiveFailSkipState): void {
  writeFileSync(
    CONSECUTIVE_FAIL_SKIP_FILE,
    JSON.stringify(state, null, 2),
    "utf-8"
  );
}

function withLock<T>(fn: () => T): T {
  const deadline = Date.now() + LOCK_WAIT_MS;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      const fd = openSync(CONSECUTIVE_FAIL_SKIP_LOCK, "wx");
      try {
        return fn();
      } finally {
        closeSync(fd);
        try {
          unlinkSync(CONSECUTIVE_FAIL_SKIP_LOCK);
        } catch {}
      }
    } catch (error) {
      lastError = error;
      sleepMs(20);
    }
  }
  try {
    unlinkSync(CONSECUTIVE_FAIL_SKIP_LOCK);
  } catch {}
  try {
    const fd = openSync(CONSECUTIVE_FAIL_SKIP_LOCK, "wx");
    try {
      return fn();
    } finally {
      closeSync(fd);
      try {
        unlinkSync(CONSECUTIVE_FAIL_SKIP_LOCK);
      } catch {}
    }
  } catch (error) {
    throw lastError ?? error;
  }
}

export function clearConsecutiveFailSkipMarker(): void {
  releaseLoginRedirectTurn();
  for (const filePath of [
    CONSECUTIVE_FAIL_SKIP_FILE,
    CONSECUTIVE_FAIL_SKIP_LOCK,
    LOGIN_REDIRECT_TURN_LOCK,
  ]) {
    if (!existsSync(filePath)) continue;
    try {
      unlinkSync(filePath);
    } catch {}
  }
}

export function isConsecutiveFailSkipTripped(): boolean {
  return readStateUnlocked().tripped;
}

export function consecutiveFailSkipMessage(): string | null {
  const state = readStateUnlocked();
  if (!state.tripped) return null;
  if (state.skipReason === "login") return LOGIN_REDIRECT_SKIP_MESSAGE;
  return CONSECUTIVE_FAIL_SKIP_MESSAGE;
}

export function shouldRunLoginRedirectChecksOneByOne(): boolean {
  const state = readStateUnlocked();
  return state.loginCheckActive && !state.tripped;
}

/** Hold the turn so the next login-page checks run one test at a time across workers. */
export function acquireLoginRedirectTurn(): void {
  if (loginTurnFd !== null) return;
  const deadline = Date.now() + LOGIN_TURN_WAIT_MS;
  while (Date.now() < deadline) {
    try {
      loginTurnFd = openSync(LOGIN_REDIRECT_TURN_LOCK, "wx");
      return;
    } catch {
      sleepMs(200);
    }
  }
  throw new Error("Timed out waiting to run the next login-page check.");
}

export function releaseLoginRedirectTurn(): void {
  if (loginTurnFd === null) {
    return;
  }
  try {
    closeSync(loginTurnFd);
  } catch {}
  loginTurnFd = null;
  try {
    unlinkSync(LOGIN_REDIRECT_TURN_LOCK);
  } catch {}
}

export function recordConsecutiveFailSkipPass(): void {
  withLock(() => {
    const state = readStateUnlocked();
    if (state.tripped) {
      return;
    }
    writeStateUnlocked({ ...EMPTY_STATE });
  });
}

export function recordConsecutiveFailSkipFinalFailure(): boolean {
  return withLock(() => {
    const state = readStateUnlocked();
    if (state.tripped) {
      return true;
    }
    const streak = state.streak + 1;
    const tripped = streak >= CONSECUTIVE_FAIL_SKIP_THRESHOLD;
    writeStateUnlocked({
      ...state,
      streak,
      tripped,
      skipReason: tripped ? "consecutive" : state.skipReason,
    });
    return tripped;
  });
}

/** A finished test whose page was the login page. Five in a row skip the rest. */
export function recordLoginRedirectFinalFailure(): { streak: number; tripped: boolean } {
  return withLock(() => {
    const state = readStateUnlocked();
    if (state.tripped) {
      return { streak: state.loginStreak, tripped: true };
    }
    const loginStreak = state.loginStreak + 1;
    const tripped = loginStreak >= LOGIN_REDIRECT_SKIP_THRESHOLD;
    writeStateUnlocked({
      ...state,
      loginStreak,
      loginCheckActive: true,
      tripped,
      skipReason: tripped ? "login" : state.skipReason,
    });
    return { streak: loginStreak, tripped };
  });
}

/** A finished test that was not left on the login page breaks the login-page streak. */
export function clearLoginRedirectCheck(): void {
  withLock(() => {
    const state = readStateUnlocked();
    if (state.tripped) return;
    if (!state.loginCheckActive && state.loginStreak === 0) return;
    writeStateUnlocked({
      ...state,
      loginStreak: 0,
      loginCheckActive: false,
    });
  });
}
