import { Alert } from 'react-native';
import * as tokens from './authTokens';

let expired = false;
let listener = null;
const originalAlert = Alert.alert.bind(Alert);

Alert.alert = (...args) => {
  if (expired) return;
  return originalAlert(...args);
};

export function isSessionExpired() {
  return expired;
}

export function subscribeSessionExpired(fn) {
  listener = fn;
  if (expired) fn();
  return () => {
    if (listener === fn) listener = null;
  };
}

/** Clear the saved session once. Later 401s stay quiet. */
export async function expireSessionOnce() {
  if (expired) return;
  expired = true;
  await tokens.clearTokens().catch(() => {});
  listener?.();
}

export function clearSessionExpired() {
  expired = false;
}

export function isSessionExpiredError(err) {
  return err?.body?.code === 'session_expired' || err?.code === 'session_expired';
}
