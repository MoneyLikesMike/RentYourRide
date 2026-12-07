import { useParams } from 'react-router-dom';
import PageMeta from '../components/PageMeta';
import {
  BookedScreen,
  CardDeclinedScreen,
  DatesBookedScreen,
  HostDeclinedScreen,
  RequestExpiredScreen,
  RequestSavedScreen,
  RequestSentScreen,
  type TripSummary,
} from '../components/checkout/ResultScreens';

const SAMPLE: TripSummary = {
  rideName: '2025 Chevrolet Malibu',
  days: 'Dec 15 – Dec 17',
  pickupTime: '11 AM',
  place: 'Winnipeg',
  hostName: 'Dana',
  listingId: 'sample',
  startMs: Date.UTC(2027, 11, 15, 17),
  endMs: Date.UTC(2027, 11, 17, 17),
};

/**
 * Hidden: shows each booking result screen with sample data, for design review. Not linked, noindex.
 * Kinds: sent, saved, declined, dates, host-declined, request-expired (alias: expired), booked (default).
 */
export default function DevResultsPage() {
  const { kind = 'booked' } = useParams<{ kind: string }>();
  const noop = () => undefined;
  return (
    <>
      <PageMeta title="Result screens | Rent Your Ride" noindex />
      {kind === 'sent' ? (
        <RequestSentScreen s={SAMPLE} />
      ) : kind === 'saved' ? (
        <RequestSavedScreen s={SAMPLE} />
      ) : kind === 'declined' ? (
        <CardDeclinedScreen onUseAnother={noop} onTryAgain={noop} />
      ) : kind === 'dates' ? (
        <DatesBookedScreen onPickDates={noop} similarHref="/find-your-car" />
      ) : kind === 'host-declined' ? (
        <HostDeclinedScreen findHref="/find-your-car" hostName={SAMPLE.hostName} />
      ) : kind === 'request-expired' || kind === 'expired' ? (
        <RequestExpiredScreen requestAgainHref="/find-your-car" findHref="/find-your-car" hostName={SAMPLE.hostName} />
      ) : (
        <BookedScreen s={SAMPLE} />
      )}
    </>
  );
}
