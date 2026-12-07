import { useState } from 'react';
import { ShortVersion } from '../../components/trips/ShortVersion';
import { FactRow, Lightbox, mediaSrc, StatusChip, TripCardBox, TripLayout } from '../../components/trips/TripUi';
import { Button, CheckIcon, DocumentIcon } from '../../components/ui';
import { RENTAL_TERMS, RENTAL_TERMS_INTRO } from '../../content/rentalTerms';
import { photoCaptions } from '../../utils/checkInSteps';
import { formatAddressLine } from '../../utils/formatAddress';
import { FUEL_LABEL, includedLine, photoList, extraName } from '../../utils/tripMoney';
import { displayTitle, personName, tripNumber, tripZone, type Trip } from '../../utils/tripsList';
import { atLabel } from './GuestTrip';

function colourOf(snap: Record<string, any>): string {
  const data = snap?.vehicleData || {};
  return snap?.color || snap?.colour || data.color || data.colour || '';
}

export default function AgreementPage({ booking, viewer }: { booking: Trip; viewer: 'guest' | 'host' }) {
  const snap: Record<string, any> = booking.listingSnapshot || {};
  const zone = tripZone(booking);
  const when = (ms: unknown) => atLabel(ms, zone);
  const guestPhotos = photoList(booking.guestCheckInPhotos);
  const hostPhotos = photoList(booking.hostCheckInPhotos);
  const guestReturn = photoList(booking.guestReturnPhotos);
  const hostReturn = photoList(booking.hostReturnPhotos);
  const shown = guestPhotos.length ? guestPhotos : hostPhotos;
  const captions = photoCaptions(shown.length, guestPhotos.length > 0);
  const readings: Record<string, any> = booking.guestCheckInReadings || booking.hostCheckInReadings || {};
  const place = formatAddressLine(booking.pickupAddress || snap.pickupAddress || snap.city);
  const returnPlace = formatAddressLine(booking.dropoffAddress) || place;
  const extras: Array<Record<string, any>> = Array.isArray(booking.extras) ? booking.extras : [];
  const damage = [booking.guestCheckInDamageNotes, booking.hostCheckInDamageNotes].filter(Boolean).map(String);
  const [open, setOpen] = useState<number | null>(null);
  const guest = personName(booking, 'guest');
  const host = personName(booking, 'host');
  const skipped = "Didn't do check-in — the guest's photos are the record";

  const guestCheckIn = booking.guestAgreementSignedAt
    ? `Signed “${booking.guestAgreementSignerName || guest}”, ${when(booking.guestAgreementSignedAt)} · ${guestPhotos.length || readings.photoCount || 0} photos`
    : booking.guestCheckoutRentalAgreementSignedAt
      ? `Signed ${when(booking.guestCheckoutRentalAgreementSignedAt)} (earlier agreement)`
      : skipped;
  const hostCheckIn =
    booking.hostCheckedInAt || hostPhotos.length
      ? `${when(booking.hostCheckedInAt) || 'Done'} · ${hostPhotos.length || booking.hostCheckInReadings?.photoCount || 0} photos`
      : booking.hostCheckoutRentalAgreementSignedAt
        ? `Signed ${when(booking.hostCheckoutRentalAgreementSignedAt)} (earlier agreement)`
        : skipped;
  const record = [
    {
      who: `Guest · ${guest}`,
      terms: booking.guestTermsAcceptedAt ? `${when(booking.guestTermsAcceptedAt)} (at booking)` : '—',
      checkIn: guestCheckIn,
      ret: booking.guestCheckedOutAt ? `${when(booking.guestCheckedOutAt)} · ${guestReturn.length} photos` : '—',
    },
    {
      who: `Host · ${host}`,
      terms: booking.hostTermsAcceptedAt
        ? `${when(booking.hostTermsAcceptedAt)} (${booking.hostTermsAcceptedVia === 'instant_book' ? 'instant book' : 'accepted request'})`
        : '—',
      checkIn: hostCheckIn,
      ret: booking.hostCheckoutTripEndedAt ? `${when(booking.hostCheckoutTripEndedAt)} · ${hostReturn.length} photos` : '—',
    },
  ];

  const guestSignedAt = booking.guestAgreementSignedAt || booking.guestCheckoutRentalAgreementSignedAt;
  const hostSignedAt = booking.hostCheckedInAt || booking.hostCheckoutRentalAgreementSignedAt || booking.hostTermsAcceptedAt;
  const other = viewer === 'host' ? guest : host;

  const main = (
    <article className="trip-agreement">
      <TripCardBox className="trip-agreement__head">
        <div className="trip-hero__chips">
          <StatusChip label={guestSignedAt ? 'Signed' : 'Not signed yet'} tone={guestSignedAt ? 'mint' : 'grey'} />
          <span className="trip-muted">{`Trip #${tripNumber(booking)}`}</span>
        </div>
        <h1 className="trip-page__h1">Rental agreement</h1>
        <p className="trip-muted">{`Between you and ${other} for this trip. Both of you sign it at check-in, and a copy stays in your trip.`}</p>
      </TripCardBox>

      <TripCardBox title="The short version">
        <ShortVersion booking={booking} />
      </TripCardBox>

      <TripCardBox title="The people">
        <dl className="trip-facts">
          <FactRow label="Host" value={host} detail={<span className="trip-verified-line"><CheckIcon size={12} /> Licence verified</span>} />
          <FactRow
            label="Guest"
            value={guest}
            detail={booking.guestLicenseVerified ? <span className="trip-verified-line"><CheckIcon size={12} /> Licence verified</span> : undefined}
          />
        </dl>
      </TripCardBox>

      <TripCardBox title="The ride and the trip">
        <dl className="trip-facts">
          <FactRow label="Vehicle" value={displayTitle(booking)} />
          <FactRow label="Plate" value={snap.licensePlate || '—'} />
          <FactRow label="Colour" value={colourOf(snap) || '—'} />
          <FactRow label="Pickup" value={when(booking.bookingDates?.start) || '—'} detail={place} />
          <FactRow label="Return" value={when(booking.bookingDates?.end) || '—'} detail={returnPlace} />
          <FactRow label="Km included" value={includedLine(booking)} />
          <FactRow label="Extras" value={extras.length ? extras.map((e) => extraName(e)).join(', ') : 'None'} />
        </dl>
      </TripCardBox>

      <TripCardBox title={`Condition at check-in${shown.length ? ` · ${shown.length} photos` : ''}`}>
        {shown.length ? (
          <div className="trip-agreement__thumbs">
            {shown.map((u, i) => (
              <button key={u + i} type="button" onClick={() => setOpen(i)} aria-label={`${captions[i]}, photo ${i + 1}`}>
                <img src={mediaSrc(u)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        ) : null}
        <p className="trip-body">
          {readings.odometerKm
            ? `Odometer ${Number(readings.odometerKm).toLocaleString('en-CA')} km · Fuel ${FUEL_LABEL[String(readings.fuel)] || readings.fuel || '—'}`
            : 'No readings yet'}
        </p>
        {damage.map((d) => (
          <p key={d} className="trip-body">
            {d}
          </p>
        ))}
        <Lightbox title="Check-in" photos={shown} captions={captions} index={open} onIndex={setOpen} />
      </TripCardBox>

      <TripCardBox title="Acknowledgment and terms">
        <p className="trip-body">{RENTAL_TERMS_INTRO}</p>
        <ol className="trip-agreement__terms">
          {RENTAL_TERMS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </TripCardBox>

      <TripCardBox title="Agreement record">
        <div className="trip-record" role="table" aria-label="Agreement record">
          <div className="trip-record__row trip-record__row--head" role="row">
            <span role="columnheader">Person</span>
            <span role="columnheader">Accepted terms</span>
            <span role="columnheader">Check-in</span>
            <span role="columnheader">Return</span>
          </div>
          {record.map((r) => (
            <div key={r.who} className="trip-record__row" role="row">
              <b role="cell">{r.who}</b>
              <span role="cell" data-label="Accepted terms">{r.terms}</span>
              <span role="cell" data-label="Check-in">{r.checkIn}</span>
              <span role="cell" data-label="Return">{r.ret}</span>
            </div>
          ))}
        </div>
      </TripCardBox>
    </article>
  );

  const aside = (
    <TripCardBox title="Signatures" className="trip-signatures">
      <div className="trip-signature">
        <span className="trip-label">Guest</span>
        <b className="trip-signature__name">{booking.guestAgreementSignerName ? String(booking.guestAgreementSignerName) : guest}</b>
        <span className="trip-muted">{guestSignedAt ? `Signed ${when(guestSignedAt)}` : 'Signs at check-in'}</span>
      </div>
      <div className="trip-signature">
        <span className="trip-label">Host</span>
        <b className="trip-signature__name">{host}</b>
        <span className="trip-muted">{hostSignedAt ? `Signed ${when(hostSignedAt)}` : 'Signs at check-in'}</span>
      </div>
      <p className="trip-muted">Typing your name is your electronic signature.</p>
      <Button full variant="secondary" icon={<DocumentIcon size={16} />} onClick={() => window.print()}>
        Print or save as PDF
      </Button>
    </TripCardBox>
  );

  return (
    <TripLayout
      back={`/profile/trips/${encodeURIComponent(booking.id)}`}
      backLabel={viewer === 'host' ? `${guest}’s trip` : 'Trip'}
      main={main}
      aside={aside}
    />
  );
}
