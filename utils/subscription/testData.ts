/**
 * Static and data-driven signup datasets for Oman signup story coverage.
 * These datasets are used by tests to guarantee each scenario is implemented
 * with real invalid/valid values and exact expected validation strings.
 */

import type { PartialSignupData, SignupUserData } from '../../testData/subscription/types/user/signup.types';
import { FIELD_LIMITS, VALIDATION_MESSAGES } from './constants';
import { envConfig } from './env';
import {
  generateAlphabeticName,
  generateMobile,
  generateUniqueEmail,
  generateValidPassword,
  generateValidSignupUser,
  repeatChar,
} from './randomData';

export const VALID_PASSWORD_EXAMPLE = 'Pass123@';

export function buildSignupData(overrides: PartialSignupData = {}): SignupUserData {
  return generateValidSignupUser(overrides);
}

export const positiveCases = {
  successfulRegistration: (): SignupUserData => {
    return generateValidSignupUser({
      firstName: 'John',
      lastName: 'Smith',
      mobile: generateMobile(10), // keep within UI validation 9..12
      email: generateUniqueEmail(),
      password: VALID_PASSWORD_EXAMPLE,
      confirmPassword: VALID_PASSWORD_EXAMPLE,
      countryCode: envConfig.countryCode,
    });
  },

  minimumValidData: (): SignupUserData => {
    return generateValidSignupUser({
      firstName: 'J',
      lastName: 'S',
      mobile: generateMobile(FIELD_LIMITS.mobile.min), // 9 digits
      email: generateUniqueEmail(),
      password: VALID_PASSWORD_EXAMPLE,
      confirmPassword: VALID_PASSWORD_EXAMPLE,
      countryCode: envConfig.countryCode,
    });
  },

  maximumValidData: (): SignupUserData => {
    const password = generateValidPassword(FIELD_LIMITS.password.max);
    return generateValidSignupUser({
      firstName: generateAlphabeticName(FIELD_LIMITS.firstName.max),
      lastName: generateAlphabeticName(FIELD_LIMITS.lastName.max),
      mobile: generateMobile(FIELD_LIMITS.mobile.max), // 12 digits
      email: generateUniqueEmail(),
      password,
      confirmPassword: password,
      countryCode: envConfig.countryCode,
    });
  },

  mobileWithPlusPrefix: (): SignupUserData => {
    // "+<msisdn>" where msisdn digits are 9..12 (dial code dropdown remains default).
    return generateValidSignupUser({
      mobile: `+${generateMobile(9)}`,
      email: generateUniqueEmail(),
      password: VALID_PASSWORD_EXAMPLE,
      confirmPassword: VALID_PASSWORD_EXAMPLE,
      countryCode: '',
    });
  },

  uppercaseEmail: (): SignupUserData => {
    return generateValidSignupUser({
      email: generateUniqueEmail({ uppercase: true }),
      password: VALID_PASSWORD_EXAMPLE,
      confirmPassword: VALID_PASSWORD_EXAMPLE,
      countryCode: envConfig.countryCode,
    });
  },

  trimmedSpaces: (): SignupUserData => {
    const base = generateValidSignupUser({
      firstName: 'John',
      lastName: 'Smith',
      password: VALID_PASSWORD_EXAMPLE,
      confirmPassword: VALID_PASSWORD_EXAMPLE,
      email: generateUniqueEmail(),
      countryCode: envConfig.countryCode,
    });
    return {
      ...base,
      firstName: `  ${base.firstName}  `,
      lastName: `  ${base.lastName}  `,
      email: `  ${base.email}  `,
    };
  },

  duplicateEmail: (): SignupUserData => {
    return generateValidSignupUser({
      email: envConfig.existingUserEmail,
      password: VALID_PASSWORD_EXAMPLE,
      confirmPassword: VALID_PASSWORD_EXAMPLE,
      countryCode: envConfig.countryCode,
    });
  },
};

export type InvalidFieldKey =
  | 'firstName'
  | 'lastName'
  | 'mobile'
  | 'email'
  | 'password'
  | 'confirmPassword';

export interface InvalidCase {
  /** Stable case id used in reports (TC_30 .. TC_45) */
  id: string;
  name: string;
  overrides: PartialSignupData;
  expectedField: InvalidFieldKey;
  expectedMessage: string;
}

export interface BoundaryCase {
  id: string;
  name: string;
  value: string;
  expectValid: boolean;
  expectedMessage?: string;
}

