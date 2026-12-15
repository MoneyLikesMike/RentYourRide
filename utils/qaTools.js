import { getApiBaseUrl } from '../constants/api';

export const QA_ACCOUNTS = [
  { email: 'qa-fresh@rentyourride.ca', label: 'Fresh guest', detail: 'Empty account, phone verified' },
  { email: 'qa-guest@rentyourride.ca', label: 'Guest', detail: 'Cards, credit, and trips' },
  { email: 'qa-host-new@rentyourride.ca', label: 'New host', detail: 'No rides yet' },
  { email: 'qa-host+s3@rentyourride.ca', label: 'Section Host', detail: 'Host of the QA trips' },
  { email: 'qa-demo-jordan@rentyourride.ca', label: 'Demo Jordan', detail: 'Clean demo rides and trips for screenshots' },
];

/**
 * Bedev only. On in Metro (__DEV__), or when EXPO_PUBLIC_QA_TOOLS=true
 * (Apple Pay TestFlight internal builds). Never on production API builds.
 */
export function qaToolsEnabled() {
  if (/^(1|true|yes)$/i.test(String(process.env.EXPO_PUBLIC_HIDE_QA_CHROME || '').trim())) return false; // screenshots
  if (getApiBaseUrl().replace(/\/$/, '') !== 'https://bedev.rentyourride.ca') return false;
  if (typeof __DEV__ !== 'undefined' && __DEV__) return true;
  try {
    const flag = process.env.EXPO_PUBLIC_QA_TOOLS;
    return /^(1|true|yes)$/i.test(String(flag || '').trim());
  } catch (_) {
    return false;
  }
}
