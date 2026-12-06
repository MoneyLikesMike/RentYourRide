import { useEffect, useRef, useState } from 'react';
import { SITE_ORIGIN } from '../PageMeta';
import { IconButton, ShareIcon } from '../ui';

const CANONICAL_HOSTS = new Set(['rentyourride.ca', 'www.rentyourride.ca', 'app.rentyourride.ca']);

function listingShareUrl(listingId: string): string {
  const origin = CANONICAL_HOSTS.has(window.location.hostname) ? SITE_ORIGIN : window.location.origin;
  return `${origin}/find-your-car/${encodeURIComponent(listingId)}`;
}

function isTouchDevice(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

/** execCommand must run synchronously inside the click; the async Clipboard API is the fallback. */
async function copyText(text: string): Promise<boolean> {
  const active = document.activeElement as HTMLElement | null;
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    active?.focus();
    if (ok) return true;
  } catch {
    active?.focus();
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* both unavailable */
  }
  return false;
}

type Props = {
  listingId: string;
  title: string;
  /** Short messages ("Link copied") are shown by the page. */
  onNotice: (message: string) => void;
};

/** Share button: native sheet on phones, a small menu (copy link, WhatsApp, Facebook, X, SMS, email) on desktop. */
export default function ShareMenu({ listingId, title, onNotice }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const url = listingShareUrl(listingId);
  const text = `Check out ${title} on Rent Your Ride`;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const copy = async () => {
    setOpen(false);
    const ok = await copyText(url);
    onNotice(ok ? 'Link copied' : `Copy this link: ${url}`);
  };

  const nativeShare = async () => {
    setOpen(false);
    try {
      await navigator.share({ title, text, url });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      await copy();
    }
  };

  const onClick = () => {
    if (isTouchDevice()) {
      void (typeof navigator.share === 'function' ? nativeShare() : copy());
      return;
    }
    setOpen((o) => !o);
  };

  const targets = [
    { label: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, external: true },
    { label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, external: true },
    {
      label: 'X',
      href: `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
      external: true,
    },
    { label: 'Text message', href: `sms:?&body=${encodeURIComponent(`${text} ${url}`)}`, external: false },
    {
      label: 'Email',
      href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${text}\n\n${url}`)}`,
      external: false,
    },
  ];

  return (
    <div className="ld-share" ref={ref}>
      <IconButton label="Share" onClick={onClick} aria-haspopup="menu" aria-expanded={open}>
        <ShareIcon size={20} />
      </IconButton>
      {open ? (
        <div className="ld-share__menu" role="menu">
          <button type="button" role="menuitem" className="ld-share__item" onClick={() => void copy()}>
            Copy link
          </button>
          {targets.map((t) => (
            <a
              key={t.label}
              role="menuitem"
              className="ld-share__item"
              href={t.href}
              {...(t.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              onClick={() => setOpen(false)}
            >
              {t.label}
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}