export const invalidCases: InvalidCase[] = [
  {
    id: 'TC_30',
    name: 'Invalid Email',
    overrides: { email: 'abc@gmail' },
    expectedField: 'email',
    expectedMessage: VALIDATION_MESSAGES.invalidEmail,
  },
  {
    id: 'TC_31',
    name: 'Password Mismatch',
    overrides: { password: VALID_PASSWORD_EXAMPLE, confirmPassword: 'Pass123#' },
    expectedField: 'confirmPassword',
    expectedMessage: VALIDATION_MESSAGES.passwordMismatch,
  },
  {
    id: 'TC_32',
    name: 'Password Less Than 8',
    overrides: { password: 'Pass12@', confirmPassword: 'Pass12@' },
    expectedField: 'password',
    expectedMessage: VALIDATION_MESSAGES.passwordMinLength,
  },
  {
    id: 'TC_33',
    name: 'No Uppercase',
    overrides: { password: 'pass123@', confirmPassword: 'pass123@' },
    expectedField: 'password',
    expectedMessage: VALIDATION_MESSAGES.passwordPolicy,
  },
  {
    id: 'TC_34',
    name: 'No Lowercase',
    overrides: { password: 'PASS123@', confirmPassword: 'PASS123@' },
    expectedField: 'password',
    expectedMessage: VALIDATION_MESSAGES.passwordPolicy,
  },
  {
    id: 'TC_35',
    name: 'No Number',
    overrides: { password: 'Passabc@', confirmPassword: 'Passabc@' },
    expectedField: 'password',
    expectedMessage: VALIDATION_MESSAGES.passwordPolicy,
  },
  {
    id: 'TC_36',
    name: 'No Special Character',
    overrides: { password: 'Pass1234', confirmPassword: 'Pass1234' },
    expectedField: 'password',
    expectedMessage: VALIDATION_MESSAGES.passwordPolicy,
  },
  {
    id: 'TC_37',
    name: 'Mobile Less Than 9 digits',
    overrides: { mobile: '12345678' },
    expectedField: 'mobile',
    expectedMessage: VALIDATION_MESSAGES.mobileDigits,
  },
  {
    id: 'TC_38',
    name: 'Mobile More Than 12 digits',
    overrides: { mobile: '1234567890123' },
    expectedField: 'mobile',
    expectedMessage: VALIDATION_MESSAGES.mobileDigits,
  },
  {
    id: 'TC_39',
    name: 'Alphabet in Mobile',
    overrides: { mobile: '12abc34567' },
    expectedField: 'mobile',
    expectedMessage: VALIDATION_MESSAGES.mobileInvalidFormat,
  },
  {
    id: 'TC_40',
    name: 'Special Character in First Name',
    overrides: { firstName: 'John@' },
    expectedField: 'firstName',
    expectedMessage: VALIDATION_MESSAGES.firstNameLetters,
  },
  {
    id: 'TC_41',
    name: 'Number in First Name',
    overrides: { firstName: 'John2' },
    expectedField: 'firstName',
    expectedMessage: VALIDATION_MESSAGES.firstNameLetters,
  },
  {
    id: 'TC_42',
    name: 'Special Character in Last Name',
    overrides: { lastName: 'Doe#' },
    expectedField: 'lastName',
    expectedMessage: VALIDATION_MESSAGES.lastNameLetters,
  },
  {
    id: 'TC_43',
    name: 'Number in Last Name',
    overrides: { lastName: 'Doe9' },
    expectedField: 'lastName',
    expectedMessage: VALIDATION_MESSAGES.lastNameLetters,
  },
  {
    id: 'TC_44',
    name: 'First Name more than 64 characters',
    overrides: { firstName: repeatChar('A', 65) },
    expectedField: 'firstName',
    expectedMessage: VALIDATION_MESSAGES.maxLength64,
  },
  {
    id: 'TC_45',
    name: 'Last Name more than 64 characters',
    overrides: { lastName: repeatChar('B', 65) },
    expectedField: 'lastName',
    expectedMessage: VALIDATION_MESSAGES.maxLength64,
  },
];

export const boundaryCases: {
  firstName: BoundaryCase[];
  lastName: BoundaryCase[];
  mobile: BoundaryCase[];
  password: BoundaryCase[];
} = {
  firstName: [
    { id: 'TC_04', name: 'First Name = 1', value: repeatChar('A', 1), expectValid: true },
    { id: 'TC_05', name: 'First Name = 64', value: repeatChar('A', 64), expectValid: true },
    {
      id: 'TC_06',
      name: 'First Name = 65',
      value: repeatChar('A', 65),
      expectValid: false,
      expectedMessage: VALIDATION_MESSAGES.maxLength64,
    },
  ],
  lastName: [
    { id: 'TC_07', name: 'Last Name = 1', value: repeatChar('B', 1), expectValid: true },
    { id: 'TC_08', name: 'Last Name = 64', value: repeatChar('B', 64), expectValid: true },
    {
      id: 'TC_09',
      name: 'Last Name = 65',
      value: repeatChar('B', 65),
      expectValid: false,
      expectedMessage: VALIDATION_MESSAGES.maxLength64,
    },
  ],
  mobile: [
    {
      id: 'TC_10',
      name: 'Mobile = 8',
      value: '12345678',
      expectValid: false,
      expectedMessage: VALIDATION_MESSAGES.mobileDigits,
    },
    { id: 'TC_11', name: 'Mobile = 9', value: '123456789', expectValid: true },
    { id: 'TC_12', name: 'Mobile = 12', value: '123456789012', expectValid: true },
    {
      id: 'TC_13',
      name: 'Mobile = 13',
      value: '1234567890123',
      expectValid: false,
      expectedMessage: VALIDATION_MESSAGES.mobileDigits,
    },
  ],
  password: [
    {
      id: 'TC_14',
      name: 'Password = 7',
      value: 'Pass12@',
      expectValid: false,
      expectedMessage: VALIDATION_MESSAGES.passwordMinLength,
    },
    { id: 'TC_15', name: 'Password = 8', value: VALID_PASSWORD_EXAMPLE, expectValid: true },
    {
      id: 'TC_16',
      name: 'Password = 64',
      value: `Pass123@${repeatChar('x', 56)}`,
      expectValid: true,
    },
    {
      id: 'TC_17',
      name: 'Password = 65',
      value: `Pass123@${repeatChar('x', 57)}`,
      expectValid: false,
      expectedMessage: VALIDATION_MESSAGES.maxLength64,
    },
  ],
};

export const allMandatoryBlank: SignupUserData = {
  firstName: '',
  lastName: '',
  mobile: '',
  email: '',
  password: '',
  confirmPassword: '',
};
