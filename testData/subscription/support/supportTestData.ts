/**
 * Support Portal (GSTHero) — test data for Partner Add-On → Activate → Mark Payment.
 * Locators / copy verified against https://dev.gsthero.com/GspModel/support/
 */

import { supportEnv, supportLoginUrl, supportDashboardUrl, supportManageSubscriptionUrl } from '../../../utils/subscription/env';

export const SUPPORT_URLS = {
  login: supportLoginUrl(),
  dashboard: supportDashboardUrl(),
  manageSubscription: supportManageSubscriptionUrl(),
} as const;

export const SUPPORT_ROUTES = {
  login: /\/GspModel\/support\/login/i,
  dashboard: /\/GspModel\/support\/dashboard/i,
  manageSubscription: /setup-manage-subscription-details/i,
  partnerPlanSummary: /uaePartnerPlanSubscriptionSummary/i,
} as const;

export const SUPPORT_UI = {
  loginHeading: 'Login',
  manageSubscriptions: 'Manage Subscriptions',
  partnerSubscription: 'Partner Subscription',
  /** Row action / summary CTA observed on Dev (literal "Enable Create Subscription" not present). */
  createSubscription: 'Create Subscription',
  activateSubscription: 'Activate Subscription',
  markPayment: 'Mark Payment',
  signOut: 'Sign out',
  countryUae: 'UAE',
} as const;

/** Observed Support portal field / control ids. */
export const SUPPORT_SELECTORS = {
  email: '#email',
  password: '#password',
  /**
   * Live login: the visible primary submit is value="Continue"
   * (value="Sign In" exists but has a 0×0 hit box).
   */
  loginSubmit: 'input[type="submit"][value="Continue"]',
  signOut: '#signOut',
  carouselSkip: 'a.carousalSkip',
  /** UAE Partner Subscription tab. */
  uaePartnerSubTab: '#uaePendingPartnerSub',
  uaePendingPaymentTab: '#uaePendingPayment',
  uaePartnerTable: '#uaePartnerPendingPurchaseData',
  createSubscriptionRowBtn: 'a.createSubBtn.activateSubscriptions',
  activateSubscriptionBtn: '#createSubscriptionBtn',
  activateModal: '#createSubscriptionModal',
  activateDescription: '#descriptionText',
  activateConfirmBtn: '#createSubModelBtn',
  markPaymentModal: '#markPaymentModel',
  markPaymentForm: '#markPaymentForm',
  markPaymentButton: 'button.markPayment',
  markPaymentInvoiceNumber: '#invoiceNumber',
  markPaymentRemark: '#remark',
  markPaymentDefaultReminder: '#defaultReminder',
  markPaymentSetReminder: '#setReminder',
  markPaymentPerApiPrice: '#markPaymentPerApiPrice',
  markPaymentPerBusinessPrice: '#markPaymentPerBusinessPrice',
  markPaymentPerUserPrice: '#markPaymentPerUserPrice',
  markPaymentConfirmBtn: '#yesBtnForMarkPayment',
  countryUae: '#UAE',
  countryDropdown: '#countryDropdown',
} as const;

export const SUPPORT_ACTIVATE = {
  description: 'Test',
} as const;

/**
 * Mark Payment form sample values (observed field ids on Dev).
 *
 * TODO: Confirm mandatory combination with product (Invoice Number, Remark,
 * Set Reminder *, pricing). Acc1 login currently returns
 * "Invalid Email Address or password" on Dev — credentials must be verified.
 */
export const SUPPORT_MARK_PAYMENT_VALUES = {
  invoiceNumber: 'INV-AUTO-001',
  remark: 'Automation mark payment',
  /** Observed select options: None / 30 Days / 45 Days / 60 Days */
  setReminderLabel: '30 Days',
  perApiPrice: '1',
  perBusinessPrice: '1',
  perUserPrice: '1',
} as const;

/**
 * Success / banner copy.
 * TODO: Exact Activate Subscription and Mark Payment success toasts were not
 * reliably captured on Dev during probe — assert via modal close + URL/UI state
 * until product confirms copy, then replace these placeholders.
 */
export const SUPPORT_MESSAGES = {
  // activateSuccess: '...',
  // markPaymentSuccess: '...',
} as const;

export function supportActivateCredentials() {
  return {
    email: supportEnv.activateEmail,
    password: supportEnv.activatePassword,
  };
}

export function supportMarkPaymentCredentials() {
  return {
    email: supportEnv.markPaymentEmail,
    password: supportEnv.markPaymentPassword,
  };
}

export { supportEnv };
