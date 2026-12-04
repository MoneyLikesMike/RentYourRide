import libPhoneNumber from 'google-libphonenumber';

const { PhoneNumberUtil, PhoneNumberFormat, AsYouTypeFormatter } = libPhoneNumber;
const phoneUtil = PhoneNumberUtil.getInstance();

export function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

/** ISO 3166-1 alpha-2 → flag emoji, e.g. "CA" → 🇨🇦 */
export function countryCodeToEmoji(countryCode) {
  const code = String(countryCode || '').toUpperCase();
  if (code.length !== 2) return '';
  return String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)));
}

export function formatNationalPhone(value, countryCode = 'CA') {
  const digits = digitsOnly(value);
  if (!digits) return '';
  if (countryCode === 'CA' || countryCode === 'US') {
    const d = digits.slice(0, 10);
    if (d.length <= 3) return d.length ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
    return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  }
  try {
    const formatter = new AsYouTypeFormatter(countryCode);
    let out = '';
    for (const ch of digits) out = formatter.inputDigit(ch);
    return out;
  } catch (_) {
    return digits;
  }
}

export function placeholderForCountry(countryCode = 'CA') {
  if (countryCode === 'CA' || countryCode === 'US') return '(613) 555-0137';
  return 'Phone number';
}

export function isValidNationalPhone(value, countryCode = 'CA') {
  const digits = digitsOnly(value);
  if (!digits) return false;
  try {
    const parsed = phoneUtil.parse(digits, countryCode);
    return phoneUtil.isValidNumber(parsed);
  } catch (_) {
    return false;
  }
}

export function toE164(value, countryCode = 'CA', callingCode = '') {
  const digits = digitsOnly(value);
  if (!digits) return '';
  try {
    const parsed = phoneUtil.parse(digits, countryCode);
    if (phoneUtil.isValidNumber(parsed)) {
      return phoneUtil.format(parsed, PhoneNumberFormat.E164);
    }
  } catch (_) {
    /* fall through */
  }
  if (callingCode) return `+${callingCode}${digits}`;
  return digits;
}

/** Display as (204) 555-1503 — never raw +12045551503. */
export function formatPhoneForDisplay(e164, countryCode = 'CA') {
  if (!e164) return '';
  try {
    const parsed = phoneUtil.parse(String(e164), countryCode);
    return phoneUtil.format(parsed, PhoneNumberFormat.NATIONAL);
  } catch (_) {
    const digits = digitsOnly(e164);
    if (digits.length === 11 && digits.startsWith('1')) {
      return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
    }
    if (digits.length === 10) {
      return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
    }
    return String(e164);
  }
}
