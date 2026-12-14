import { button, buttonPair, callout, codeCard, infoCard, row, steps, text, whenEmpty, whenSet } from '../layout.mjs';

const AMARA = { 'User.FirstName': 'Amara' };
const WHEN = 'Mon, Dec 14 · 11:52 AM CT';

export default [
  {
    name: 'VerifyEmail',
    audience: 'any',
    subject: 'Verify Your Email 📩',
    preheader:
      "{{#eq Auth.EmailVerificationCode ''}}Tap the button to verify your email.{{else}}Your code is {{Auth.EmailVerificationCodeDisplay}}.{{/eq}}",
    title: { image: 'VerifyEmail', alt: 'Please Verify Your Email' },
    body: [
      whenSet(
        'Auth.EmailVerificationCode',
        text(
          `Hi {{User.FirstName}}, enter this code in the app to verify your email. It expires in 10 minutes.`,
        ),
      ),
      whenEmpty(
        'Auth.EmailVerificationCode',
        text(
          'Hi {{User.FirstName}}, tap the button to verify your email. This link expires in 72 hours.',
        ),
      ),
      whenSet('Auth.EmailVerificationCode', codeCard('{{Auth.EmailVerificationCode}}')),
      button('Or tap here to verify', '{{Auth.EmailVerificationLink}}'),
      whenSet(
        'Auth.EmailVerificationCode',
        text('Didn’t sign up? You can ignore this email.'),
      ),
      whenEmpty(
        'Auth.EmailVerificationCode',
        text('Didn’t ask for this? You can ignore this email.'),
      ),
    ],
    policy: null,
    sample: {
      ...AMARA,
      'User.Email': 'amara@example.com',
      'Auth.EmailVerificationLink': 'https://fedev.rentyourride.ca/verify-email?token=sample',
      'Auth.EmailVerificationCode': '482913',
      'Auth.EmailVerificationCodeDisplay': '482 913',
    },
  },
  {
    name: 'Welcome',
    audience: 'any',
    subject: 'Welcome To Rent Your Ride, {{User.FirstName}}!',
    preheader: 'Book a local ride in minutes, or earn by sharing yours.',
    title: { image: 'Welcome', alt: 'Welcome To Rent Your Ride!' },
    body: [
      text('Hi {{User.FirstName}}, your email is verified. Here’s how to get going.'),
      steps([
        'Add your driver’s licence so you can book.',
        'Add a card, Apple Pay or Google Pay.',
        'Find a ride near you — or list your own and start earning.',
      ]),
      buttonPair(['Find a ride', '{{Url.FindARide}}'], ['List your ride', '{{Url.ListARide}}']),
    ],
    policy: null,
    sample: {
      ...AMARA,
      'Url.FindARide': 'https://fedev.rentyourride.ca/find-your-car',
      'Url.ListARide': 'https://fedev.rentyourride.ca/list-your-ride',
      'Url.SearchYourCity': 'https://fedev.rentyourride.ca/find-your-car',
      'Url.ListYourRide': 'https://fedev.rentyourride.ca/profile/list-your-ride',
    },
  },
  {
    name: 'PasswordRecovery',
    audience: 'any',
    subject: 'Reset Your Password',
    preheader: 'This link expires in 1 hour.',
    title: { image: 'PasswordReset', alt: 'Reset Your Password' },
    body: [
      text('Hi {{User.FirstName}}, tap below to choose a new password. The link expires in 1 hour.'),
      button('Reset password', '{{Auth.PasswordRecoveryLink}}'),
      text('Didn’t ask for this? You can ignore this email — your password won’t change.'),
    ],
    policy: null,
    sample: {
      ...AMARA,
      'Auth.PasswordRecoveryLink': 'https://fedev.rentyourride.ca/reset-password?token=sample',
    },
  },
  {
    name: 'PasswordChanged',
    audience: 'any',
    subject: 'Your Password Was Changed',
    preheader: 'If this wasn’t you, reset it now.',
    title: { image: 'SecurityChanged', alt: 'Your Password Was Changed' },
    body: [
      text('Hi {{User.FirstName}}, the password on your account was just changed.'),
      infoCard([row('When', '{{Security.When}}')]),
      callout('warn', 'Wasn’t you? Reset your password right away and contact support.'),
      buttonPair(['Reset password', '{{Url.ResetPassword}}'], ['Contact support', '{{Url.Contact}}']),
    ],
    policy: null,
    sample: { ...AMARA, 'Security.When': WHEN, 'Url.ResetPassword': 'https://fedev.rentyourride.ca/forgot-password' },
  },
  {
    name: 'EmailChanged',
    audience: 'any',
    subject: 'Your Email Was Changed',
    preheader: 'If this wasn’t you, reset your password.',
    title: { image: 'SecurityChanged', alt: 'Your Email Was Changed' },
    body: [
      text('Hi {{User.FirstName}}, the email on your account was just changed.'),
      infoCard([row('When', '{{Security.When}}')]),
      callout('warn', 'Wasn’t you? Reset your password right away and contact support.'),
      buttonPair(['Reset password', '{{Url.ResetPassword}}'], ['Contact support', '{{Url.Contact}}']),
    ],
    policy: null,
    sample: { ...AMARA, 'Security.When': WHEN, 'Url.ResetPassword': 'https://fedev.rentyourride.ca/forgot-password' },
  },
  {
    name: 'PhoneChanged',
    audience: 'any',
    subject: 'Your Phone Number Was Changed',
    preheader: 'If this wasn’t you, reset your password.',
    title: { image: 'SecurityChanged', alt: 'Your Phone Number Was Changed' },
    body: [
      text('Hi {{User.FirstName}}, the phone number on your account was just changed.'),
      infoCard([row('When', '{{Security.When}}')]),
      callout('warn', 'Wasn’t you? Reset your password right away and contact support.'),
      buttonPair(['Reset password', '{{Url.ResetPassword}}'], ['Contact support', '{{Url.Contact}}']),
    ],
    policy: null,
    sample: { ...AMARA, 'Security.When': WHEN, 'Url.ResetPassword': 'https://fedev.rentyourride.ca/forgot-password' },
  },
  {
    name: 'AccountActivityNewPaymentMethod',
    audience: 'any',
    subject: 'Account Activity: New Payment Method',
    preheader: '{{Card.Brand}} was added to your account.',
    title: { image: 'NewPaymentMethod', alt: 'Did You Add A Card?' },
    body: [
      text('Hi {{User.FirstName}}, a new payment method was added to your account. If this was you, there’s nothing to do.'),
      infoCard([row('Card', '{{Card.Brand}}'), row('When', '{{Card.When}}')]),
      text('Wasn’t you? Remove it and contact support.'),
      button('Manage payment methods', '{{Url.PaymentMethods}}'),
    ],
    policy: null,
    sample: {
      ...AMARA,
      'Card.Brand': 'Visa •••• 4242',
      'Card.When': WHEN,
      'Card.CreatedAt': 'December 14, 2026 at 11:52 AM',
      'Url.PaymentMethods': 'https://fedev.rentyourride.ca/profile/payments',
    },
  },
  {
    name: 'BackupCardCharged',
    audience: 'guest',
    subject: 'We Charged Your Backup Card',
    preheader:
      "{{#eq Card.Label ''}}We charged a backup card on your account.{{else}}We charged your {{Card.Label}}.{{/eq}}",
    title: { image: 'FallbackCardCharged', alt: 'We Used Your Backup Card' },
    body: [
      whenSet(
        'Card.Label',
        text('Hi {{User.FirstName}}, a charge didn’t go through on your other card, so we charged your {{Card.Label}}.'),
      ),
      whenEmpty(
        'Card.Label',
        text('Hi {{User.FirstName}}, a charge didn’t go through, so we charged a backup card on your account.'),
      ),
      whenSet('Card.Label', infoCard([row('Charged to', '{{Card.Label}}')])),
      button('Manage payment methods', '{{Url.PaymentMethods}}'),
    ],
    policy: null,
    sample: {
      ...AMARA,
      'Card.Label': 'Mastercard •••• 5454',
      'Url.PaymentMethods': 'https://fedev.rentyourride.ca/profile/payments',
    },
  },
  {
    name: 'LicenseApproved',
    audience: 'any',
    subject: 'We Approved Your Licence! ✅',
    preheader: 'You can book rides now.',
    title: { image: 'LicenceApproved', alt: 'Your Licence Is Approved!' },
    body: [
      text('Hi {{User.FirstName}}, your driver’s licence is verified. You’re ready to book.'),
      button('Find a ride', '{{Url.FindARide}}'),
    ],
    policy: null,
    sample: { ...AMARA, 'Url.FindARide': 'https://fedev.rentyourride.ca/find-your-car' },
  },
  {
    name: 'LicenseDenied',
    audience: 'any',
    subject: 'We Couldn’t Verify Your Licence',
    preheader: 'Here’s how to fix it.',
    title: { image: 'LicenceDenied', alt: 'We Couldn’t Verify Your Licence' },
    body: [
      text('Hi {{User.FirstName}}, we couldn’t verify the licence you added.'),
      callout(
        'warn',
        'Common fixes: make sure the photo is sharp and not cut off, the licence isn’t expired, and the name matches your account.',
      ),
      buttonPair(['Try again', '{{Url.VerifyLicence}}'], ['Contact support', '{{Url.Contact}}']),
    ],
    policy: null,
    sample: {
      ...AMARA,
      'Url.VerifyLicence': 'https://fedev.rentyourride.ca/verify-licence',
    },
  },
];
