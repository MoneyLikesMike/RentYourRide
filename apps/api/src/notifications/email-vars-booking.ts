import { guestSeesTripAddress } from '../bookings/booking-snapshot-access';
import {
  FREE_CANCEL_LEAD_HOURS,
  type CancelOutcomeKind,
  type CancelRefundPreview,
  type FreeCancelBasis,
} from '../bookings/cancellation-policy';
import { siteLinks } from './email-links';
import { BookingNotificationContext } from './booking-context';
import { moneyLabel } from './trip-push-copy';
import { TemplateVariablesBuilder, type PinpointSubstitutions } from './template-variables.builder';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

const CARD_BRANDS: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  discover: 'Discover',
  diners: 'Diners Club',
  jcb: 'JCB',
  unionpay: 'UnionPay',
};

/**
 * How long the host actually had to reply: earlier of 8 hours and pickup
 * (`replyDeadline` / `hostReplyClock`). Empty when the booking has no deadline,
 * so the template can drop the "within N hours" claim.
 */
export function replyWindowPhrase(windowMs: number): string {
  if (!Number.isFinite(windowMs) || windowMs <= 0) return '';
  const totalMinutes = Math.max(1, Math.round(windowMs / MINUTE_MS));
  if (totalMinutes < 90) return totalMinutes === 1 ? '1 minute' : `${totalMinutes} minutes`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hoursLabel = (n: number) => (n === 1 ? '1 hour' : `${n} hours`);
  if (minutes <= 5) return hoursLabel(hours);
  if (minutes >= 55) return hoursLabel(hours + 1);
  const minuteLabel = minutes === 1 ? '1 minute' : `${minutes} minutes`;
  return `${hoursLabel(hours)} ${minuteLabel}`;
}

