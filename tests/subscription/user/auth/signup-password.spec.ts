/**
 * TC_18 – TC_21
 * Sign Up — Password strength rules & mismatch messaging
 */

import { test, expect } from '../../../../Helpers/subscription/subscriptionTest';
import { VALID_PASSWORD_EXAMPLE, buildSignupData } from '../../../../utils/subscription/testData';
import { PASSWORD_RULE_LABELS, VALIDATION_MESSAGES } from '../../../../utils/subscription/constants';
import { log, loggedStep } from '../../../../utils/subscription/logger';

test.describe('Oman Sign Up — Password Strength & Rules (TC_18 to TC_21)', () => {
  test.beforeEach(async ({ signupPage }) => {
    await signupPage.goto();
    await signupPage.expectPasswordRulesVisible();
  });

  test('TC_18 | Password strength indicators update default → yellow/green one char at a time', async ({
    signupPage,
  }) => {
    log.start('TC_18', 'Password strength color transitions');
    const keys = Object.keys(PASSWORD_RULE_LABELS) as Array<keyof typeof PASSWORD_RULE_LABELS>;

    await loggedStep('Clear password and assert every indicator starts as default', async () => {
      await signupPage.clearPassword();
      await expect(signupPage.passwordInput).toHaveValue('');
      for (const key of keys) {
        const state = await signupPage.getPasswordRuleState(key);
        expect(state).toBe('default');
      }
      log.pass('All password rules are default before typing');
    });

    await loggedStep('Type "P" — uppercase portion of case rule', async () => {
      await signupPage.typePassword('P', { clear: false });
      const state = await signupPage.getPasswordRuleState('lowercaseUppercase');
      log.data('lowercaseUppercase state', state);
      expect(['yellow', 'green']).toContain(state);
    });

    await loggedStep('Type "a" — both upper + lower satisfied', async () => {
      await signupPage.typePassword('a', { clear: false });
      const state = await signupPage.getPasswordRuleState('lowercaseUppercase');
      log.data('lowercaseUppercase state', state);
      expect(state).toBe('green');
    });

    await loggedStep('Type "ss" — keep rules progress (not default)', async () => {
      await signupPage.typePassword('s', { clear: false });
      await signupPage.typePassword('s', { clear: false });
      for (const key of keys) {
        const state = await signupPage.getPasswordRuleState(key);
        expect(state).not.toBe('default');
      }
    });

    await loggedStep('Type "1" — number rule updates', async () => {
      await signupPage.typePassword('1', { clear: false });
      const state = await signupPage.getPasswordRuleState('number');
      log.data('number state', state);
      expect(['yellow', 'green']).toContain(state);
    });

    await loggedStep('Type "23" — length reaches 7 (minLength in progress)', async () => {
      await signupPage.typePassword('2', { clear: false });
      await signupPage.typePassword('3', { clear: false });
      const state = await signupPage.getPasswordRuleState('minLength');
      log.data('minLength state', state);
      expect(['yellow', 'green']).toContain(state);
    });

    await loggedStep('Type "@" — all rules become green', async () => {
      await signupPage.typePassword('@', { clear: false });
      await signupPage.expectAllPasswordRulesGreen();
      log.pass('All password strength rules are green for Pass123@');
    });

    log.end('TC_18');
  });

  test('TC_19 | Password mismatch shows confirm password do not match', async ({ signupPage }) => {
    log.start('TC_19', 'Password mismatch validation');
    const user = buildSignupData({
      password: VALID_PASSWORD_EXAMPLE,
      confirmPassword: 'Pass123#',
    });
    log.data('Password', user.password);
    log.data('Confirm Password', user.confirmPassword);

    await loggedStep('Submit mismatching passwords', async () => {
      await signupPage.submitSignup(user);
      await signupPage.expectValidationMessage(VALIDATION_MESSAGES.passwordMismatch);
      log.pass(`Message shown: ${VALIDATION_MESSAGES.passwordMismatch}`);
    });

    log.end('TC_19');
  });

  test('TC_20 | Password eye icon toggles visibility', async ({ signupPage }) => {
    log.start('TC_20', 'Password eye icon toggle');

    await loggedStep('Fill password and verify type=password', async () => {
      await signupPage.fillPassword(VALID_PASSWORD_EXAMPLE);
      await expect(signupPage.passwordInput).toHaveAttribute('type', 'password');
      log.pass('Password is masked');
    });

    await loggedStep('Click eye icon → password becomes visible', async () => {
      await signupPage.togglePasswordVisibility(0);
      await expect(signupPage.passwordInput).toHaveAttribute('type', 'text');
      log.pass('Password is visible');
    });

    await loggedStep('Click eye icon again → password is masked', async () => {
      await signupPage.togglePasswordVisibility(0);
      await expect(signupPage.passwordInput).toHaveAttribute('type', 'password');
      log.pass('Password is masked again');
    });

    log.end('TC_20');
  });

  test('TC_21 | Partial passwords do not satisfy all green rules', async ({ signupPage }) => {
    log.start('TC_21', 'Partial password strength rules');

    await loggedStep('Type partial password "Pass12"', async () => {
      await signupPage.typePassword('Pass12');
      const special = await signupPage.getPasswordRuleState('specialCharacter');
      const minLength = await signupPage.getPasswordRuleState('minLength');
      log.data('specialCharacter', special);
      log.data('minLength', minLength);
      expect(special).not.toBe('green');
      expect(minLength).not.toBe('green');
      log.pass('Incomplete password correctly keeps special/minLength not green');
    });

    log.end('TC_21');
  });
});
