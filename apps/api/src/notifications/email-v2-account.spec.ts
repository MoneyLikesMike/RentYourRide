import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { TemplateName } from './template-names';
import { assertSendCovers } from './email-v2-test-utils';
import {
  EMAIL_CODE_EXPIRES_MINUTES,
  EMAIL_LINK_EXPIRES_HOURS,
  accountWhenLabel,
  backupCardChargedVars,
  cardLabel,
  licenseApprovedVars,
  licenseDeniedVars,
  newPaymentMethodVars,
  passwordRecoveryVars,
  securityChangeEmail,
  spacedVerificationCode,
  verifyEmailVars,
  welcomeEmailVars,
} from './email-vars-account';

const ORIGIN = 'https://fedev.rentyourride.ca';
const WHEN = Date.UTC(2026, 11, 14, 17, 52);

describe('verify email', () => {
  it('sends the code and the link, and spaces a 6-digit code for the preheader', async () => {
    const vars = verifyEmailVars({
      firstName: 'Amara',
      email: 'amara@example.com',
      link: `${ORIGIN}/verify-email?token=abc`,
      code: '482913',
    });
    assert.equal(vars['Auth.EmailVerificationCode'][0], '482913');
    assert.equal(vars['Auth.EmailVerificationCodeDisplay'][0], '482 913');
    assert.equal(spacedVerificationCode(''), '');
    await assertSendCovers('VerifyEmail', vars);
  });

  it('confirm-email-change is the same template with an empty code', async () => {
    const vars = verifyEmailVars({
      firstName: 'Amara',
      email: 'new@example.com',
      link: `${ORIGIN}/confirm-email-change?token=abc`,
    });
    assert.equal(vars['Auth.EmailVerificationCode'][0], '');
    await assertSendCovers('VerifyEmail', vars);
  });

  it('states the real code lifetime (10 minutes) and the real link lifetime (72 hours)', () => {
    const auth = readFileSync(join(__dirname, '..', 'auth', 'auth.service.ts'), 'utf8');
    assert.match(auth, /PHONE_OTP_TTL_MS = 10 \* 60 \* 1000/);
    assert.match(auth, /EMAIL_VERIFY_TTL_MS = 72 \* 60 \* 60 \* 1000/);
    assert.equal(EMAIL_CODE_EXPIRES_MINUTES, 10);
    assert.equal(EMAIL_LINK_EXPIRES_HOURS, 72);
    const html = readFileSync(join(__dirname, '..', '..', 'email-templates', 'html', 'VerifyEmail.html'), 'utf8');
    assert.match(html, /10 minutes/);
    assert.match(html, /72 hours/);
    assert.doesNotMatch(html, /15 minutes/);
  });
});

describe('welcome and password recovery', () => {
  it('keeps the legacy welcome URLs and adds the redesigned buttons', async () => {
    const vars = welcomeEmailVars('Amara', ORIGIN);
    assert.equal(vars['Url.SearchYourCity'][0], `${ORIGIN}/find-your-car`);
    assert.equal(vars['Url.ListYourRide'][0], `${ORIGIN}/profile/list-your-ride`);
    assert.equal(vars['Url.FindARide'][0], `${ORIGIN}/find-your-car`);
    assert.equal(vars['Url.ListARide'][0], `${ORIGIN}/list-your-ride`);
    await assertSendCovers('Welcome', vars);
  });

  it('password reset link is the one the template reads, and the copy says 1 hour', async () => {
    const auth = readFileSync(join(__dirname, '..', 'auth', 'auth.service.ts'), 'utf8');
    assert.match(auth, /RESET_TTL_MS = 60 \* 60 \* 1000/);
    const vars = passwordRecoveryVars('Amara', `${ORIGIN}/reset-password?token=abc`);
    assert.equal(vars['Auth.PasswordRecoveryLink'][0], `${ORIGIN}/reset-password?token=abc`);
    await assertSendCovers('PasswordRecovery', vars);
    const html = readFileSync(join(__dirname, '..', '..', 'email-templates', 'html', 'PasswordRecovery.html'), 'utf8');
    assert.match(html, /1 hour/);
  });
});

