/**
 * Partner UAE Sign In — credentials, messages, and helpers.
 * Live: https://dev.covoro.ai/partner/uae/login (single-step email + password).
 */

import { PARTNER_ROUTES, PARTNER_URLS, PARTNER_UI } from './partnerSignupTestData';
import { partnerEnv } from '../../../utils/subscription/env';

export { PARTNER_ROUTES, PARTNER_URLS, PARTNER_UI };

export type PartnerSignInCredentials = {
  email: string;
  password: string;
};

/** Registered Partner UAE credentials (override via env when needed). */
export const PARTNER_SIGNIN_USER: PartnerSignInCredentials = {
  email: partnerEnv.signInEmail,
  password: partnerEnv.signInPassword,
};

export const PARTNER_SIGNIN_MESSAGES = {
  emailRequired: 'Please enter email address.',
  passwordRequired: 'Please enter password.',
  invalidEmail: 'Please enter valid email.',
  invalidCredentials: 'Invalid email address or password',
  invalidCredentialsToast: 'Error : Invalid email address or password',
} as const;

export const PARTNER_DASHBOARD = {
  heading: 'Partner Dashboard',
  signOut: 'Sign Out',
  path: PARTNER_ROUTES.dashboard,
  url: PARTNER_URLS.dashboard,
} as const;

export const PARTNER_LOGIN_API = {
  pattern: /einvoice-partner-service\/v1\/users\/login/i,
} as const;

export function validPartnerCredentials(): PartnerSignInCredentials {
  return { ...PARTNER_SIGNIN_USER };
}

export function incorrectEmail(): string {
  return 'noreply.invalid+partner@example.invalid';
}

export function incorrectPassword(): string {
  return 'WrongPass1@';
}

export function invalidEmailFormat(): string {
  return 'mayur.telke';
}

export function emailWithSpaces(email = PARTNER_SIGNIN_USER.email): string {
  return `  ${email}  `;
}

export function passwordWithSpaces(password = PARTNER_SIGNIN_USER.password): string {
  return `  ${password}  `;
}
