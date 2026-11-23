/**
 * Sign In test data helpers — credentials from env, dynamic emails via mayur.telke+XXXX.
 */

import { envConfig } from '../../../utils/subscription/env';
import { generateMayurPlusEmail } from '../../../utils/subscription/randomData';
import type { SignInCredentials } from '../types/user/signin.types';

export function validSignInCredentials(): SignInCredentials {
  return {
    email: envConfig.signInEmail,
    password: envConfig.signInPassword,
  };
}

export function emailWithLeadingSpaces(email = envConfig.signInEmail): string {
  return `  ${email}`;
}

export function emailWithTrailingSpaces(email = envConfig.signInEmail): string {
  return `${email}  `;
}

export function uppercaseEmail(email = envConfig.signInEmail): string {
  return email.toUpperCase();
}

export function invalidPasswordVariant(password = envConfig.signInPassword): string {
  // Flip casing of last letter to prove case-sensitivity while keeping length/shape similar.
  const last = password.slice(-1);
  const flipped = last === last.toUpperCase() ? last.toLowerCase() : last.toUpperCase();
  return `${password.slice(0, -1)}${flipped === last ? 'X' : flipped}`;
}

export function unregisteredEmail(): string {
  return generateMayurPlusEmail();
}

/** Clearly invalid / non-existing email for negative login (valid format). */
export function malformedLoginEmail(): string {
  return `noreply.invalid+${Date.now().toString().slice(-6)}@example.invalid`;
}
