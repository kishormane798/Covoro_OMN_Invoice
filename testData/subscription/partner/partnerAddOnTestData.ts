/**
 * Partner Dashboard — Buy More / Buy Now (Add-On) test data.
 * Messages and field names verified against https://dev.covoro.ai/partner/dashboard.
 */

import { PARTNER_DASHBOARD, PARTNER_ROUTES, PARTNER_URLS } from './partnerSigninTestData';

export { PARTNER_DASHBOARD, PARTNER_ROUTES, PARTNER_URLS };

/** Dashboard section headings / card labels. */
export const ADDON_SECTIONS = {
  subscriptionPlans: 'Subscription Plans',
  totalApiCount: 'Total API Count',
  totalUserCount: 'Total User Count',
} as const;

export const ADDON_BUTTONS = {
  buyNow: 'Buy Now',
  buyMore: 'Buy More',
  submit: 'Submit',
  cancel: 'Cancel',
} as const;

/** Popup titles (h4 inside .modal-body). */
export const ADDON_TITLES = {
  subscription: 'Request Subscription',
  apiCount: 'API Count',
  userCount: 'User Counts',
} as const;

/**
 * Live helper / banner / toast copy (exact).
 * Do not invent messages — only values observed on Dev.
 */
export const ADDON_MESSAGES = {
  /** Shown when verify-purchase-request returns data:true for the addon. */
  pendingRequest: 'Your Last Subscription Request is Not Yet Processed.',
  /** Toast after successful partner/purchase POST. */
  successToast: 'Success : Your Subscription Request is Added Please Complete the Payment Process',
  successBody: 'Your Subscription Request is Added Please Complete the Payment Process',

  // Subscription (Request Subscription) — empty submit
  essentialPlanRequired: 'Please Enter Essential Plan Count',
  onlyApiPlanRequired: 'Please Enter Only API Plan Count',
  enterprisePlanRequired: 'Please Enter Enterprise Plan Count',

  // API Count
  apiCountRequired: 'Please enter API counts',
  apiCountBelowMinimum: 'You cannot take less than 8000 Units',
  apiCountMultipleOf1000: 'Please Enter Multiple of 1000 value',

  // User Count
  userCountRequired: 'Please enter Users Counts.',
  userCountBelowMinimum: 'You cannot take less than 1 Units',

  /**
   * TODO: Exact maximum-value validation messages for API Count / User Count
   * were not observed on Dev during UI probe. Add here when product confirms copy.
   */
  // apiCountAboveMaximum: '...',
  // userCountAboveMaximum: '...',
} as const;

/** Observed input name/id attributes on live modals. */
export const ADDON_FIELDS = {
  essentialPlan: 'essentialPlan',
  apiPlan: 'apiPlan',
  /** Live DOM uses this spelling (typo in product). */
  enterprisePlan: 'enterpricePlan',
  /** API Count and User Count modals both use name/id apiCount. */
  countInput: 'apiCount',
} as const;

/** Safe numeric samples for negative cases (from live validation behaviour). */
export const ADDON_TEST_VALUES = {
  api: {
    /** Minimum allowed API units observed on Dev. */
    validMinimum: '8000',
    belowMinimum: '100',
    zero: '0',
    negative: '-1',
    decimal: '1.5',
    alphabetic: 'abc',
    special: '@#$',
    /** Not a multiple of 1000 (and triggers multiple-of rule when >= min path). */
    notMultipleOf1000: '999999',
    /**
     * TODO: Confirm product maximum API count and expected validation message.
     * Placeholder only — not used for assertions until confirmed.
     */
    aboveMaximumCandidate: '100000000',
  },
  user: {
    validMinimum: '1',
    zero: '0',
    negative: '-5',
    decimal: '3.14',
    alphabetic: 'user',
    special: '!!',
    /**
     * TODO: Confirm product maximum User count and expected validation message.
     */
    aboveMaximumCandidate: '999999',
  },
  subscription: {
    /** When form is editable, at least one non-empty plan count is required per field. */
    validEssential: '1',
    validApiPlan: '0',
    validEnterprise: '0',
  },
} as const;
