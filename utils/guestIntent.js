/**
 * In-memory record of what a guest was trying to do.
 * It is cleared on close, sign-out, or once sign-up / log in finishes.
 * It does not survive restarting the app.
 */

const TITLES = {
  book: 'Create an account to book',
  save: 'Create an account to save rides',
  message: 'Create an account to message hosts',
  list: 'Create an account to list your ride',
  account: 'Create an account',
};

let intent = null;
const listeners = new Set();

function publish() {
  listeners.forEach((fn) => fn(intent));
}

export function guestSheetTitle(reason) {
  return TITLES[reason] || TITLES.account;
}

export function peekGuestIntent() {
  return intent;
}

export function setGuestIntent(next) {
  intent = next;
  publish();
}

export function clearGuestIntent() {
  if (!intent) return;
  intent = null;
  publish();
}

export function consumeGuestIntent() {
  const current = intent;
  intent = null;
  publish();
  return current;
}

export function subscribeGuestIntent(listener) {
  listeners.add(listener);
  listener(intent);
  return () => listeners.delete(listener);
}

/** Open the create-account sheet. `extra` is replayed after sign-up or log in. */
export function askForAccount(reason, extra = {}) {
  setGuestIntent({ reason, ...extra });
}
