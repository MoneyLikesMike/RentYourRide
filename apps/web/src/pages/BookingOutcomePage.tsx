import { useEffect, useState } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { getListing } from '../api/listings';
import { HostDeclinedScreen, RequestExpiredScreen } from '../components/checkout/ResultScreens';
import PageMeta from '../components/PageMeta';

/**
 * Where notifications and emails land when a request didn't work out:
 * /find-your-car/:listingId/result/host-declined | request-expired (?start=&end= keeps the dates).
 */
export default function BookingOutcomePage() {
  const { listingId = '', kind = '' } = useParams<{ listingId: string; kind: string }>();
  const { search } = useLocation();
  const [hostName, setHostName] = useState('');
  useEffect(() => {
    let live = true;
    if (listingId) {
      getListing(listingId)
        .then((l) => live && setHostName(l.hostName || ''))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [listingId]);
  const dates = new URLSearchParams(search);
  const keep = new URLSearchParams();
  for (const k of ['start', 'end']) {
    const v = dates.get(k);
    if (v) keep.set(k, v);
  }
  const q = keep.toString() ? `?${keep.toString()}` : '';

  if (kind === 'host-declined') {
    return (
      <>
        <PageMeta title="Request declined | Rent Your Ride" noindex />
        <HostDeclinedScreen findHref={`/find-your-car${q}`} hostName={hostName} />
      </>
    );
  }
  if (kind === 'request-expired') {
    return (
      <>
        <PageMeta title="Request expired | Rent Your Ride" noindex />
        <RequestExpiredScreen requestAgainHref={`/find-your-car/${listingId}${q}`} findHref={`/find-your-car${q}`} hostName={hostName} />
      </>
    );
  }
  return <Navigate to={`/find-your-car/${listingId}`} replace />;
}
