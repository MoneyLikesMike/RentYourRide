import { useEffect, useState } from 'react';
import { useListings } from '../../context/ListingsContext';
import * as listingsApi from '../../services/listingsApi';

/**
 * The saved listing for this step. A deep link only has the id, so load the
 * host row and put every saved field back on the draft.
 */
export function useHostingListing(route) {
  const { draft, listings, setDraftListing } = useListings();
  const param = route?.params?.listing;
  const id = param?.id || route?.params?.listingId || draft.serverListingId || null;
  const [row, setRow] = useState(param || null);

  useEffect(() => {
    if (!id) return undefined;
    const local = listings.find((item) => item.id === id);
    if (local?.licensePlate || local?.vehicleData || local?.description || local?.photos?.length) {
      setRow(local);
      setDraftListing({ ...local, serverListingId: local.id });
      return undefined;
    }
    let cancelled = false;
    listingsApi.hostListListings().then((rows) => {
      if (cancelled) return;
      const found = (Array.isArray(rows) ? rows : []).find((item) => item.id === id);
      if (!found) return;
      setRow(found);
      setDraftListing({ ...found, serverListingId: found.id });
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, listings, setDraftListing]);

  return row;
}
