/**
 * Shared TypeScript contracts for Oman Sign Up automation.
 */

export interface SignupUserData {
  firstName: string;
  lastName: string;
  mobile: string;
  email: string;
  password: string;
  confirmPassword: string;
  countryCode?: string;
}

export interface PartialSignupData {
  firstName?: string;
  lastName?: string;
  mobile?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  countryCode?: string;
}

export type PasswordRuleKey =
  | 'lowercaseUppercase'
  | 'number'
  | 'specialCharacter'
  | 'minLength';

export type PasswordRuleState = 'default' | 'yellow' | 'green';

export interface PasswordRuleExpectation {
  key: PasswordRuleKey;
  label: string;
  state: PasswordRuleState;
}

export interface SignupApiExpectation {
  method: 'POST';
  statusCode: number;
  bodyContains?: string | RegExp;
}

export interface ViewportPreset {
  name: string;
  width: number;
  height: number;
}
