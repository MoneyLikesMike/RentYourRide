import { useEffect, useRef, useState } from 'react';
import type { ListingMediaItem } from '../../api/listings';
import { useMediaQuery, PHONE_QUERY } from '../../hooks/useMediaQuery';
import PhotoLightbox from '../PhotoLightbox';
import { PlayIcon } from '../ui';

type Props = {
  media: ListingMediaItem[];
  title: string;
};

function Tile({
  item,
  title,
  onOpen,
  label,
  children,
}: {
  item: ListingMediaItem;
  title: string;
  onOpen: () => void;
  label: string;
  children?: React.ReactNode;
}) {
  const poster = item.type === 'video' ? item.thumbnailUrl : item.url;
  return (
    <button type="button" className="ld-gallery__tile" onClick={onOpen} aria-label={label}>
      {poster ? <img src={poster} alt={title} loading="lazy" /> : <span className="ld-gallery__blank" />}
      {item.type === 'video' ? (
        <span className="ld-gallery__badge">
          <PlayIcon size={12} /> Video
        </span>
      ) : null}
      {children}
    </button>
  );
}

/** One big tile and four small ones on desktop; a swipeable strip on phones. "Show all" opens the lightbox. */
export default function ListingGallery({ media, title }: Props) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [slide, setSlide] = useState(0);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLButtonElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [inView, setInView] = useState(true);
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  const hero = media[0];
  const heroIsVideo = hero?.type === 'video';
  const play = heroIsVideo && inView && lightbox == null && !reduceMotion && !phone;

  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setInView(e.intersectionRatio >= 0.4), { threshold: [0, 0.4, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [phone, hero?.url]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (play) void v.play().catch(() => undefined);
    else v.pause();
  }, [play, hero?.url]);

  if (media.length === 0) {
    return <div className="ld-gallery ld-gallery--empty" aria-hidden />;
  }

  const open = (i: number) => setLightbox(i);
  const small = media.slice(1, 5);

  return (
    <>
      {phone ? (
        <div className="ld-gallery ld-gallery--phone">
          <div
            className="ld-strip"
            ref={stripRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              setSlide(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
            }}
          >
            {media.map((m, i) => (
              <Tile
                key={m.url + i}
                item={m}
                title={title}
                label={m.type === 'video' ? 'Open video' : `Open photo ${i + 1}`}
                onOpen={() => open(i)}
              />
            ))}
          </div>
          <span className="ld-gallery__count" aria-live="polite">
            {slide + 1} / {media.length}
          </span>
        </div>
      ) : (
        <div className={`ld-gallery${small.length === 0 ? ' ld-gallery--solo' : ''}`}>
          <button
            type="button"
            ref={heroRef}
            className="ld-gallery__tile ld-gallery__hero"
            onClick={() => open(0)}
            aria-label={heroIsVideo ? `Open ${title} video` : `Open ${title} photos`}
          >
            {heroIsVideo ? (
              <video
                key={hero.url}
                ref={videoRef}
                src={hero.url}
                poster={hero.thumbnailUrl || undefined}
                muted
                loop
                playsInline
                preload="metadata"
                controls={false}
              />
            ) : (
              <img src={hero.url} alt={title} />
            )}
            {heroIsVideo ? (
              <span className="ld-gallery__badge">
                <PlayIcon size={12} /> Video
              </span>
            ) : null}
          </button>
          {small.length > 0 ? (
            <div className="ld-gallery__grid" data-count={small.length}>
              {small.map((m, i) => (
                <Tile
                  key={m.url + i}
                  item={m}
                  title={title}
                  label={m.type === 'video' ? 'Open video' : `Open photo ${i + 2}`}
                  onOpen={() => open(i + 1)}
                >
                  {i === small.length - 1 && media.length > 1 ? (
                    <span className="ld-gallery__all">Show all {media.length}</span>
                  ) : null}
                </Tile>
              ))}
            </div>
          ) : null}
        </div>
      )}
      {lightbox != null ? (
        <PhotoLightbox
          photos={media}
          index={lightbox}
          title={title}
          onIndexChange={setLightbox}
          onClose={() => setLightbox(null)}
        />
      ) : null}
    </>
  );
}