function msOf(value: unknown): number {
  if (value == null || value === '') return 0;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function replyWindowFromBooking(booking: {
  replyDeadline?: Date | string | number | null;
  createdAt?: Date | string | null;
  lifecycle?: Record<string, unknown> | null;
}): string {
  const life = booking.lifecycle ?? {};
  const deadline = msOf(booking.replyDeadline) || msOf(life.hostReplyDeadline);
  const start = msOf(life.sentToHostAt) || msOf(booking.createdAt);
  if (!deadline || !start || deadline <= start) return '';
  return replyWindowPhrase(deadline - start);
}

function brandLabel(raw: string): string {
  const key = raw.trim().toLowerCase();
  if (!key || key === 'card') return 'Card';
  return CARD_BRANDS[key] ?? raw.trim().charAt(0).toUpperCase() + raw.trim().slice(1);
}

/**
 * "Visa •••• 4242", or "Apple Pay · Visa •••• 4242". Empty when the booking
 * has no real last 4 (`0000` is the snapshot placeholder for a missing card).
 */
export function paymentCardLabel(raw: Record<string, unknown> | null | undefined): string {
  if (!raw || typeof raw !== 'object') return '';
  const last4 = String(raw.last4 ?? '')
    .replace(/\D/g, '')
    .slice(-4);
  if (last4.length !== 4 || last4 === '0000') return '';
  const card = `${brandLabel(String(raw.brand ?? ''))} •••• ${last4}`;
  const wallet = String(raw.walletType ?? '')
    .toLowerCase()
    .replace(/-/g, '_');
  if (wallet === 'apple_pay' || wallet === 'applepay') return `Apple Pay · ${card}`;
  if (wallet === 'google_pay' || wallet === 'googlepay') return `Google Pay · ${card}`;
  return card;
}

/** Amounts the cancellation preview already computed, passed into the email. */
export type CancelEmailMoney = {
  paidCents: number;
  keptCents: number;
  refundCents: number;
  hostCents: number;
  kind: CancelOutcomeKind;
  /** Why a free cancel is free (from the cancellation policy). */
  freeBasis?: FreeCancelBasis;
  reason: string;
  creditRefundDollars: number;
  chargeFailed: boolean;
};

const EMPTY_CANCEL_MONEY: CancelEmailMoney = {
  paidCents: 0,
  keptCents: 0,
  refundCents: 0,
  hostCents: 0,
  kind: 'free',
  reason: '',
  creditRefundDollars: 0,
  chargeFailed: false,
};

/** Map `previewCancelRefund` (plus a failed late-keep charge) onto email amounts. */
export function cancelEmailMoney(
  preview: CancelRefundPreview,
  adjust?: { refundCents?: number; hostCents?: number; chargeFailed?: boolean },
): CancelEmailMoney {
  return {
    paidCents: Math.max(0, preview.refundCents + preview.keptGuestCents),
    keptCents: Math.max(0, preview.keptGuestCents),
    refundCents: Math.max(0, adjust?.refundCents ?? preview.refundCents),
    hostCents: Math.max(0, adjust?.hostCents ?? preview.hostCents),
    kind: preview.kind,
    freeBasis: preview.freeBasis,
    reason: preview.reason,
    creditRefundDollars: Number.isFinite(preview.creditRefundDollars) ? preview.creditRefundDollars : 0,
    chargeFailed: adjust?.chargeFailed === true,
  };
}

/**
 * Parenthetical on the host payout row. Only for a free cancel made more than the policy's lead time before pickup;
 * the hours are the cancellation policy's own (FREE_CANCEL_LEAD_HOURS), the basis is the preview's `freeBasis`.
 */
export function hostCancelPayoutNote(money: CancelEmailMoney): string {
  if (money.kind !== 'free' || money.freeBasis !== 'lead_time') return '';
  return `cancelled more than ${FREE_CANCEL_LEAD_HOURS} h ahead`;
}

/** During the trip the cancel preview's host share is 0 because the payout already moved. */
export function showHostCancelPayout(money: CancelEmailMoney): boolean {
  return money.kind !== 'during_trip';
}

function showPickup(ctx: BookingNotificationContext, audience: 'guest' | 'host'): boolean {
  if (audience === 'host') return true;
  return guestSeesTripAddress(ctx.booking.status);
}

function replyPhrases(booking: Parameters<typeof replyWindowFromBooking>[0]): { has: string; when: string } {
  const window = replyWindowFromBooking(booking);
  if (!window) return { has: 'until pickup', when: 'before pickup' };
  return { has: window, when: `within ${window}` };
}

function confirmCopy(ctx: BookingNotificationContext): PinpointSubstitutions {
  const guest = ctx.guest.firstName ?? '';
  const host = ctx.host.firstName ?? '';
  const instant = ctx.booking.instantBooking === true;
  const apos = '\u2019';
  return {
    'Booking.GuestConfirmSubject': [instant ? 'Your Booking Is Confirmed \u2705' : `${host} Confirmed Your Booking \u2705`],
    'Booking.GuestConfirmLead': [
      instant
        ? `Hi ${guest}, your trip with ${host} is confirmed. You\u2019re all set!`
        : `Hi ${guest}, ${host} accepted your request. You\u2019re all set!`,
    ],
    'Booking.HostConfirmSubject': [
      instant ? `${guest} Booked Your Ride \u2705` : `You Confirmed ${guest}${apos}s Booking \u2705`,
    ],
    'Booking.HostConfirmLead': [
      instant
        ? `Hi ${host}, ${guest} booked your ride. The dates are blocked on your calendar.`
        : `Hi ${host}, you accepted ${guest}${apos}s request. The dates are blocked on your calendar.`,
    ],
  };
}

function bookingSendVars(
  ctx: BookingNotificationContext,
  audience: 'guest' | 'host',
  webOrigin: string,
  legacy: PinpointSubstitutions,
  extra?: PinpointSubstitutions,
): PinpointSubstitutions {
  const card = paymentCardLabel(ctx.booking.selectedPaymentMethod);
  const listingId = String(ctx.booking.listingId ?? '');
  const reply = replyPhrases(ctx.booking);
  return new TemplateVariablesBuilder()
    .init()
    .mergeWith(legacy)
    .mergeWith(ctx.v2Vars(audience, { webOrigin, showAddress: showPickup(ctx, audience) }))
    .mergeWith(confirmCopy(ctx))
    .setVariable('Booking.ReplyWindow', replyWindowFromBooking(ctx.booking))
    .setVariable('Booking.ReplyHas', reply.has)
    .setVariable('Booking.ReplyWhen', reply.when)
    .setVariable('Booking.InstantBook', ctx.booking.instantBooking ? 'yes' : '')
    .setVariable('Booking.CardLabel', card)
    .setVariable('Booking.ChargeTotalLabel', card ? `Charged to ${card}` : 'Total')
    .setVariable('Url.FindARide', siteLinks.findARide(webOrigin))
    .setVariable('Url.Calendar', siteLinks.hostCalendar(webOrigin, listingId))
    .setVariable('Url.InstantBook', siteLinks.instantBook(webOrigin, listingId))
    .mergeWith(extra ?? {})
    .build();
}

function moneyOf(cents: number): string {
  return moneyLabel(Math.max(0, Math.round(cents)));
}

function refundBoxVars(
  ctx: BookingNotificationContext,
  money: CancelEmailMoney | undefined,
): PinpointSubstitutions {
  const m = money ?? EMPTY_CANCEL_MONEY;
  const card = paymentCardLabel(ctx.booking.selectedPaymentMethod);
  const credit =
    m.creditRefundDollars > 0 ? `$${m.creditRefundDollars.toFixed(2)}` : '';
  const guest = ctx.guest.firstName ?? '';
  const host = ctx.host.firstName ?? '';
  const refund = moneyOf(m.refundCents);
  const hasRefund = m.refundCents > 0;
  return {
    'Booking.CancelPreheader': [hasRefund ? `Your refund of ${refund} is on its way.` : 'Your trip was cancelled.'],
    'Booking.CancelLead': [
      hasRefund
        ? `Hi ${guest}, you cancelled your trip with ${host}. Here\u2019s your refund.`
        : `Hi ${guest}, you cancelled your trip with ${host}.`,
    ],
    'Booking.PaidAmount': [moneyOf(m.paidCents)],
    'Booking.CancellationFee': [moneyOf(m.keptCents)],
    'Booking.RefundAmount': [moneyOf(m.refundCents)],
    'Booking.HasRefund': [m.refundCents > 0 ? 'yes' : ''],
    'Booking.RefundTotalLabel': [card ? `Refund to ${card}` : 'Refund'],
    'Booking.FullRefundLabel': [card ? `Full refund to ${card}` : 'Full refund'],
    'Booking.CreditRefund': [credit],
    'Booking.ChargeFailed': [m.chargeFailed ? 'yes' : ''],
    'Booking.ShowTripFee': [''],
  };
}

function hostPayoutVars(money: CancelEmailMoney | undefined): PinpointSubstitutions {
  const m = money ?? EMPTY_CANCEL_MONEY;
  const amount = moneyOf(m.hostCents);
  const note = hostCancelPayoutNote(m);
  return {
    'Booking.HostPayout': [amount],
    'Booking.HostPayoutNote': [note],
    'Booking.HostPayoutLabel': [note ? `${amount} (${note})` : amount],
    'Booking.ShowHostPayout': [showHostCancelPayout(m) ? 'yes' : ''],
  };
}

const web = (ctx: BookingNotificationContext, audience: 'guest' | 'host', origin: string, legacy: PinpointSubstitutions) =>
  bookingSendVars(ctx, audience, origin, legacy);

export function requestGuestEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return web(ctx, 'guest', webOrigin, ctx.createRequestGuestVars());
}

