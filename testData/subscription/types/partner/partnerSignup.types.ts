/**
 * Partner Sign Up — types and payloads.
 */

export type PartnerSignupUserData = {
  firstName: string;
  lastName: string;
  mobile: string;
  email: string;
  password: string;
  confirmPassword: string;
  countryCode?: string;
};

export type PartialPartnerSignupData = Partial<PartnerSignupUserData>;
