/**
 * Environment loader — Dev / UAT / Prod with separate User and Partner portal settings.
 */

import path from 'path';
import dotenv from 'dotenv';
import { ROUTES } from './constants';

const root = path.resolve(__dirname, '../..');

/** Load root .env then optional env/.env.{ENV} overrides. */
export function loadEnvironment(): void {
  dotenv.config({ path: path.join(root, '.env') });

  const envName = (process.env.ENV ?? 'dev').toLowerCase();
  dotenv.config({
    path: path.join(root, 'env', `.env.${envName}`),
    override: true,
  });
}

loadEnvironment();

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function resolveBaseUrl(): string {
  const env = (process.env.ENV ?? 'dev').toLowerCase();
  const keyed =
    env === 'uat'
      ? process.env.BASE_URL_UAT
      : env === 'prod'
        ? process.env.BASE_URL_PROD
        : process.env.BASE_URL_DEV;

  return stripTrailingSlash(process.env.BASE_URL || keyed || 'https://dev.covoro.ai');
}

const baseURL = resolveBaseUrl();

/** User Portal (business / subscription e-invoicing). */
export const userEnv = {
  baseURL: stripTrailingSlash(process.env.USER_BASE_URL || baseURL),
  signupPath: process.env.USER_SIGNUP_PATH?.trim() || process.env.SIGNUP_PATH?.trim() || ROUTES.signup,
  loginPath: process.env.USER_LOGIN_PATH?.trim() || process.env.LOGIN_PATH?.trim() || ROUTES.login,
  countryCode: process.env.USER_COUNTRY_CODE?.trim() || process.env.DEFAULT_COUNTRY_CODE?.trim() || '+968',
  existingUserEmail:
    process.env.USER_EXISTING_EMAIL?.trim() ||
    process.env.EXISTING_USER_EMAIL?.trim() ||
    'existing.user@covoro.ai',
  signupApiPattern: process.env.USER_SIGNUP_API_PATTERN?.trim() || process.env.SIGNUP_API_PATTERN?.trim() || '**/signup**',
  signInEmail:
    process.env.USER_SIGNIN_EMAIL?.trim() ||
    process.env.SIGNIN_USER_EMAIL?.trim() ||
    process.env.TEST_USER_EMAIL?.trim() ||
    'mayur.telke+oml4@perennialsys.com',
  signInPassword:
    process.env.USER_SIGNIN_PASSWORD?.trim() ||
    process.env.SIGNIN_USER_PASSWORD?.trim() ||
    process.env.TEST_USER_PASSWORD?.trim() ||
    '12345678@aA',
} as const;

/** Partner Portal (UAE partner). */
export const partnerEnv = {
  baseURL: stripTrailingSlash(process.env.PARTNER_BASE_URL || baseURL),
  loginPath: process.env.PARTNER_LOGIN_PATH?.trim() || '/partner/uae/login',
  signupPath: process.env.PARTNER_SIGNUP_PATH?.trim() || '/partner/uae/signup',
  dashboardPath: process.env.PARTNER_DASHBOARD_PATH?.trim() || '/partner/dashboard',
  signInEmail:
    //process.env.PARTNER_SIGNIN_EMAIL?.trim() || 'mayur.telke+Pricep@perennialsys.com',

    process.env.PARTNER_SIGNIN_EMAIL?.trim() || 'mayur.telke+om@perennialsys.com',

  signInPassword: process.env.PARTNER_SIGNIN_PASSWORD?.trim() || '12345678@aA',
  existingEmail:
    process.env.PARTNER_EXISTING_EMAIL?.trim() || 'mayur.telke+1525@perennialsys.com',
  countryCode: process.env.PARTNER_COUNTRY_CODE?.trim() || '+971',
} as const;

/** Support Portal (GSTHero) — Activate Subscription / Mark Payment. */
export const supportEnv = {
  baseURL: stripTrailingSlash(
    process.env.SUPPORT_BASE_URL || 'https://dev.gsthero.com'
  ),
  loginPath: process.env.SUPPORT_LOGIN_PATH?.trim() || '/GspModel/support/login',
  dashboardPath:
    process.env.SUPPORT_DASHBOARD_PATH?.trim() || '/GspModel/support/dashboard',
  manageSubscriptionPath:
    process.env.SUPPORT_MANAGE_SUBSCRIPTION_PATH?.trim() ||
    '/GspModel/support/setup-manage-subscription-details',
  country: process.env.SUPPORT_COUNTRY?.trim() || 'UAE',
  /** Support user for Activate Subscription. */
  activateEmail:
    process.env.SUPPORT_ACTIVATE_EMAIL?.trim() || 'mayur.telke+pt2@perennialsys.com',
  activatePassword: process.env.SUPPORT_ACTIVATE_PASSWORD?.trim() || '12345678',
  /** Support user for Mark Payment. */
  /** Support user for Mark Payment. */
  markPaymentEmail:
    process.env.SUPPORT_MARK_PAYMENT_EMAIL?.trim() || 'mayur.telke+acc1@perennialsys.com',
  markPaymentPassword: process.env.SUPPORT_MARK_PAYMENT_PASSWORD?.trim() || '12345678@aA',
} as const;

export function supportLoginUrl(): string {
  return `${supportEnv.baseURL}${supportEnv.loginPath}`;
}

export function supportDashboardUrl(): string {
  return `${supportEnv.baseURL}${supportEnv.dashboardPath}`;
}

export function supportManageSubscriptionUrl(): string {
  return `${supportEnv.baseURL}${supportEnv.manageSubscriptionPath}`;
}

/**
 * Backward-compatible aggregate config used by existing User Portal pages/utils.
 * Prefer `userEnv` / `partnerEnv` in new code.
 */
export const envConfig = {
  env: (process.env.ENV ?? 'dev').toLowerCase(),
  baseURL,
  signupPath: userEnv.signupPath,
  loginPath: userEnv.loginPath,
  countryCode: userEnv.countryCode,
  existingUserEmail: userEnv.existingUserEmail,
  signupApiPattern: userEnv.signupApiPattern,
  signInEmail: userEnv.signInEmail,
  signInPassword: userEnv.signInPassword,
  defaultTimeout: Number(process.env.DEFAULT_TIMEOUT ?? 30_000),
  navigationTimeout: Number(process.env.NAVIGATION_TIMEOUT ?? 45_000),
  user: userEnv,
  partner: partnerEnv,
  support: supportEnv,
} as const;

export function signupUrl(): string {
  return `${userEnv.baseURL}${userEnv.signupPath}`;
}

export function loginUrl(): string {
  return `${userEnv.baseURL}${userEnv.loginPath}`;
}

export function partnerLoginUrl(): string {
  return `${partnerEnv.baseURL}${partnerEnv.loginPath}`;
}

export function partnerSignupUrl(): string {
  return `${partnerEnv.baseURL}${partnerEnv.signupPath}`;
}

export function partnerDashboardUrl(): string {
  return `${partnerEnv.baseURL}${partnerEnv.dashboardPath}`;
}
