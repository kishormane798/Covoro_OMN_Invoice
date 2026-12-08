/**
 * Types for OMAN User Account Setup automation.
 */

export interface AccountSetupAddress {
  addressLine1: string;
  addressLine2: string;
  addressLine3: string;
  postalCode: string;
  city: string;
  country: string;
  state: string;
}

export interface AccountSetupBillingDetails {
  tin: string;
  organizationName: string;
  mobile: string;
}

export interface UsedTinRecord {
  tin: string;
  accountName: string;
  usedAt: string;
}
