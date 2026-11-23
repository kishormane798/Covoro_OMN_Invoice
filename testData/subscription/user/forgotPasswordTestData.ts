/**
 * Forgot Password popup — test data and exact live messages.
 */

import { generateMayurPlusEmail } from '../../../utils/subscription/randomData';

/** Registered email for positive Forgot Password flows. */
export const FORGOT_PASSWORD_REGISTERED_EMAIL = 'mayur.telke+Pricp1@perennialsys.com';

export const FORGOT_PASSWORD_MESSAGES = {
  /** Live toast after successful reset-link request */
  success: 'Success : Password Reset Link Successfully Sent',
  /** Story wording (fallback / soft match) */
  successAlt: 'Password reset link sent successfully',
  blankEmail: 'Please enter email address.',
  invalidEmail: 'Please enter valid email.',
  unregistered: 'Error : Email address is not registered with Covoro E-Invoice UAE.',
} as const;

export const FORGOT_PASSWORD_UI = {
  buttonLabel: 'Forgot Password?',
  popupTitle: 'Forgot Password?',
  emailLabel: 'Email',
  submitLabel: 'Submit',
  cancelLabel: 'Cancel',
  signInHeading: 'Sign In',
} as const;

/** Invalid email format samples for TC_010. */
export const INVALID_EMAIL_SAMPLES = [
  'mayur.telke',
  'mayur@',
  '@test.com',
  'mayur.telke@perennialsys',
  'mayur telke@perennialsys.com',
] as const;

export function registeredEmail(): string {
  return FORGOT_PASSWORD_REGISTERED_EMAIL;
}

export function unregisteredEmail(): string {
  return generateMayurPlusEmail();
}

export function emailWithLeadingSpaces(email = FORGOT_PASSWORD_REGISTERED_EMAIL): string {
  return `   ${email}`;
}

export function emailWithTrailingSpaces(email = FORGOT_PASSWORD_REGISTERED_EMAIL): string {
  return `${email}   `;
}

export function uppercaseRegisteredEmail(): string {
  return FORGOT_PASSWORD_REGISTERED_EMAIL.toUpperCase();
}
