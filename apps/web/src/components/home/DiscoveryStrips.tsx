import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { addFavorite, listFavorites, removeFavorite } from '../../api/favorites';
import { listingPhotoUrl, type ListingSummary } from '../../api/listings';
import { withAuthBackground } from '../../auth/authModal';
import { useAuth } from '../../auth/AuthContext';
import ListingCard from '../ui/ListingCard';
import { rideName } from '../../utils/rideName';
import type { HomeStrips, StripItem } from './useHomeListings';

function formatDistanceKm(km: number | null | undefined): string | null {
  if (km == null || !Number.isFinite(km)) return null;
  if (km < 1) return `${Math.max(0.1, Math.round(km * 10) / 10)} km`;
  if (km < 10) return `${Math.round(km * 10) / 10} km`;
  return `${Math.round(km)} km`;
}

function typeLabel(listing: ListingSummary): string | null {
  const raw = (listing.vehicleType || '').trim();
  if (!raw) return null;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function discountLabel(listing: ListingSummary): string | null {
  const pct = parseFloat(String(listing.weeklyDiscount ?? ''));
  return Number.isFinite(pct) && pct > 0 ? `${Math.round(pct)}% off 7+ days` : null;
}

function joinSub(parts: Array<string | null>): string | undefined {
  const out = parts.filter(Boolean).join(' · ');
  return out || undefined;
}

type StripProps = {
  title: string;
  note?: string;
  items: StripItem[];
  /** Second line: distance (near you) or the long-trip discount (best value). */
  subFor: (item: StripItem) => string | undefined;
  /** Search sort that matches this strip, for the "See all rides" links. */
  sort?: string;
  favourites: Set<string>;
  onToggle: (listing: ListingSummary) => void;
};

const SLOTS = 4;

function Strip({ title, note, items, subFor, sort, favourites, onToggle }: StripProps) {
  if (!items.length) return null;
  const seeAll = sort ? `/find-your-car?sort=${sort}` : '/find-your-car';
  const empty = SLOTS - items.length;
  return (
    <section className="hm-strip" aria-label={title}>
      <div className="hm-strip__head">
        <div className="hm-strip__titles">
          <h2 className="hm-strip__title">{title}</h2>
          {note ? <p className="hm-strip__note">{note}</p> : null}
        </div>
        <Link to={seeAll} className="hm-link">
          See all
        </Link>
      </div>
      <div className="hm-strip__row">
        {items.map((item) => {
          const id = String(item.listing.id);
          return (
            <ListingCard
              key={id}
              href={`/find-your-car/${id}`}
              imageUrl={listingPhotoUrl(item.listing)}
              title={rideName(item.listing)}
              sub={subFor(item)}
              price={`$${Number(item.listing.pricePerDay) || 0}`}
              priceSuffix="/day"
              instantBook={!!item.listing.instantBooking}
              isNew={item.badge === 'new'}
              favourite={favourites.has(id)}
              onToggleFavourite={() => onToggle(item.listing)}
            />
          );
        })}
        {empty > 0 ? (
          <Link
            to={seeAll}
            className="hm-strip__more"
            style={{ '--hm-more-span': empty } as CSSProperties}
          >
            <span className="hm-strip__more-title">See all rides</span>
            <span className="hm-strip__more-sub">Browse every ride on the map</span>
          </Link>
        ) : null}
      </div>
    </section>
  );
}

/** Near you, Best value this week and New hosts: four cards a row, scrolls sideways on phones. */
export default function DiscoveryStrips({ strips }: { strips: HomeStrips }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const [favourites, setFavourites] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isAuthenticated) {
      setFavourites(new Set());
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const rows = await listFavorites();
        if (!cancelled) setFavourites(new Set(rows.map((r) => String(r.id))));
      } catch {
        if (!cancelled) setFavourites(new Set());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const toggle = async (listing: ListingSummary) => {
    if (!isAuthenticated) {
      navigate('/login', { state: withAuthBackground(location, { from: '/' }) });
      return;
    }
    const id = String(listing.id);
    const was = favourites.has(id);
    const apply = (on: boolean) =>
      setFavourites((prev) => {
        const next = new Set(prev);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      });
    apply(!was);
    try {
      if (was) await removeFavorite(id);
      else await addFavorite(id);
    } catch {
      apply(was);
    }
  };

  if (!strips.nearYou.length && !strips.bestValue.length && !strips.newHosts.length) {
    return null;
  }

  return (
    <div className="hm-strips">
      <Strip
        title="Near you"
        items={strips.nearYou}
        subFor={(i) => joinSub([typeLabel(i.listing), formatDistanceKm(i.distanceKm)])}
        favourites={favourites}
        onToggle={toggle}
      />
      <Strip
        title="Best value this week"
        note="Longer trips cost less"
        items={strips.bestValue}
        sort="price-asc"
        subFor={(i) => joinSub([typeLabel(i.listing), discountLabel(i.listing)])}
        favourites={favourites}
        onToggle={toggle}
      />
      <Strip
        title="New hosts"
        note="First-booking deals"
        items={strips.newHosts}
        sort="trips-asc"
        subFor={(i) => joinSub([typeLabel(i.listing)])}
        favourites={favourites}
        onToggle={toggle}
      />
    </div>
  );
}
