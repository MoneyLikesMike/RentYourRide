import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { rideName } from '../utils/rideName';
import { listingPhotoUrl } from '../api/listings';
import { withAuthBackground } from '../auth/authModal';
import { useAuth } from '../auth/AuthContext';
import DiscoveryStrips from '../components/home/DiscoveryStrips';
import HeroCanvas from '../components/home/HeroCanvas';
import { Coverage, Reviews, SplitCards } from '../components/home/Sections';
import { GuestShowcase, HostShowcase } from '../components/home/Showcases';
import { useHomeListings } from '../components/home/useHomeListings';
import PageMeta, { HOME_SEO } from '../components/PageMeta';
import SearchBar, { type SearchBarValue } from '../components/search/SearchBar';
import Dialog from '../components/ui/Dialog';
import PageShell from '../components/ui/PageShell';
import SiteHeader from '../components/ui/SiteHeader';
import { EMPTY_FILTERS, buildSearchParams } from '../search/searchState';

export default function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const [howVideo, setHowVideo] = useState<'renting' | 'listing' | null>(null);

  useEffect(() => {
    const state = location.state as { openHowItWorks?: boolean } | null;
    if (state?.openHowItWorks) {
      setHowVideo('renting');
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    const onOpen = () => setHowVideo('renting');
    window.addEventListener('ryr:how-it-works', onOpen);
    return () => window.removeEventListener('ryr:how-it-works', onOpen);
  }, []);

  const onSearch = (value: SearchBarValue) => {
    navigate(`/find-your-car${buildSearchParams({ place: value.place, start: value.start, end: value.end, filters: EMPTY_FILTERS })}`);
  };

  const goAuthenticated = (path: string) => {
    if (!isAuthenticated) {
      navigate('/login', {
        state: withAuthBackground(location, { from: path }),
      });
      return;
    }
    navigate(path);
  };

  const { strips, photos } = useHomeListings();
  const rides = useMemo(
    () =>
      [...strips.nearYou, ...strips.bestValue, ...strips.newHosts]
        .map((i) => ({
          title: rideName(i.listing),
          price: Number(i.listing.pricePerDay) || 0,
          photo: listingPhotoUrl(i.listing),
        }))
        .filter((r) => r.photo && r.price > 0),
    [strips],
  );

  const listRide = () => goAuthenticated('/profile/list-your-ride');

  return (
    <PageShell hideHeader width="bleed">
      <PageMeta {...HOME_SEO} />

      <section className="hm-hero">
        <div className="hm-hero__header">
          <SiteHeader tone="hero" static />
        </div>
        <HeroCanvas />
        <div className="hm-hero__copy">
          <h1 className="hm-hero__title hm-rise">
            Experience more,
            <br />
            together.
          </h1>
          <p className="hm-hero__sub hm-rise hm-rise--1">
            Rent rides from people near you — or earn with your own.
          </p>
        </div>
      </section>

      <div className="hm-wrap hm-searchwrap hm-rise hm-rise--2">
        <SearchBar
          variant="hero"
          initial={{ place: { label: '', city: '', region: '', latitude: null, longitude: null }, start: null, end: null }}
          onSubmit={onSearch}
        />
      </div>

      <DiscoveryStrips strips={strips} />

      <GuestShowcase rides={rides} onSeeHow={() => setHowVideo('renting')} />
      <HostShowcase photos={photos} onList={listRide} />
      <Coverage />
      {/* TODO(Michael): swap these two real listing photos for the marketing photos. */}
      <SplitCards
        rentPhoto={photos[0] ?? null}
        listPhoto={photos[1] ?? null}
        onList={listRide}
      />
      <Reviews />

      <Dialog
        open={howVideo !== null}
        onClose={() => setHowVideo(null)}
        title="How it works"
      >
        {howVideo ? (
          <video
            key={howVideo}
            className="hm-video"
            src={howVideo === 'listing' ? '/home/how-listing-works.mp4' : '/home/how-it-works.mp4'}
            poster={howVideo === 'listing' ? '/home/how-listing-works-cover.jpg' : '/home/how-it-works-cover.jpg'}
            controls
            autoPlay
            playsInline
          />
        ) : null}
      </Dialog>
    </PageShell>
  );
}
