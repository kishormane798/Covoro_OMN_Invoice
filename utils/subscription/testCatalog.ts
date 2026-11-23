/**
 * Master catalog of Sign Up test cases TC_01 .. TC_52.
 * Use this file as a quick index of what each numbered case covers.
 */

export const SIGNUP_TEST_CATALOG = [
  // API
  { id: 'TC_01', file: 'tests/subscription/user/auth/signup-api.spec.ts', title: 'Signup POST success response' },
  { id: 'TC_02', file: 'tests/subscription/user/auth/signup-api.spec.ts', title: 'Signup POST duplicate email' },
  { id: 'TC_03', file: 'tests/subscription/user/auth/signup-api.spec.ts', title: 'Signup request payload fields' },

  // Boundary
  { id: 'TC_04', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'First Name = 1' },
  { id: 'TC_05', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'First Name = 64' },
  { id: 'TC_06', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'First Name = 65' },
  { id: 'TC_07', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Last Name = 1' },
  { id: 'TC_08', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Last Name = 64' },
  { id: 'TC_09', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Last Name = 65' },
  { id: 'TC_10', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Mobile = 8' },
  { id: 'TC_11', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Mobile = 9' },
  { id: 'TC_12', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Mobile = 12' },
  { id: 'TC_13', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Mobile = 13' },
  { id: 'TC_14', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Password = 7' },
  { id: 'TC_15', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Password = 8' },
  { id: 'TC_16', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Password = 64' },
  { id: 'TC_17', file: 'tests/subscription/user/auth/signup-boundary.spec.ts', title: 'Password = 65' },

  // Password
  { id: 'TC_18', file: 'tests/subscription/user/auth/signup-password.spec.ts', title: 'Password strength indicators' },
  { id: 'TC_19', file: 'tests/subscription/user/auth/signup-password.spec.ts', title: 'Password mismatch message' },
  { id: 'TC_20', file: 'tests/subscription/user/auth/signup-password.spec.ts', title: 'Password eye icon toggle' },
  { id: 'TC_21', file: 'tests/subscription/user/auth/signup-password.spec.ts', title: 'Partial password rules not green' },

  // UI
  { id: 'TC_22', file: 'tests/subscription/user/auth/signup-ui.spec.ts', title: 'UI elements + successful signup' },

  // Validation
  { id: 'TC_23', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'All mandatory fields blank' },
  { id: 'TC_24', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'First Name blank' },
  { id: 'TC_25', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Last Name blank' },
  { id: 'TC_26', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Mobile blank' },
  { id: 'TC_27', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Email blank' },
  { id: 'TC_28', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Password blank' },
  { id: 'TC_29', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Confirm Password blank' },
  { id: 'TC_30', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Invalid Email' },
  { id: 'TC_31', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Password Mismatch' },
  { id: 'TC_32', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Password Less Than 8' },
  { id: 'TC_33', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'No Uppercase' },
  { id: 'TC_34', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'No Lowercase' },
  { id: 'TC_35', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'No Number' },
  { id: 'TC_36', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'No Special Character' },
  { id: 'TC_37', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Mobile Less Than 9 digits' },
  { id: 'TC_38', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Mobile More Than 12 digits' },
  { id: 'TC_39', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Alphabet in Mobile' },
  { id: 'TC_40', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Special Character in First Name' },
  { id: 'TC_41', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Number in First Name' },
  { id: 'TC_42', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Special Character in Last Name' },
  { id: 'TC_43', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Number in Last Name' },
  { id: 'TC_44', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'First Name more than 64 characters' },
  { id: 'TC_45', file: 'tests/subscription/user/auth/signup-validation.spec.ts', title: 'Last Name more than 64 characters' },

  // Positive
  { id: 'TC_46', file: 'tests/subscription/user/auth/signup.spec.ts', title: 'Successful registration' },
  { id: 'TC_47', file: 'tests/subscription/user/auth/signup.spec.ts', title: 'Duplicate registration' },
  { id: 'TC_48', file: 'tests/subscription/user/auth/signup.spec.ts', title: 'Minimum valid data' },
  { id: 'TC_49', file: 'tests/subscription/user/auth/signup.spec.ts', title: 'Maximum valid data' },
  { id: 'TC_50', file: 'tests/subscription/user/auth/signup.spec.ts', title: 'Plus mobile number' },
  { id: 'TC_51', file: 'tests/subscription/user/auth/signup.spec.ts', title: 'Uppercase email' },
  { id: 'TC_52', file: 'tests/subscription/user/auth/signup.spec.ts', title: 'Trimmed spaces name/email' },
] as const;
