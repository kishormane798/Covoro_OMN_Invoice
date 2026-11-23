/**
 * Application constants, validation messages, and field limits.
 * Messages match live Covoro signup UI (verified against https://dev.covoro.ai/signup).
 */

export const APP = {
  name: 'COVORO',
  pageTitleSignup: 'Signup | COVORO',
  pageTitleLogin: 'Login | COVORO',
  headingSignup: 'Sign Up',
  headingSignIn: 'Sign In',
} as const;

export const ROUTES = {
  login: '/login',
  signup: '/signup',
  dashboard: '/business-dashboard',
} as const;

export const APP_TITLES = {
  login: 'Login | COVORO',
  dashboard: 'Dashboard | COVORO',
} as const;

export const FIELD_LIMITS = {
  firstName: { min: 1, max: 64 },
  lastName: { min: 1, max: 64 },
  mobile: { min: 9, max: 12 },
  password: { min: 8, max: 64 },
  email: { max: 64 },
} as const;

/** Observed helper texts from the live signup form. */
export const VALIDATION_MESSAGES = {
  firstNameRequired: 'Please enter first name.',
  lastNameRequired: 'Please enter last name.',
  mobileRequired: 'Please enter mobile number.',
  emailRequired: 'Please enter email address.',
  passwordRequired: 'Please enter password.',
  confirmPasswordRequired: 'Please enter confirm password.',
  /** Live UI helper text (story wording "Incorrect Password" maps to this). */
  passwordMismatch: 'Password & confirm password do not match.',
  userAlreadyExists: 'User already exists',
  invalidEmail: 'Please enter valid email.',
  /**
   * Used for any password failure besides mismatch (missing any rule or too short).
   * Also used when password length is < 8.
   */
  passwordPolicy: 'Password must be contains at least 1 uppercase, 1 lowercase, 1 numeric and 1 special characters.',
  passwordMinLength: 'Password can not be less than 8 characters.',
  mobileDigits: 'Mobile number should be between 9 to 12 digits.',
  mobileInvalidFormat: 'Please enter a valid mobile number.',
  firstNameLetters: 'First name must contain only letters.',
  lastNameLetters: 'Last name must contain only letters.',
  maxLength64: 'Invalid input, Maximum length should be 64 characters.',
} as const;

export const EMAIL_CONFIRMATION = {
  heading: 'Email Confirmation Required',
  checkInbox: 'Please check inbox to complete registration.',
  resend: 'Resend Confirmation Mail',
} as const;

export const PASSWORD_RULE_LABELS = {
  lowercaseUppercase: 'Lowercase & Uppercase',
  number: 'Number (0-9)',
  specialCharacter: 'Special Character !@#$%^&*',
  minLength: 'At Least 8 Characters',
} as const;

/**
 * Password strength indicators use `.circle-div` background colors / classes:
 * - default: `empty-class`
 * - yellow (in progress): `in-progress` → rgb(227, 213, 12)
 * - green (complete): `in-progress complete` → rgb(44, 181, 68)
 */
export const PASSWORD_COLORS = {
  yellow: {
    match: /227,\s*213,\s*12|rgb\(227,\s*213,\s*12\)/i,
  },
  green: {
    match: /44,\s*181,\s*68|rgb\(44,\s*181,\s*68\)/i,
  },
} as const;

export const PASSWORD_CIRCLE = {
  defaultClass: 'empty-class',
  inProgressClass: 'in-progress',
  completeClass: 'complete',
} as const;

export const SELECTORS = {
  logo: '.covoro-logo',
  passwordValidationDiv: '.password-validation-div',
  languageContinue: 'button:has-text("Continue")',
  languageEnglish: 'text=English',
} as const;

export const VIEWPORTS = {
  desktop: { name: 'Desktop', width: 1920, height: 1080 },
  laptop: { name: 'Laptop', width: 1366, height: 768 },
  tablet: { name: 'Tablet', width: 768, height: 1024 },
  mobile: { name: 'Mobile', width: 375, height: 812 },
} as const;

export const SIGNUP_API = {
  method: 'POST' as const,
  /** Broad pattern — refine via SIGNUP_API_PATTERN env when known. */
  urlPattern: /signup|register|user/i,
  successStatuses: [200, 201],
  duplicateStatuses: [400, 409],
} as const;

/** Live Sign In validation / toast messages (verified on https://dev.covoro.ai/login). */
export const SIGNIN_MESSAGES = {
  emailRequired: 'Please enter email address.',
  /** Live helper text; story wording "Password is required" maps here. */
  passwordRequired: 'Please enter password.',
  passwordRequiredAlt: 'Password is required',
  invalidEmail: 'Please enter valid email.',
  /** Story wording. */
  invalidCredentials: 'Invalid credentials',
  /** Live toast / API message. */
  invalidEmailOrPassword: 'Invalid email address or password',
  /** Story wording for unregistered email. */
  userDoesNotExist: 'User does not exists',
} as const;

export const SIGNIN_API = {
  checkUsernamePattern: /check-username/i,
  loginPattern: /users\/login/i,
  successStatuses: [200, 201],
} as const;

export const DASHBOARD = {
  headingMyBusiness: 'My Business',
  signOut: 'Sign Out',
} as const;