export function requestHostEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return web(ctx, 'host', webOrigin, ctx.createRequestHostVars());
}

export function approvedGuestEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return web(ctx, 'guest', webOrigin, ctx.approveGuestVars());
}

export function approvedHostEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return web(ctx, 'host', webOrigin, ctx.approveHostVars());
}

export function deniedGuestEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return web(ctx, 'guest', webOrigin, ctx.baseBookingVars());
}

export function deniedHostEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return web(ctx, 'host', webOrigin, ctx.baseBookingVars());
}

export function expiredGuestEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return web(ctx, 'guest', webOrigin, ctx.baseBookingVars());
}

export function expiredHostEmailVars(ctx: BookingNotificationContext, webOrigin: string): PinpointSubstitutions {
  return web(ctx, 'host', webOrigin, ctx.baseBookingVars());
}

export function guestCancelledEmailVars(
  ctx: BookingNotificationContext,
  webOrigin: string,
  money?: CancelEmailMoney,
): PinpointSubstitutions {
  return bookingSendVars(ctx, 'guest', webOrigin, ctx.baseBookingVars(), refundBoxVars(ctx, money));
}

export function hostCancelledGuestEmailVars(
  ctx: BookingNotificationContext,
  webOrigin: string,
  money?: CancelEmailMoney,
): PinpointSubstitutions {
  return bookingSendVars(ctx, 'guest', webOrigin, ctx.baseBookingVars(), refundBoxVars(ctx, money));
}

export function guestCancelledHostEmailVars(
  ctx: BookingNotificationContext,
  webOrigin: string,
  money?: CancelEmailMoney,
): PinpointSubstitutions {
  return bookingSendVars(ctx, 'host', webOrigin, ctx.baseBookingVars(), hostPayoutVars(money));
}
