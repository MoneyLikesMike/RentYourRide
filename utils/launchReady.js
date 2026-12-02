/**
 * The first screen (Home, Welcome, or phone verification) calls this once it
 * has laid out, so the launch splash can exit onto a drawn screen.
 */
let ready = false;
const listeners = new Set();

export function markFirstScreenReady() {
  if (ready) return;
  ready = true;
  listeners.forEach((listener) => listener());
}

export function subscribeFirstScreenReady(listener) {
  if (ready) listener();
  listeners.add(listener);
  return () => listeners.delete(listener);
}
