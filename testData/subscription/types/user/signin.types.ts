/**
 * Sign-in / auth TypeScript contracts.
 */

export interface SignInCredentials {
  email: string;
  password: string;
}

export type SignInAuthErrorKind = 'invalidCredentials' | 'userDoesNotExist';
