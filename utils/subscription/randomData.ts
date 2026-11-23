/**
 * Faker-backed random data generators for unique signup payloads.
 */

import { faker } from '@faker-js/faker';
import type { SignupUserData } from '../../testData/subscription/types/user/signup.types';
import { FIELD_LIMITS } from './constants';
import { envConfig } from './env';

/** Strong password satisfying all product rules (e.g. Pass123@). */
export function generateValidPassword(length = 10): string {
  const specials = '!@#$%^&*';
  const upper = faker.string.alpha({ length: 1, casing: 'upper' });
  const lower = faker.string.alpha({ length: 1, casing: 'lower' });
  const digit = faker.string.numeric(1);
  const special = specials[faker.number.int({ min: 0, max: specials.length - 1 })];
  const remainingLength = Math.max(length - 4, 0);
  const rest = faker.string.alphanumeric(remainingLength);
  return `${upper}${lower}${digit}${special}${rest}`.slice(0, Math.min(length, FIELD_LIMITS.password.max));
}

export function generateAlphabeticName(length: number): string {
  const safe = Math.max(1, length);
  return faker.string.alpha({ length: safe, casing: 'mixed' });
}

/** Numeric-only mobile without country prefix. */
export function generateMobile(digitCount = 10): string {
  const count = Math.min(Math.max(digitCount, 1), 12);
  // Avoid leading zero for cleaner payloads
  return faker.string.numeric({ length: count, allowLeadingZeros: false });
}

export function generateUniqueEmail(options?: { uppercase?: boolean; domain?: string }): string {
  const stamp = Date.now();
  const local = `oman.signup.${faker.string.alphanumeric(8)}.${stamp}`;
  const domain = options?.domain ?? 'covoro-test.ai';
  const email = `${local}@${domain}`;
  return options?.uppercase ? email.toUpperCase() : email.toLowerCase();
}

/**
 * Positive signup email for TC_46–TC_52.
 * Base: mayur.telke+xxxx@perennialsys.com
 * Only the 4 digits after "+" are randomized per call (1000–9999).
 */
export function generateMayurPlusEmail(options?: { uppercase?: boolean }): string {
  const code = faker.number.int({ min: 1000, max: 9999 }).toString();
  const email = `mayur.telke+${code}@perennialsys.com`;
  return options?.uppercase ? email.toUpperCase() : email;
}

export function generateValidSignupUser(overrides: Partial<SignupUserData> = {}): SignupUserData {
  const password = overrides.password ?? generateValidPassword(10);
  return {
    firstName: overrides.firstName ?? generateAlphabeticName(8),
    lastName: overrides.lastName ?? generateAlphabeticName(8),
    mobile: overrides.mobile ?? generateMobile(10),
    email: overrides.email ?? generateUniqueEmail(),
    password,
    confirmPassword: overrides.confirmPassword ?? password,
    countryCode: overrides.countryCode ?? envConfig.countryCode,
  };
}

export function repeatChar(char: string, count: number): string {
  return char.repeat(count);
}
