import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { fetchAllBookings } from '../api/bookings';
import { payoutsAccountStatus } from '../api/payouts';
import { getCrispSignature, getMe, type MeUser } from '../api/users';
import { buildCrispSession } from '../utils/crispSession';
import '../styles/crisp.css';

declare global {
  interface Window {
    $crisp?: unknown[];
    CRISP_WEBSITE_ID?: string;
  }
}

const SCRIPT_SRC = 'https://client.crisp.chat/l.js';

function crispWebsiteId(): string {
  return import.meta.env.VITE_CRISP_WEBSITE_ID?.trim() || '';
}

export function isCrispConfigured(): boolean {
  return Boolean(crispWebsiteId());
}

/** Open the Crisp chatbox (no-op if Crisp isn’t loaded yet). `message` fills the composer. */
export function openCrispChat(message?: string): void {
  if (!isCrispConfigured()) return;
  window.$crisp = window.$crisp || [];
  if (message) window.$crisp.push(['set', 'message:text', [message]]);
  document.documentElement.classList.add('ryr-crisp-open');
  window.$crisp.push(['do', 'chat:open']);
}

function pushCrisp(...args: unknown[]) {
  window.$crisp = window.$crisp || [];
  window.$crisp.push(args);
}

/**
 * Crisp opens its chatbox on page load for some visitors. Close it so the launcher is the only entry
 * point. The "Questions? Chat with us" welcome card beside the closed launcher is hidden in crisp.css.
 */
function keepLauncherOnly() {
  pushCrisp('on', 'session:loaded', () => {
    if (!document.documentElement.classList.contains('ryr-crisp-open')) pushCrisp('do', 'chat:close');
  });
  pushCrisp('do', 'chat:close');
}

/** An open chat stays visible over dialogs (help is often asked for from one); only the launcher hides. */
function trackChatOpen() {
  const root = document.documentElement;
  pushCrisp('on', 'chat:opened', () => root.classList.add('ryr-crisp-open'));
  pushCrisp('on', 'chat:closed', () => root.classList.remove('ryr-crisp-open'));
}

const OVERLAY_SELECTOR = '[role="dialog"], [aria-modal="true"]';

/**
 * Adds `ryr-overlay-open` to <html> while a dialog, drawer or sheet is open, so CSS can hide the
 * Crisp launcher underneath it. Crisp's own widget is ignored.
 */
function watchOverlays(): () => void {
  const root = document.documentElement;
  const sync = () => {
    const open = Array.from(document.querySelectorAll(OVERLAY_SELECTOR)).some(
      (el) => !el.closest('#crisp-chatbox'),
    );
    root.classList.toggle('ryr-overlay-open', open);
  };
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['role', 'aria-modal', 'hidden', 'open', 'style', 'class'],
  });
  return () => {
    observer.disconnect();
    root.classList.remove('ryr-overlay-open');
  };
}

/**
 * Pages with a sticky bottom bar on phones (Continue, Show N rides, Book). On phone widths the
 * Crisp launcher would cover the bar's buttons, so it's hidden while the page is mounted.
 */
export function useCrispAvoidBottomBar(): void {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('ryr-avoid-bottom');
    return () => root.classList.remove('ryr-avoid-bottom');
  }, []);
}

function applyCrispSession(payload: ReturnType<typeof buildCrispSession>) {
  if (payload.nickname) {
    pushCrisp('set', 'user:nickname', [payload.nickname]);
  }
  if (payload.email) {
    if (payload.signature) {
      pushCrisp('set', 'user:email', [payload.email, payload.signature]);
    } else {
      pushCrisp('set', 'user:email', [payload.email]);
    }
  }
  if (payload.avatarUrl) {
    pushCrisp('set', 'user:avatar', [payload.avatarUrl]);
  }
  if (payload.phone) {
    pushCrisp('set', 'user:phone', [payload.phone]);
  }
  pushCrisp('set', 'session:segments', [payload.segments]);
  for (const [key, value] of Object.entries(payload.data)) {
    if (value) pushCrisp('set', 'session:data', [key, value]);
  }
}

function resetCrispSession() {
  pushCrisp('do', 'session:reset');
}

/**
 * Loads the Crisp chat widget once website-wide when VITE_CRISP_WEBSITE_ID is set.
 * Syncs §11 session data for signed-in users; resets on log out.
 */
export default function CrispChat() {
  const { user, isAuthenticated, refreshProfile } = useAuth();
  const location = useLocation();
  const websiteId = crispWebsiteId();
  const path = location.pathname;
  const onMessages = path === '/messages' || path.startsWith('/messages/');
  const onAccountPhoneSurface =
    path.startsWith('/profile') || path.startsWith('/notifications');
  const hadSessionRef = useRef(false);
  const syncKeyRef = useRef('');

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      const phone = window.matchMedia('(max-width: 767px)').matches;
      root.classList.toggle('ryr-hide-crisp', onMessages || (phone && onAccountPhoneSurface));
    };
    sync();
    const mq = window.matchMedia('(max-width: 767px)');
    mq.addEventListener('change', sync);
    return () => {
      mq.removeEventListener('change', sync);
      root.classList.remove('ryr-hide-crisp');
    };
  }, [onMessages, onAccountPhoneSurface]);

  useEffect(() => {
    if (!websiteId || typeof document === 'undefined') return;

    window.$crisp = window.$crisp || [];
    window.CRISP_WEBSITE_ID = websiteId;

    if (!document.querySelector(`script[src="${SCRIPT_SRC}"]`)) {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    keepLauncherOnly();
    trackChatOpen();
  }, [websiteId]);

  useEffect(() => {
    if (!websiteId || typeof document === 'undefined') return;
    return watchOverlays();
  }, [websiteId]);

  useEffect(() => {
    if (!websiteId) return;

    if (!isAuthenticated || !user?.id) {
      if (hadSessionRef.current) {
        hadSessionRef.current = false;
        syncKeyRef.current = '';
        resetCrispSession();
      }
      return;
    }

    let cancelled = false;
    const run = async () => {
      try {
        const [me, bookings, payoutStatus, sig] = await Promise.all([
          getMe().catch(() => null as MeUser | null),
          fetchAllBookings().catch(() => []),
          payoutsAccountStatus().catch(() => null),
          getCrispSignature().catch(() => ({ email: null, signature: null })),
        ]);
        if (cancelled) return;
        const profile = me || ({
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: user.fullName,
          role: user.role,
          phone: user.phone,
          avatarUrl: user.avatarUrl,
          licenseVerified: user.licenseVerified,
        } as MeUser);
        const payload = buildCrispSession({
          me: profile,
          bookings,
          payoutsEnabled: payoutStatus?.payoutsEnabled ?? null,
          signature: sig.signature,
        });
        const key = JSON.stringify({
          id: profile.id,
          email: payload.email,
          segments: payload.segments,
          data: payload.data,
          sig: !!payload.signature,
        });
        if (key === syncKeyRef.current) return;
        syncKeyRef.current = key;
        hadSessionRef.current = true;
        applyCrispSession(payload);
      } catch {
        /* Crisp session sync is best-effort */
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    websiteId,
    isAuthenticated,
    user?.id,
    user?.email,
    user?.phone,
    user?.licenseVerified,
    user?.fullName,
    user?.firstName,
    user?.lastName,
    user?.avatarUrl,
    location.pathname,
    refreshProfile,
  ]);

  return null;
}
