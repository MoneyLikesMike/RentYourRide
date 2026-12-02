/**
 * Dev-only preview of the identity gate.
 * Release builds ignore this and always use the real check.
 * `skip` is the existing simulator behaviour (treat the person as verified).
 */

const MODES = ['skip', 'unverified', 'pending'];

let mode = 'skip';
const listeners = new Set();

export function getDevVerificationMode() {
  // Release builds never preview a skipped or pending licence.
  if (typeof __DEV__ === 'undefined' || !__DEV__) return 'live';
  return mode;
}

export function setDevVerificationMode(next) {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  if (!MODES.includes(next)) return;
  mode = next;
  listeners.forEach((fn) => fn(mode));
}

export function subscribeDevVerificationMode(listener) {
  listeners.add(listener);
  listener(mode);
  return () => listeners.delete(listener);
}
