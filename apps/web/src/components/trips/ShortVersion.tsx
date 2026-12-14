import type { ReactNode } from 'react';
import { CardIcon, ClockIcon, FuelIcon, GaugeIcon, PinIcon, ShieldCheckIcon, SmokeIcon, SparkleIcon } from '../ui';
import { POLICY_COPY, RENTAL_POLICY } from '../../constants/rentalPolicy.generated';
import { formatReturnClock } from '../../utils/tripLocalDate';
import { includedKm, kmRate } from '../../utils/tripMoney';
import type { Trip } from '../../utils/tripsList';

/** Late fees only apply to bookings made under the current Terms; older bookings (or ones with no version) keep the previous rules. */
function underCurrentTerms(booking: Trip): boolean {
  const v = booking.termsVersion ?? booking.lifecycle?.termsVersion;
  return typeof v === 'string' && v >= RENTAL_POLICY.terms.version;
}

/** The plain-language rows above the signature (app's GuestRentalAgreementScreen). */
export function shortVersionRows(booking: Trip): Array<{ icon: ReactNode; title: string; detail: string }> {
  const days = Math.max(1, Math.round(Number(booking.pricing?.tripDays) || 1));
  const km = includedKm(booking);
  const showLateFees = underCurrentTerms(booking);
  const rows: Array<{ icon: ReactNode; title: string; detail: string } | null> = [
    { icon: <ClockIcon size={18} />, title: `Return by ${formatReturnClock(booking.bookingDates, booking.listingSnapshot)}`, detail: POLICY_COPY.graceShort },
    showLateFees
      ? {
          icon: <CardIcon size={18} />,
          title: 'Late fees',
          detail: `${POLICY_COPY.lateExtensionLine}. The host may add a late return fee after the trip.`,
        }
      : null,
    { icon: <PinIcon size={18} />, title: 'Same spot you picked it up', detail: 'Or a $50 improper return fee' },
    { icon: <FuelIcon size={18} />, title: 'Fuel', detail: 'Same level, or the refuel cost + $10' },
    {
      icon: <GaugeIcon size={18} />,
      title: 'Kilometres',
      detail:
        km == null && /unlimited/i.test(String(booking.pricing?.kmIncludedLabel || booking.listingSnapshot?.dailyKm || ''))
          ? 'Unlimited kilometres'
          : `${(km ?? 200 * days).toLocaleString('en-CA')} km included, then $${kmRate(booking).toFixed(2)} a km`,
    },
    { icon: <SparkleIcon size={18} />, title: 'Return it clean', detail: 'Or a $150 cleaning fee + $10 inconvenience fee' },
    { icon: <SmokeIcon size={18} />, title: 'No smoking or pets', detail: '$150 fee + $10 inconvenience fee' },
    { icon: <ShieldCheckIcon size={18} />, title: 'Tickets and damage', detail: 'Fines and the insurance deductible are yours' },
  ];
  return rows.filter((r): r is NonNullable<typeof r> => r !== null);
}

export function ShortVersion({ booking }: { booking: Trip }) {
  return (
    <ul className="trip-sign__rows">
      {shortVersionRows(booking).map((r) => (
        <li key={r.title}>
          <span className="trip-sign__icon" aria-hidden>
            {r.icon}
          </span>
          <span>
            <b>{r.title}</b>
            <span>{r.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
