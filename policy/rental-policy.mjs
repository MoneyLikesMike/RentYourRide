/**
 * Single source of truth for the rental policy: late returns, late extensions, auto-extend, reminders and the
 * Terms version. Edit the numbers and sentences HERE, then run `npm run policy:sync`.
 *
 * `scripts/sync-policy.mjs` writes this into the API, the app and the website, so every screen, policy page,
 * email and help article reads the same amounts. `npm test` fails if the generated copies are out of date.
 */

export const POLICY = {
  /** Returns and extensions within this long after the return time don't incur late fees. */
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
    /** The host's window for after-trip charges. Nothing is charged automatically when it closes. */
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
    /** The new Terms (Apple Pay and wallets, late extension fee, auto-extend, host-sent late return fees). */
    version: '2026-12-14',
    lastUpdated: 'December 14, 2026',
    /**
     * Production release day: no waiting period. Bookings made on or after this date follow the new rules;
     * earlier bookings keep the old ones. The value below is a PLACEHOLDER until release.
     * Set it with `node scripts/set-effective-date.mjs YYYY-MM-DD` and deploy the API with the same value in
     * RENTAL_POLICY_EFFECTIVE_AT.
     */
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

  /**
   * "We've updated our Terms" notice (in-app message and email), one source for the wording.
   * Each item is a full sentence ending in a full stop, so it reads the same as a bullet in the email and
   * inside the in-app summary.
   */
  const termsUpdateItems = [
    'Return reminders and a late notice.',
    'A late extension fee when a trip is extended after the return time (always shown before confirming).',
    'Booking the same ride again while you still have it now extends your trip.',
    'Hosts can add a late return fee after a trip.',
    'Apple Pay and Google Pay are supported.',
  ];
  const termsUpdateIntro = "We've updated our Terms of Service.";
  const termsUpdateEffective = `These changes apply to bookings made on or after ${p.terms.effectiveLabel}.`;
  const termsUpdateSummary = `${termsUpdateIntro} What's new: ${termsUpdateItems.join(' ')} ${termsUpdateEffective}`;

  return {
    graceMinutes: p.graceMinutes,
    graceLabel: graceMins,
    /** For "the 30-minute grace period" (hyphenated before a noun). */
    graceAdjective: grace,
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

    /** Guest voice: how a late return fee is charged. The host decides; nothing is automatic. */
    lateReturnHostCharges:
      `The host may add a late return fee after the trip, as an after-trip charge to your saved payment method.`,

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
      + `The extension runs from your current return time to the new return time at the normal extension price, rounded up to whole days. `
      + `You'll see the dates and price and confirm before anything is charged. If your return time has already passed, the late extension fee also applies.`,

    paymentMethodsRule:
      `Charges are made to your saved payment method (a card, Apple Pay or Google Pay), even when you're not using the app at the time.`,

    /** Extension screen, only after the grace period. */
    lateExtensionLine: `Late extension fee ${lateExtFee} + ${lateExtProcessing} processing`,
    lateExtensionNote:
      `Your return time has passed, so this extension is priced from the original return time and includes a ${lateExtFee} late extension fee (to your host) `
      + `plus ${lateExtProcessing} processing.`,

    /** Host voice, under the late-return row on the return inspection. */
    lateChargeHostNote:
      `Pre-filled and ticked for you. It's only charged if you send it. Close with no charges, or do nothing for ${chargeWindow}, and nothing is charged.`,

    reminder2h: 'Your trip ends in 2 hours. Need more time? Extend it in the app.',
    reminder30m: 'Your trip ends in 30 minutes. Need more time? Extend it before the return time to avoid late fees.',
    lateNoticeGuest:
      `Your return time has passed and the ${grace} grace period has ended. Return the ride now or extend your trip. `
      + `Late fees may apply.`,
    lateNoticeHost: `The guest hasn't returned the ride and the ${grace} grace period has ended. You can add a late return fee when you close the trip. Message them, or contact us if you can't reach them.`,
    lateFollowUpGuest: `You're now over ${hoursMinutes(p.reminders.lateFollowUpAfterMinutes)} late. A full day now applies. Return the ride or extend your trip.`,

    termsUpdateIntro,
    termsUpdateItems,
    termsUpdateEffective,
    termsUpdateSummary,

    // ---- Formal wording for the Terms of Service only (Guest, Host, vehicle). ----
    termsGraceNote: `A ${grace} grace period applies after the return time.`,
    termsLateReturnRule:
      `Returning the vehicle late is not permitted without the Host's approval. After a ${grace} grace period, `
      + `a return ${half} late is charged half of the trip's average daily rate. A return ${full} or more late is charged the `
      + `full average daily rate, and each further day is another full day. The Guest also pays the ${tripFee} trip fee, `
      + `a ${inconvenience} inconvenience fee that goes to the Host, and a ${processing} processing fee.`,
    termsLateReturnCharges:
      `The Host may charge late return fees after the trip as an after-trip charge, to the Guest's saved Payment Method. `
      + `The charge is pre-filled for the Host when the Host closes the trip and is made only if the Host sends it. `
      + `If the Host closes the trip with no charges, or takes no action within ${chargeWindow}, nothing is charged for the late return. `
      + `The late return fees in Section 8.7 and the late extension fee in Section 8.8 are never charged together for the same hours.`,
    termsLateExtensionRule:
      `If the Guest extends after the return time and the ${grace} grace period has passed while the Guest still has the vehicle, `
      + `the extension is priced from the original return time at the normal extension price, plus a ${lateExtFee} late extension fee `
      + `that goes to the Host and a ${lateExtProcessing} processing fee on that fee. The Guest is never charged a late return fee and a late `
      + `extension fee for the same hours.`,
    termsAutoExtendRule:
      `If the Guest books the same vehicle again for dates that start within ${window} after the trip ends (or overlap it) `
      + `and the Guest has not returned the vehicle, RYR adds the new dates to the current trip as an extension instead of creating a second Booking. `
      + `The extension runs from the current return time to the new return time at the normal extension price, rounded up to whole days. `
      + `The Guest sees the dates and price and confirms before anything is charged. If the return time has already passed, the late extension fee in Section 8.8 also applies.`,
    termsPaymentMethodsRule:
      `Charges are made to the Guest's saved Payment Method (a card, Apple Pay or Google Pay), even when the Guest is not using the app at the time.`,
  };
}

export const COPY = buildCopy();
