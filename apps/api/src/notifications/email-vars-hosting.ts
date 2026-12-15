import { formatZonedWeekdayDate } from '../bookings/booking-time';
import { siteLinks } from './email-links';
import { listingVehicleVars } from './booking-context';
import { shortVehicleName } from './inbox-copy';
import { moneyLabel } from './trip-push-copy';
import { TemplateName } from './template-names';
import { TemplateVariablesBuilder, type PinpointSubstitutions } from './template-variables.builder';

function origin(webOrigin: string): string {
  return String(webOrigin ?? '').trim().replace(/\/$/, '');
}

/** "$58 / day". Empty when the listing has no price. Whole dollars drop the cents. */
export function dailyPriceLabel(raw: unknown): string {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return '';
  const rounded = Math.round(n * 100) / 100;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
  return `$${text} / day`;
}

/**
 * Stripe's arrival_date is midnight UTC of a calendar day. Format in UTC so Winnipeg
 * doesn't move it to the day before.
 */
export function payoutExpectedLabel(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms <= 0) return '';
  return formatZonedWeekdayDate(ms, 'UTC');
}

export type ListingEmailInput = {
  id?: string;
  title?: string;
  city?: string | null;
  pricePerDay?: unknown;
  photos?: unknown;
  vehicleData?: unknown;
  coverImageUri?: unknown;
} | null | undefined;

export function listingApprovedVars(
  firstName: string,
  listing: ListingEmailInput,
  webOrigin: string,
): PinpointSubstitutions {
  const o = origin(webOrigin);
  const id = String(listing?.id ?? '').trim();
  const vehicle = listingVehicleVars((listing ?? {}) as Record<string, unknown>);
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('Host.FirstName', firstName)
    .mergeWith(vehicle)
    .setVariable('Vehicle.ShortName', shortVehicleName(vehicle['Vehicle.Model']?.[0] ?? ''))
    .setVariable('Listing.PricePerDay', dailyPriceLabel(listing?.pricePerDay))
    .setVariable('Listing.City', String(listing?.city ?? '').trim())
    .setVariable('Url.Listing', id ? `${o}/find-your-car/${encodeURIComponent(id)}` : siteLinks.hosting(o))
    .setVariable('Url.HostGuidelines', siteLinks.hostGuidelines(o))
    .build();
}

export function listingDeniedVars(
  firstName: string,
  listing: ListingEmailInput,
  webOrigin: string,
): PinpointSubstitutions {
  const o = origin(webOrigin);
  const id = String(listing?.id ?? '').trim();
  const builder = new TemplateVariablesBuilder().init().setVariable('Host.FirstName', firstName);
  if (listing) {
    builder.mergeWith(listingVehicleVars(listing as Record<string, unknown>));
  } else {
    builder.setVariable('Vehicle.Model', '').setVariable('Vehicle.CoverImage', '');
  }
  return builder
    .setVariable(
      'Url.ListingEdit',
      id ? `${o}/list-your-ride/${encodeURIComponent(id)}/1` : siteLinks.hosting(o),
    )
    .setVariable('Url.Contact', siteLinks.contact(o))
    .build();
}

/** payoutSetupNeeded has an amount and a guest. payoutRequirementDue has neither. */
export function payoutSetupNeededVars(input: {
  hostFirst: string;
  guestFirst?: string;
  hostCents?: number | null;
  webOrigin: string;
}): PinpointSubstitutions {
  const cents = Number(input.hostCents);
  const amount = Number.isFinite(cents) && cents > 0 ? moneyLabel(cents) : '';
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('Host.FirstName', input.hostFirst)
    .setVariable('Renter.FirstName', String(input.guestFirst ?? '').trim())
    .setVariable('Payout.Amount', amount)
    .setVariable('Url.PayoutSetup', siteLinks.payoutSetup(input.webOrigin))
    .build();
}

export function payoutSentVars(input: {
  hostFirst: string;
  amountLabel?: string;
  arrivalDateMs?: number | null;
  bankLast4?: string | null;
  tripFor?: string | null;
  webOrigin: string;
}): PinpointSubstitutions {
  const amount = String(input.amountLabel ?? '').trim() || 'Your payout';
  const last4 = String(input.bankLast4 ?? '').replace(/\D/g, '').slice(-4);
  const tripFor = String(input.tripFor ?? '').trim();
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('Host.FirstName', input.hostFirst)
    .setVariable('Payout.Amount', amount)
    .setVariable('Payout.BankLast4', last4)
    .setVariable('Payout.Bank', last4 ? `Bank •••• ${last4}` : '')
    .setVariable('Payout.Expected', payoutExpectedLabel(input.arrivalDateMs))
    .setVariable('Payout.For', tripFor)
    .setVariable('Url.Payouts', siteLinks.payouts(input.webOrigin))
    .build();
}

export type PayoutFailedEmail =
  | { kind: 'template'; template: TemplateName; vars: PinpointSubstitutions }
  | { kind: 'plain'; subject: string; text: string };

/**
 * payoutFailed used to send AccountActivityNewPaymentMethod with Card.Brand "Payout".
 * BRANDED_EMAILS_V2 on: PayoutSentBack. Off: a short plain email, never that template.
 */
export function payoutFailedEmail(input: {
  v2: boolean;
  firstName: string;
  amountLabel?: string;
  webOrigin: string;
}): PayoutFailedEmail {
  const amount = String(input.amountLabel ?? '').trim();
  if (!input.v2) {
    const line = amount
      ? `Your bank returned a payout of ${amount}. This usually means the account details are wrong or the account is closed.`
      : 'Your bank returned a payout. This usually means the account details are wrong or the account is closed.';
    return {
      kind: 'plain',
      subject: 'Your payout was sent back',
      text: `Hi ${input.firstName || 'there'},\n\n${line}\n\nUpdate your payout details and we’ll send it again.\n`,
    };
  }
  return {
    kind: 'template',
    template: TemplateName.PayoutSentBack,
    vars: new TemplateVariablesBuilder()
      .init()
      .setVariable('Host.FirstName', input.firstName)
      .setVariable('Payout.Amount', amount)
      .setVariable('Url.PayoutBank', siteLinks.payoutBank(input.webOrigin))
      .build(),
  };
}
