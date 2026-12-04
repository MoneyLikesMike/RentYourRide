import { getApiBaseUrl } from '../constants/api';

export const QA_ACCOUNTS = [
  { email: 'qa-fresh@rentyourride.ca', label: 'Fresh guest', detail: 'Empty account, phone verified' },
  { email: 'qa-guest@rentyourride.ca', label: 'Guest', detail: 'Cards, credit, and trips' },
  { email: 'qa-host-new@rentyourride.ca', label: 'New host', detail: 'No rides yet' },
  { email: 'qa-host+s3@rentyourride.ca', label: 'Section Host', detail: 'Host of the QA trips' },
];

/** Development builds pointed at bedev only. Release and TestFlight never enable this. */
export function qaToolsEnabled() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return false;
  return getApiBaseUrl().replace(/\/$/, '') === 'https://bedev.rentyourride.ca';
}
