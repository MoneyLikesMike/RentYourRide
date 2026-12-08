import { useEffect, useState } from 'react';
import { addFavorite, listFavorites, removeFavorite } from '../../api/favorites';
import { listingPhotoUrl, type ListingDetail } from '../../api/listings';
import AccountShell from '../../components/account/AccountShell';
import {
  formatListingTripLabel,
  formatNoReviewsLabel,
  getListingDisplayRating,
  listingHasGuestReviews,
} from '../../utils/listingRating';
import { Button, ListingCard, StateScreen, useToast } from '../../components/ui';

function FavouritesBody() {
  const toast = useToast();
  const [rides, setRides] = useState<ListingDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void listFavorites()
      .then((list) => {
        if (!cancelled) setRides(list);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const remove = async (ride: ListingDetail) => {
    setRides((prev) => prev.filter((item) => item.id !== ride.id));
    try {
      await removeFavorite(ride.id);
      toast.show('Removed from favourites', 'success', {
        label: 'Undo',
        onClick: () => {
          void addFavorite(ride.id)
            .then(() => setRides((prev) => [ride, ...prev.filter((item) => item.id !== ride.id)]))
            .catch(() => toast.show('We couldn’t put that ride back.', 'error'));
        },
      });
    } catch {
      setRides((prev) => [ride, ...prev]);
      toast.show('We couldn’t remove that favourite.', 'error');
    }
  };

  if (!loading && error && rides.length === 0) {
    return <StateScreen title="Couldn’t load favourites" text="Try again in a moment." />;
  }

  return (
    <div className="acct-page">
      <div className="acct-head">
        <h1 className="acct-title">Favourites</h1>
        {rides.length ? <p className="acct-muted">{rides.length} saved</p> : null}
      </div>
      {!loading && rides.length === 0 ? (
        <StateScreen
          title="No favourites yet"
          text="Click the heart on any ride to save it here. Favourites follow your account, on the app and the website."
          actions={<Button href="/find-your-car">Find a ride</Button>}
        />
      ) : null}
      <div className="acct-favgrid">
        {rides.map((ride) => {
          const rating = getListingDisplayRating(ride);
          const sub = listingHasGuestReviews(ride) && rating != null
            ? `★ ${rating.toFixed(1)} · ${formatListingTripLabel(ride)}`
            : formatNoReviewsLabel(ride);
          return (
            <ListingCard
              key={ride.id}
              href={`/find-your-car/${encodeURIComponent(ride.id)}`}
              imageUrl={listingPhotoUrl(ride)}
              title={ride.title}
              sub={[ride.city, sub].filter(Boolean).join(' · ')}
              price={`$${Math.round(ride.pricePerDay)}`}
              favourite
              onToggleFavourite={() => void remove(ride)}
            />
          );
        })}
      </div>
      {loading ? <p className="acct-muted">Loading favourites…</p> : null}
    </div>
  );
}

export default function FavouritesPage() {
  return (
    <AccountShell title="Favourites">
      <FavouritesBody />
    </AccountShell>
  );
}
