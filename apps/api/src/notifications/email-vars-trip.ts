import { formatZonedClock, formatZonedWeekdayDate } from '../bookings/booking-time';
import { formatPaymentMethodLabel } from '../payments/wallet-labels';
import { POLICY_COPY, RENTAL_POLICY } from '../policy/rental-policy.generated';
import {
  BookingNotificationContext,
  extensionPaymentDetails,
  guestBreakdownVars,
  hostBreakdownVars,
} from './booking-context';
import { siteLinks, tripLink } from './email-links';
import { TemplateName } from './template-names';
import { TemplateVariablesBuilder, type PinpointSubstitutions } from './template-variables.builder';

/**
 * Trip and extension emails. Old Pinpoint names stay (a superset); the redesigned layout reads the new ones.
 * Amounts come from the same pricing the charge and extension code already saved. Empty string hides a row.
 */

/** Same window as BookingsService.requestAfterTripHelp (`chargedAt` + 48 hours). */
export const AFTER_TRIP_HELP_HOURS = 48;
/** Same gap as collectAfterTripCharge / the late-cancel retry (`nextRetryAt` = now + 24 hours). */
export const CARD_RETRY_HOURS = 24;

const CHARGE_SLOTS = {
  extra_km: 'Km',
  fuel: 'Fuel',
  cleaning: 'Cleaning',
  smoking: 'Smoking',
  late: 'Late',
  improper_return: 'Improper',
} as const;

export type AfterTripChargeItem = {
  type?: string;
  label?: string;
  detail?: string;
  guestCents?: number;
};

export type AfterTripChargeRecord = {
  items?: AfterTripChargeItem[];
  guestCents?: number;
  tripFeeCents?: number;
  processingCents?: number;
  nextRetryAt?: number | null;
};

export type ExtensionMail = {
  previousEndMs: number | string;
  newEndMs: number | string;
  pricing?: Record<string, unknown> | null;
  guestMessage?: string | null;
};

function moneyCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function dollarsBlank(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '';
  return `$${n.toFixed(2)}`;
}

/** Last 4 only. A missing card, or the '0000' snapshot placeholder, is ''. */
export function paymentCardLabel(pm: Record<string, unknown> | null | undefined): string {
  if (!pm || typeof pm !== 'object') return '';
  const last4 = String(pm.last4 ?? '').replace(/\D/g, '').slice(-4);
  if (!last4 || last4 === '0000') return '';
  const label = formatPaymentMethodLabel({
    brand: typeof pm.brand === 'string' ? pm.brand : null,
    last4,
    walletType: typeof pm.walletType === 'string' ? pm.walletType : null,
  });
  return label === '—' ? '' : label;
}

function lifeOf(ctx: BookingNotificationContext): Record<string, unknown> {
  return (ctx.booking.lifecycle ?? {}) as Record<string, unknown>;
}

function checkInPhotoLabel(ctx: BookingNotificationContext): string {
  const life = lifeOf(ctx);
  const guest = Array.isArray(life.guestCheckInPhotos) ? life.guestCheckInPhotos.length : 0;
  const host = Array.isArray(life.hostCheckInPhotos) ? life.hostCheckInPhotos.length : 0;
  const readings = life.guestCheckInReadings as { photoCount?: number } | undefined;
  const n = guest || host || Math.max(0, Math.round(Number(readings?.photoCount) || 0));
  if (!n) return '';
  return `${n} photo${n === 1 ? '' : 's'}`;
}

function returnedLabel(ctx: BookingNotificationContext): string {
  const life = lifeOf(ctx);
  const readings = life.guestReturnReadings as { at?: number } | undefined;
  const ms = Number(life.guestCheckedOutAt) || Number(readings?.at) || 0;
  if (!ms) return '';
  return `${formatZonedWeekdayDate(ms, ctx.tz)} · ${formatZonedClock(ms, ctx.tz)}`;
}

