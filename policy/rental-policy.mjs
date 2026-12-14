/**
 * Single source of truth for the rental policy: late returns, late extensions, auto-extend, automatic charges,
 * reminders and the Terms version. Edit the numbers and sentences HERE, then run `npm run policy:sync`.
 *
 * `scripts/sync-policy.mjs` writes this into the API, the app and the website, so every screen, policy page,
 * email and help article reads the same amounts. `npm test` fails if the generated copies are out of date.
 */

export const POLICY = {
  /** Returns and extensions within this long after the return time are free. */
  graceMinutes: 30,

  lateReturn: {
    /** 30 min to 1 h 59: half the trip's average daily rate. */
    halfDayFromMinutes: 30,
    /** 2 h or more: a full day; every further started day is another full day. */
    fullDayFromMinutes: 120,
    /** Goes to the host. */
    inconvenienceCents: 2000,
    tripFeeRate: 0.1,
    processingRate: 0.1,
    processingMinCents: 100,
  },

  lateExtension: {
    /** Goes to the host. */
    feeCents: 2000,
    processingRate: 0.1,
    processingMinCents: 100,
  },

  /** A new booking that starts this long after the trip's end (or earlier) becomes an extension. */
  autoExtendWindowHours: 24,

  afterTrip: {
    /** The host's window for after-trip charges, and when the late-return charge is made automatically. */
    windowHours: 24,
  },

  reminders: {
    /** Before the return time, with an Extend button. */
    beforeReturnMinutes: [120, 30],
    /** After the return time, when the late notice goes to the guest and the host. */
    lateNoticeAfterMinutes: 30,
    /** The follow-up after the late notice. */
    lateFollowUpAfterMinutes: 120,
  },

  terms: {
    /** Version a booking records at checkout while the old terms still apply. */
    previousVersion: '2026-12-07',
    /** The new Terms (Apple Pay and wallets, late extension fee, auto-extend, automatic late charges). */
    version: '2026-12-14',
    lastUpdated: 'December 14, 2026',
    /** Bookings made on or after this date follow the new rules; earlier bookings keep the old ones. */
    effectiveDate: '2026-12-28',
    effectiveLabel: 'December 28, 2026',
  },
};

const dollars = (cents) => `$${(cents / 100).toFixed(2)}`;
const pct = (rate) => `${Math.round(rate * 100)}%`;

function hoursMinutes(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const hours = h ? `${h} hour${h === 1 ? '' : 's'}` : '';
  const minutes = m ? `${m} minute${m === 1 ? '' : 's'}` : '';
  return [hours, minutes].filter(Boolean).join(' ');
}

export function buildCopy(p = POLICY) {
  const grace = `${p.graceMinutes}-minute`;
  const graceMins = `${p.graceMinutes} minutes`;
  const half = `${p.lateReturn.halfDayFromMinutes} minutes to ${hoursMinutes(p.lateReturn.fullDayFromMinutes - 1)}`;
  const full = hoursMinutes(p.lateReturn.fullDayFromMinutes);
  const inconvenience = dollars(p.lateReturn.inconvenienceCents);
  const lateExtFee = dollars(p.lateExtension.feeCents);
  const processing = pct(p.lateReturn.processingRate);
  const tripFee = pct(p.lateReturn.tripFeeRate);
  const lateExtProcessing = pct(p.lateExtension.processingRate);
  const window = `${p.autoExtendWindowHours} hours`;
  const chargeWindow = `${p.afterTrip.windowHours} hours`;

  return {
    graceMinutes: p.graceMinutes,
    graceLabel: graceMins,
    inconvenienceLabel: inconvenience,
    lateExtensionFeeLabel: lateExtFee,
    processingLabel: processing,
    tripFeeLabel: tripFee,
    autoExtendWindowLabel: window,
    chargeWindowLabel: chargeWindow,
    termsLastUpdated: p.terms.lastUpdated,
    termsEffectiveLabel: p.terms.effectiveLabel,

    /** One line, for the short version and cards. */
    graceShort: `${p.graceMinutes} min grace, then half a day or a full day + fees`,
    graceNote: `You have a ${grace} grace period after the return time.`,

    lateReturnRule:
      `Returning the vehicle late is not permitted without the host's approval. After a ${grace} grace period, `
      + `a return ${half} late is charged half of the trip's average daily rate. A return ${full} or more late is charged the `
      + `full average daily rate, and each further day is another full day. You also pay the ${tripFee} trip fee, `
      + `a ${inconvenience} inconvenience fee that goes to the host, and a ${processing} processing fee.`,

    lateReturnAutomatic:
      `Late-return charges are made automatically to your saved payment method when the host closes the trip, `
      + `or ${chargeWindow} after the return time, unless the host switches the charge off.`,

    lateExtensionRule:
      `If you extend after the return time and the ${grace} grace period has passed while you still have the vehicle, `
      + `the extension is priced from the original return time at the normal extension price, plus a ${lateExtFee} late extension fee `
      + `that goes to the host and a ${lateExtProcessing} processing fee on that fee. You are never charged a late return fee and a late `
      + `extension fee for the same hours.`,

    /** The rental agreement's rule 5 sentence about extending late. */
    lateExtensionAgreement:
      `Extending after the return time has passed adds a late extension fee of ${lateExtFee} plus a processing fee.`,

    autoExtendRule:
      `If you book the same ride again for dates that start within ${window} after your trip ends (or overlap it) `
      + `and you have not returned the vehicle, we add the new dates to your current trip as an extension instead of creating a second booking. `
      + `The extension runs from your current return time to the new return time at the normal extension price, rounded up to whole days.`,

    paymentMethodsRule:
      `Charges are made to your saved payment method, including cards, Apple Pay and Google Pay, `
      + `including when you are not present (off-session).`,

    /** Extension screen, only after the grace period. */
    lateExtensionLine: `Late extension fee ${lateExtFee} + ${lateExtProcessing} processing`,
    lateExtensionNote:
      `Your return time has passed, so this extension is priced from the original return time and includes a ${lateExtFee} late extension fee (to your host) `
      + `plus ${lateExtProcessing} processing.`,

    lateChargeSwitchOff:
      `Charged automatically to the guest's saved payment method when you close the trip, or ${chargeWindow} after the return time, unless you switch it off.`,

    reminder2h: 'Your trip ends in 2 hours. Need more time? Extend it in the app.',
    reminder30m: 'Your trip ends in 30 minutes. Need more time? Extend it before the return time to avoid late fees.',
    lateNoticeGuest:
      `Your return time has passed and the ${grace} grace period has ended. Return the ride now or extend your trip. `
      + `Late fees may apply.`,
    lateNoticeHost: `The guest hasn't returned the ride and the ${grace} grace period has ended. You can message them or wait for the charge to be made automatically.`,
    lateFollowUpGuest: `You're now over ${hoursMinutes(p.reminders.lateFollowUpAfterMinutes)} late. A full day now applies. Return the ride or extend your trip.`,
    lateChargeReceipt: `We charged your saved payment method for the late return of your trip.`,
  };
}

export const COPY = buildCopy();
