let forced = false;
const listeners = new Set();

export function qaForceOffline() {
  return forced;
}

export function setQaForceOffline(next) {
  forced = Boolean(next);
  listeners.forEach((fn) => fn(forced));
}

export function subscribeQaForceOffline(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