describe('security changes', () => {
  it('stays plain text when branded emails are off, with today’s wording', () => {
    const email = securityChangeEmail({
      kind: 'password',
      v2: false,
      firstName: 'Amara',
      whenMs: WHEN,
      webOrigin: ORIGIN,
    });
    assert.equal(email.kind, 'plain');
    if (email.kind !== 'plain') return;
    assert.equal(email.subject, 'Your password was changed');
    assert.match(email.text, /If this wasn’t you, reset it from the log-in screen right away/);
    const phone = securityChangeEmail({ kind: 'phone', v2: false, firstName: '', whenMs: WHEN, webOrigin: ORIGIN });
    assert.equal(phone.kind, 'plain');
    if (phone.kind === 'plain') assert.match(phone.text, /Hi there,/);
  });

  it('sends PasswordChanged, EmailChanged and PhoneChanged when the flag is on', async () => {
    const when = accountWhenLabel(WHEN);
    assert.match(when, /Dec 14/);
    assert.doesNotMatch(when, /\b(CT|CST|CDT)\b/, 'no zone label');
    for (const [kind, name] of [
      ['password', TemplateName.PasswordChanged],
      ['email', TemplateName.EmailChanged],
      ['phone', TemplateName.PhoneChanged],
    ] as const) {
      const email = securityChangeEmail({ kind, v2: true, firstName: 'Amara', whenMs: WHEN, webOrigin: ORIGIN });
      assert.equal(email.kind, 'template');
      if (email.kind !== 'template') continue;
      assert.equal(email.template, name);
      assert.equal(email.vars['Security.When'][0], when);
      assert.equal(email.vars['Url.ResetPassword'][0], `${ORIGIN}/forgot-password`);
      assert.equal(email.vars['Security.Device'], undefined);
      await assertSendCovers(name, email.vars);
    }
  });
});

describe('payment and licence emails', () => {
  it('new payment method keeps Card.Brand and Card.CreatedAt and adds a When with no zone label', async () => {
    const vars = newPaymentMethodVars({
      firstName: 'Amara',
      brand: 'Visa •••• 4242',
      createdAtMs: WHEN,
      webOrigin: ORIGIN,
    });
    assert.equal(vars['Card.Brand'][0], 'Visa •••• 4242');
    assert.match(vars['Card.CreatedAt'][0], /December 14, 2026/);
    assert.doesNotMatch(vars['Card.When'][0], /\b(CT|CST|CDT)\b/);
    assert.equal(vars['Url.PaymentMethods'][0], `${ORIGIN}/profile/payments`);
    await assertSendCovers('AccountActivityNewPaymentMethod', vars);
  });

  it('backup card labels brand and last 4 only', async () => {
    assert.equal(cardLabel('mastercard', '5454'), 'Mastercard •••• 5454');
    assert.equal(cardLabel('Visa •••• 4242'), 'Visa •••• 4242');
    assert.equal(cardLabel('visa', '4242424242424242'), 'Visa •••• 4242');
    const vars = backupCardChargedVars({
      firstName: 'Amara',
      brand: 'mastercard',
      last4: '5454',
      webOrigin: ORIGIN,
    });
    assert.equal(vars['Card.Label'][0], 'Mastercard •••• 5454');
    await assertSendCovers('BackupCardCharged', vars);
    const empty = backupCardChargedVars({ firstName: 'Amara', webOrigin: ORIGIN });
    assert.equal(empty['Card.Label'][0], '');
    await assertSendCovers('BackupCardCharged', empty);
  });

  it('licence approved keeps the legacy URLs and points Find a ride at search', async () => {
    const vars = licenseApprovedVars('Amara', ORIGIN);
    assert.equal(vars['Url.BookARide'][0], `${ORIGIN}/`);
    assert.equal(vars['Url.ListARide'][0], `${ORIGIN}/list-your-ride`);
    assert.equal(vars['Url.FindARide'][0], `${ORIGIN}/find-your-car`);
    await assertSendCovers('LicenseApproved', vars);
  });

  it('licence denied links to verify-licence and support', async () => {
    const vars = licenseDeniedVars('Amara', ORIGIN);
    assert.equal(vars['Url.VerifyLicence'][0], `${ORIGIN}/verify-licence`);
    await assertSendCovers('LicenseDenied', vars);
  });
});