function directionsUrl(address: string): string {
  const where = address.trim();
  return where ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}` : '';
}

/** Old booking vars, then the redesigned ones. Later keys win, so call this before an extension price overlay. */
function withTrip(
  ctx: BookingNotificationContext,
  audience: 'guest' | 'host',
  webOrigin: string,
  old: PinpointSubstitutions,
): TemplateVariablesBuilder {
  const parts = ctx.returnNoticeParts(RENTAL_POLICY.graceMinutes);
  const id = String(ctx.booking.id ?? '');
  const v2 = ctx.v2Vars(audience, { webOrigin, showAddress: true });
  const card = paymentCardLabel(ctx.booking.selectedPaymentMethod as Record<string, unknown> | null);
  const pickupDirections = directionsUrl(String(ctx.booking.pickupAddress ?? ''));
  return new TemplateVariablesBuilder()
    .init()
    .mergeWith(old)
    .mergeWith(v2)
    .setVariable('Booking.PickupWhen', (v2['Booking.PickupLabel']?.[0] ?? '').replace(' · ', ' at '))
    .setVariable('Booking.ReturnWhen', (v2['Booking.ReturnLabel']?.[0] ?? '').replace(' · ', ' at '))
    .setVariable('Booking.ReturnClock', parts.returnTime)
    .setVariable('Booking.ReturnSpot', parts.returnSpot)
    .setVariable('Url.PickupDirections', pickupDirections || tripLink(webOrigin, id))
    .setVariable('Url.ReturnDirections', parts.directionsUrl || tripLink(webOrigin, id))
    .setVariable('Url.TripPhotos', tripLink(webOrigin, id, 'photos'))
    .setVariable('Url.TripInspection', tripLink(webOrigin, id, 'inspection'))
    .setVariable('Url.FindARide', siteLinks.findARide(webOrigin))
    .setVariable('Url.PaymentMethods', siteLinks.paymentMethods(webOrigin))
    .setVariable('Policy.LateExtensionAgreement', POLICY_COPY.lateExtensionAgreement)
    .setVariable('Policy.ChargeWindow', POLICY_COPY.chargeWindowLabel)
    .setVariable('Policy.GraceLabel', POLICY_COPY.graceAdjective)
    .setVariable('Policy.HelpWindow', `${AFTER_TRIP_HELP_HOURS} hours`)
    .setVariable('CheckIn.PhotoLabel', checkInPhotoLabel(ctx))
    .setVariable('Booking.ReturnedLabel', returnedLabel(ctx))
    .setVariable('Payment.CardLabel', card)
    .setVariable('Payment.CardPhrase', card || 'card');
}

export function tripBeginningGuestEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return withTrip(ctx, 'guest', webOrigin, ctx.tripReminderGuestVars()).build();
}

export function tripBeginningHostEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return withTrip(ctx, 'host', webOrigin, ctx.tripReminderHostVars()).build();
}

export function checkedInGuestEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return withTrip(ctx, 'guest', webOrigin, ctx.checkInGuestVars()).build();
}

export function checkedInHostEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return withTrip(ctx, 'host', webOrigin, ctx.checkInHostVars()).build();
}

export function tripEndingGuestEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return withTrip(ctx, 'guest', webOrigin, ctx.tripEndingGuestVars()).build();
}

export function tripEndingHostEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return withTrip(ctx, 'host', webOrigin, ctx.tripEndingHostVars()).build();
}

export function checkedOutGuestEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return withTrip(ctx, 'guest', webOrigin, ctx.baseBookingVars()).build();
}

export function checkedOutHostEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return withTrip(ctx, 'host', webOrigin, ctx.checkOutHostVars()).build();
}

/** A real after-trip quote (line items the host sent). Late-cancellation reuses the same notifier and has none. */
export function isItemisedAfterTripCharge(record: unknown): record is AfterTripChargeRecord {
  const items = (record as AfterTripChargeRecord | null)?.items;
  return Array.isArray(items) && items.some((item) => Math.round(Number(item?.guestCents) || 0) > 0);
}

/**
 * The redesigned template when branded emails are on and this send is an itemised after-trip charge.
 * Null keeps today's plain-text email (flag off, or a late-cancellation charge with no items).
 */
export function afterTripEmailTemplate(
  branded: boolean,
  record: unknown,
  declined: boolean,
): TemplateName | null {
  if (!branded || !isItemisedAfterTripCharge(record)) return null;
  return declined ? TemplateName.UpdateYourCardGuest : TemplateName.AfterTripChargesGuest;
}

function blankChargeSlots(builder: TemplateVariablesBuilder): void {
  for (const slot of Object.values(CHARGE_SLOTS)) {
    builder.setVariable(`Charge.${slot}Label`, '').setVariable(`Charge.${slot}Amount`, '');
  }
}

export function afterTripChargeEmailVars(
  ctx: BookingNotificationContext,
  webOrigin: string,
  input: { guestCents: number; declined: boolean; record: AfterTripChargeRecord | null | undefined },
): PinpointSubstitutions {
  const record = input.record ?? {};
  const builder = withTrip(ctx, 'guest', webOrigin, ctx.baseBookingVars());
  blankChargeSlots(builder);
  for (const item of record.items ?? []) {
    const slot = CHARGE_SLOTS[item.type as keyof typeof CHARGE_SLOTS];
    const cents = Math.round(Number(item.guestCents) || 0);
    if (!slot || cents <= 0) continue;
    const label = String(item.label || '').trim() || item.type || 'Charge';
    const detail = String(item.detail || '').trim();
    builder
      .setVariable(`Charge.${slot}Label`, detail ? `${label} (${detail})` : label)
      .setVariable(`Charge.${slot}Amount`, moneyCents(cents));
  }
  const tripFee = Math.round(Number(record.tripFeeCents) || 0);
  const processing = Math.round(Number(record.processingCents) || 0);
  const totalCents = Math.round(Number(input.guestCents) || Number(record.guestCents) || 0);
  const total = moneyCents(totalCents);
  const card = paymentCardLabel(ctx.booking.selectedPaymentMethod as Record<string, unknown> | null);
  const willRetry = input.declined && Number(record.nextRetryAt) > 0;
  builder
    .setVariable('Charge.TripFee', tripFee > 0 ? moneyCents(tripFee) : '')
    .setVariable('Charge.Processing', processing > 0 ? moneyCents(processing) : '')
    .setVariable('Charge.Total', total)
    .setVariable('Charge.TotalLabel', card ? `Charged to ${card}` : 'Total')
    .setVariable('Charge.HelpWindow', `${AFTER_TRIP_HELP_HOURS} hours`)
    .setVariable(
      'Charge.RetryCallout',
      willRetry
        ? `We’ll try again in ${CARD_RETRY_HOURS} hours. Add or update a card now so it goes through.`
        : 'Add or update a card now so we can take this payment.',
    )
    .setVariable(
      'Charge.DeclinedPreheader',
      willRetry
        ? `We couldn’t charge ${total}. We’ll try again in ${CARD_RETRY_HOURS} hours.`
        : `We couldn’t charge ${total}. Please update your card.`,
    );
  return builder.build();
}

function shortWhen(ctx: BookingNotificationContext, ms: number): string {
  return `${formatZonedWeekdayDate(ms, ctx.tz)} · ${formatZonedClock(ms, ctx.tz)}`;
}

function sentenceWhen(ctx: BookingNotificationContext, ms: number): string {
  return `${formatZonedWeekdayDate(ms, ctx.tz)} at ${formatZonedClock(ms, ctx.tz)}`;
}

function extensionDates(ctx: BookingNotificationContext, ext: ExtensionMail) {
  const previous = Number(ext.previousEndMs);
  const next = Number(ext.newEndMs);
  return {
    previous,
    next,
    startLabel: ctx.dateTimeLabel(previous),
    endLabel: ctx.dateTimeLabel(next),
    currentShort: shortWhen(ctx, previous),
    newShort: shortWhen(ctx, next),
    original: sentenceWhen(ctx, previous),
    newSentence: sentenceWhen(ctx, next),
  };
}

function applyExtensionPrices(
  builder: TemplateVariablesBuilder,
  ctx: BookingNotificationContext,
  ext: ExtensionMail,
  audience: 'guest' | 'host',
  charged: boolean,
): void {
  const pricing = (ext.pricing ?? {}) as Record<string, unknown>;
  const days = Math.max(0, Math.round(Number(pricing.tripDays) || 0));
  const breakdown = audience === 'host' ? hostBreakdownVars(pricing, days) : guestBreakdownVars(pricing, days);
  const card = paymentCardLabel(ctx.booking.selectedPaymentMethod as Record<string, unknown> | null);
  const dates = extensionDates(ctx, ext);
  const hostName = ctx.host.firstName || 'Your host';
  const late = Boolean(pricing.lateExtensionApplies);
  builder
    .mergeWith(breakdown)
    .setVariable('Extension.StartDate', dates.startLabel)
    .setVariable('Extension.EndDate', dates.endLabel)
    .setVariable('Extension.CurrentReturnLabel', dates.currentShort)
    .setVariable('Extension.NewReturnLabel', dates.newShort)
    .setVariable('Extension.OriginalReturn', dates.original)
    .setVariable('Extension.NewReturn', dates.newSentence)
    .setVariable('Extension.LateFee', dollarsBlank(pricing.lateExtensionFee))
    .setVariable('Extension.LateProcessing', dollarsBlank(pricing.lateExtensionProcessing))
    .setVariable('Extension.TotalLabel', charged && card ? `Charged to ${card}` : 'Total')
    .setVariable(
      'Extension.GuestPreheader',
      late
        ? `${hostName} can still reply. You’re only charged if they accept.`
        : `${hostName} has until your return time to reply.`,
    )
    .setVariable(
      'Extension.HostPreheader',
      days === 1
        ? `One more day: until ${dates.newSentence}.`
        : days > 1
          ? `${days} more days: until ${dates.newSentence}.`
          : `Until ${dates.newSentence}.`,
    );
}

export function extensionCreatedGuestEmailVars(
  ctx: BookingNotificationContext,
  ext: ExtensionMail,
  webOrigin: string,
): PinpointSubstitutions {
  const dates = extensionDates(ctx, ext);
  const old = new TemplateVariablesBuilder()
    .init()
    .setVariable('Renter.FirstName', ctx.guest.firstName ?? '')
    .setVariable('Vehicle.Model', ctx.baseBookingVars()['Vehicle.Model']?.[0] ?? '')
    .setVariable('Vehicle.CoverImage', ctx.baseBookingVars()['Vehicle.CoverImage']?.[0] ?? '')
    .setVariable('Extension.StartDate', dates.startLabel)
    .setVariable('Extension.EndDate', dates.endLabel)
    .build();
  const builder = withTrip(ctx, 'guest', webOrigin, old);
  applyExtensionPrices(builder, ctx, ext, 'guest', false);
  return builder.build();
}

export function extensionCreatedHostEmailVars(
  ctx: BookingNotificationContext,
  ext: ExtensionMail,
  webOrigin: string,
): PinpointSubstitutions {
  const guest = extensionCreatedGuestEmailVars(ctx, ext, webOrigin);
  const pricing = (ext.pricing ?? {}) as Record<string, unknown>;
  const old = new TemplateVariablesBuilder()
    .init()
    .mergeWith(guest)
    .setVariable('Renter.Avatar', ctx.guest.avatarUrl ?? '')
    .setVariable('Renter.RequestMessage', ext.guestMessage ?? '')
    .setVariable('Host.FirstName', ctx.host.firstName ?? '')
    .setVariable('Extension.PaymentDetails', extensionPaymentDetails(pricing))
    .mergeWith(hostBreakdownVars(pricing, Math.round(Number(pricing.tripDays) || 0)))
    .build();
  const builder = withTrip(ctx, 'host', webOrigin, old);
  applyExtensionPrices(builder, ctx, ext, 'host', false);
  return builder.build();
}

export function extensionApprovedGuestEmailVars(
  ctx: BookingNotificationContext,
  ext: ExtensionMail,
  webOrigin: string,
  opts: { instant?: boolean } = {},
): PinpointSubstitutions {
  const dates = extensionDates(ctx, ext);
  const old = new TemplateVariablesBuilder()
    .init()
    .setVariable('Renter.FirstName', ctx.guest.firstName ?? '')
    .setVariable('Host.FirstName', ctx.host.firstName ?? '')
    .setVariable('Vehicle.Model', ctx.baseBookingVars()['Vehicle.Model']?.[0] ?? '')
    .setVariable('Vehicle.CoverImage', ctx.baseBookingVars()['Vehicle.CoverImage']?.[0] ?? '')
    .setVariable('Extension.StartDate', dates.startLabel)
    .setVariable('Extension.EndDate', dates.endLabel)
    .build();
  const builder = withTrip(ctx, 'guest', webOrigin, old);
  applyExtensionPrices(builder, ctx, ext, 'guest', true);
  // An Instant Book ride is extended on the spot: nobody confirmed it, so the email must not say they did.
  const host = ctx.host.firstName || 'Your host';
  builder
    .setVariable('Extension.GuestSubject', opts.instant ? 'Your Trip Is Extended ✅' : `${host} Confirmed Your Extension ✅`)
    .setVariable(
      'Extension.GuestIntro',
      opts.instant ? 'your trip is extended. Enjoy the extra time!' : `${host} accepted. Enjoy the extra time!`,
    );
  return builder.build();
}

export function extensionApprovedHostEmailVars(
  ctx: BookingNotificationContext,
  ext: ExtensionMail,
  webOrigin: string,
  opts: { instant?: boolean } = {},
): PinpointSubstitutions {
  const dates = extensionDates(ctx, ext);
  const old = new TemplateVariablesBuilder()
    .init()
    .setVariable('Renter.FirstName', ctx.guest.firstName ?? '')
    .setVariable('Host.FirstName', ctx.host.firstName ?? '')
    .setVariable('Vehicle.Model', ctx.baseBookingVars()['Vehicle.Model']?.[0] ?? '')
    .setVariable('Vehicle.CoverImage', ctx.baseBookingVars()['Vehicle.CoverImage']?.[0] ?? '')
    .setVariable('Extension.StartDate', dates.startLabel)
    .setVariable('Extension.EndDate', dates.endLabel)
    .build();
  const builder = withTrip(ctx, 'host', webOrigin, old);
  applyExtensionPrices(builder, ctx, ext, 'host', true);
  const guest = ctx.guest.firstName || 'Your guest';
  builder
    .setVariable('Extension.HostSubject', opts.instant ? `${guest} Extended Their Trip ✅` : 'You Confirmed A Trip Extension ✅')
    .setVariable(
      'Extension.HostIntro',
      opts.instant
        ? `${guest} extended their trip. Your calendar is updated.`
        : `you accepted ${guest}’s extension. Your calendar is updated.`,
    );
  return builder.build();
}

export function extensionDeniedGuestEmailVars(
  ctx: BookingNotificationContext,
  ext: ExtensionMail,
  webOrigin: string,
): PinpointSubstitutions {
  const builder = withTrip(ctx, 'guest', webOrigin, ctx.baseBookingVars());
  applyExtensionPrices(builder, ctx, ext, 'guest', false);
  return builder.build();
}

export function extensionDeniedHostEmailVars(
  ctx: BookingNotificationContext,
  ext: ExtensionMail,
  webOrigin: string,
): PinpointSubstitutions {
  const builder = withTrip(ctx, 'host', webOrigin, ctx.createRequestHostVars());
  applyExtensionPrices(builder, ctx, ext, 'host', false);
  return builder.build();
}

export type TripsMergedMail = {
  /** When the combined trip ends now. */
  newEndMs: number;
  /** What the guest was charged for the days between the two trips (0 for none). */
  gapCents: number;
  gapDays: number;
  /** The folded trip's own payment (it now counts toward the trip that kept going), and its number. */
  movedCents: number;
  movedTripNumber: string;
  /** The host's extra earnings from the gap days, after the service fee (0 for none). */
  hostEarnMoreCents: number;
};

/** Variables for TripsCombinedGuest / TripsCombinedHost. `ctx` is the trip that kept going (the earlier one). */
export function tripsMergedEmailVars(
  ctx: BookingNotificationContext,
  audience: 'guest' | 'host',
  merge: TripsMergedMail,
  webOrigin: string,
): PinpointSubstitutions {
  const startMs = Number((ctx.booking.bookingDates as { start?: number } | null)?.start) || 0;
  const card = paymentCardLabel(ctx.booking.selectedPaymentMethod as Record<string, unknown> | null);
  const gap = merge.gapCents > 0;
  const old = ctx.baseBookingVars();
  return withTrip(ctx, audience, webOrigin, old)
    .setVariable('Merge.PickupLabel', startMs ? shortWhen(ctx, startMs) : '')
    .setVariable('Merge.NewReturnLabel', shortWhen(ctx, merge.newEndMs))
    .setVariable('Merge.NewReturn', sentenceWhen(ctx, merge.newEndMs))
    .setVariable('Merge.ExtraChargeLabel', gap ? moneyCents(merge.gapCents) : 'None')
    .setVariable(
      'Merge.ChargeLine',
      gap
        ? `Extra charge: ${moneyCents(merge.gapCents)} for the gap${card ? `, charged to ${card}` : ''}.`
        : 'No extra charge.',
    )
    .setVariable(
      'Merge.PaymentMovedLine',
      merge.movedTripNumber
        ? merge.movedCents > 0
          ? `Your ${moneyCents(merge.movedCents)} payment for ${merge.movedTripNumber} now counts toward this trip.`
          : `Your payment for ${merge.movedTripNumber} now counts toward this trip.`
        : '',
    )
    .setVariable('Merge.HostEarnLabel', merge.hostEarnMoreCents > 0 ? `${moneyCents(merge.hostEarnMoreCents)} more` : 'No change')
    .build();
}
