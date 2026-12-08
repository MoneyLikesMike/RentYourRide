const KEY = 'ryr_use_travel_credit_checkout';

/** Default for the checkout “Use travel credit” switch. On until the person turns it off. */
export function getUseTravelCredit(): boolean {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function setUseTravelCredit(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* private mode */
  }
}
