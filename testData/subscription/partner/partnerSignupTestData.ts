/**
 * Partner UAE Sign Up — URLs, messages, and test data builders.
 * Live app: https://dev.covoro.ai/partner/uae/login → /partner/uae/signup
 *
 * Note: Live Partner Sign Up has no Company Name field and no Terms checkbox
 * (only Terms of Use / Privacy / Disclaimer acknowledgment links).
 */

import { faker } from '@faker-js/faker';
import type { PartnerSignupUserData, PartialPartnerSignupData } from '../types/partner/partnerSignup.types';
import { generateMayurPlusEmail } from '../../../utils/subscription/randomData';
import { partnerEnv } from '../../../utils/subscription/env';

export const PARTNER_ROUTES = {
  login: partnerEnv.loginPath,
  signup: partnerEnv.signupPath,
  emailConfirmation: '/partner/uae/email-confirmation',
  dashboard: partnerEnv.dashboardPath,
} as const;

export const PARTNER_URLS = {
  login: `${partnerEnv.baseURL}${partnerEnv.loginPath}`,
  signup: `${partnerEnv.baseURL}${partnerEnv.signupPath}`,
  dashboard: `${partnerEnv.baseURL}${partnerEnv.dashboardPath}`,
} as const;

export const PARTNER_UI = {
  loginHeading: 'Sign In',
  signupHeading: 'Partner Sign Up',
  signUpNavLabel: /Sign up/i,
  signInNavLabel: 'Sign In',
  signUpButtonLabel: 'Sign up',
  emailConfirmationHeading: 'Email Confirmation Required',
  defaultCountryCode: partnerEnv.countryCode,
} as const;

/** Exact helper / toast texts observed on live Partner Sign Up. */
export const PARTNER_MESSAGES = {
  firstNameRequired: 'Please enter first name.',
  lastNameRequired: 'Please enter last name.',
  mobileRequired: 'Please enter mobile number.',
  emailRequired: 'Please enter email address.',
  passwordRequired: 'Please enter password.',
  confirmPasswordRequired: 'Please enter confirm password.',
  invalidEmail: 'Please enter valid email.',
  passwordMismatch: 'Password & confirm password do not match.',
  passwordPolicy:
    'Password must be contains at least 1 uppercase, 1 lowercase, 1 numeric and 1 special characters.',
  passwordMinLength: 'Password can not be less than 8 characters.',
  /** Live UI uses two spaces between "between" and "9". */
  mobileDigits: /Mobile number should be between\s+9 to 12 digits\./i,
  userAlreadyExists: 'User Already Exists.',
  userAlreadyExistsToast: 'Error : User Already Exists.',
  registrationSuccessToast:
    'Success : Thank you for registration. Email verification link has been sent on your mail id.',
  checkInbox: 'Please check inbox to complete registration.',
} as const;

export const PARTNER_FIELD_LIMITS = {
  firstName: { max: 64 },
  lastName: { max: 64 },
  mobile: { min: 9, max: 12 },
  password: { min: 8, max: 64 },
} as const;

/** Known registered partner email for duplicate scenarios. */
export const PARTNER_EXISTING_EMAIL = partnerEnv.existingEmail;

export const VALID_PARTNER_PASSWORD = 'Pass1234@';

export function uniquePartnerEmail(): string {
  return generateMayurPlusEmail();
}

export function buildPartnerSignupData(
  overrides: PartialPartnerSignupData = {}
): PartnerSignupUserData {
  const has = (key: keyof PartialPartnerSignupData) =>
    Object.prototype.hasOwnProperty.call(overrides, key);

  const defaultFirst =
    faker.person.firstName().replace(/[^a-zA-Z]/g, '').slice(0, 12) || 'Mayur';
  const defaultLast =
    faker.person.lastName().replace(/[^a-zA-Z]/g, '').slice(0, 12) || 'Telke';
  const password = has('password') ? (overrides.password as string) : VALID_PARTNER_PASSWORD;

  return {
    // Preserve explicit empty strings for negative cases.
    firstName: has('firstName') ? (overrides.firstName as string) : defaultFirst,
    lastName: has('lastName') ? (overrides.lastName as string) : defaultLast,
    mobile: has('mobile') ? (overrides.mobile as string) : '501234567',
    email: has('email') ? (overrides.email as string) : uniquePartnerEmail(),
    password,
    confirmPassword: has('confirmPassword') ? (overrides.confirmPassword as string) : password,
    countryCode: overrides.countryCode ?? PARTNER_UI.defaultCountryCode,
  };
}

export const INVALID_EMAIL_SAMPLES = [
  'mayur.telke',
  'mayur@',
  '@test.com',
  'mayur.telke@perennialsys',
] as const;
