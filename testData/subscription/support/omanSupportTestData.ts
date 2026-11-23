import { SUPPORT_URLS, SUPPORT_ROUTES as UAE_SUPPORT_ROUTES } from './supportTestData';

export const OMAN_SUPPORT_UI = {
  countryOman: 'Oman',
  manageSubscriptions: 'Manage Subscriptions',
  pendingSubscriptions: 'Pending Subscriptions',
  createSubscription: 'Create Subscription',
  activateSubscription: 'Activate Subscription',
  markPayment: 'Mark Payment',
  businessDetails: 'BUSINESS DETAILS',
  partnerResellerDetails: 'PARTNER/RESELLER DETAILS',
  productSummary: 'PRODUCT SUMMARY',
  addOnPricing: 'ADD-ON PRICING',
  calculationDetails: 'Calculation Details',
  billToPartner: 'Partner',
  billToCustomer: 'Customer',
  currencyOmr: 'OMR',
  currencyAed: 'AED',
} as const;

/**
 * Prefer text/role locators in the POM.
 * IDs below are best-effort mirrors of UAE patterns; update after first headed probe if Oman DOM differs.
 */
export const OMAN_SUPPORT_SELECTORS = {
  countryDropdown: '#countryDropdown',
  pendingSubscriptionsTab: 'text=Pending Subscriptions',
  searchInput: 'input[type="search"], input[placeholder*="Search" i], #search',
  createSubscriptionBtn:
    'a.createSubBtn.activateSubscriptions, a:has-text("Create Subscription"), button:has-text("Create Subscription")',
  activateSubscriptionBtn: '#createSubscriptionBtn, button:has-text("Activate Subscription")',
  planSelect: 'select, [role="combobox"]',
  businessUnitInput: 'input', // refine in POM via label proximity
  markPaymentButton: 'button.markPayment',
  markPaymentModal: '#markPaymentModel',
  markPaymentConfirmBtn: '#yesBtnForMarkPayment',
} as const;

export const OMAN_SUPPORT_ROUTES = {
  manageSubscription: UAE_SUPPORT_ROUTES.manageSubscription,
  // Oman create page may differ from uaePartnerPlanSubscriptionSummary — assert Activate button visibility instead of a brittle URL if needed.
} as const;

/** Oman Mark Payment form defaults — payment terms/duration = None (not 30 Days). */
export const OMAN_MARK_PAYMENT_VALUES: {
  invoiceNumber: string;
  remark: string;
  setReminderLabel: string;
  perApiPrice: string;
  perBusinessPrice: string;
  perUserPrice: string;
} = {
  invoiceNumber: 'INV-AUTO-001',
  remark: 'Automation mark payment',
  setReminderLabel: 'None',
  perApiPrice: '1',
  perBusinessPrice: '1',
  perUserPrice: '1',
};

export { SUPPORT_URLS };
