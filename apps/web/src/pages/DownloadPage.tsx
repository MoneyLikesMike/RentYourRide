import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { PageShell } from '../components/ui';
import { AppStoreBadge } from '../components/StoreBadges';
import { APP_STORE_URL } from '../constants/appStore';
import { trackEvent } from '../utils/analytics';

const FEATURES = [
  {
    title: 'Guided check-in',
    text: 'Outlines show each photo. Sign and go in about 5 minutes.',
  },
  {
    title: 'Live updates',
    text: 'Pushes for requests, messages, reminders and payouts.',
  },
  {
    title: 'Messages',
    text: 'Photos, pickup spots, read receipts and quick replies.',
  },
  {
    title: 'Hosting on the go',
    text: 'Accept requests, block days and see payouts.',
  },
] as const;

export default function DownloadPage() {
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(APP_STORE_URL)}`;

  return (
    <PageShell>
      <PageMeta
        title="Get the Rent Your Ride app | iPhone"
        description="Book, message, check in with guided photos and get trip updates. Everything works on the website too."
        canonical={`${SITE_ORIGIN}/download`}
        jsonLd={breadcrumbLd([{ name: 'Get the app', path: '/download' }])}
      />
      <div className="mkt">
        <header className="mkt__hero">
          <p className="mkt__eyebrow">Get the app</p>
          <h1 className="mkt__title">
            Rent Your Ride, <span className="mkt-mark">in your pocket</span>.
          </h1>
          <p className="mkt__lead">
            Book, message, check in with guided photos and get trip updates as they happen.
            Everything works on the website too.
          </p>
        </header>

        <div className="mkt-grid-2">
          <div className="mkt-card mkt-download-cta">
            <h2>Scan to get the app</h2>
            <p>Opens the App Store on your iPhone. (Android isn’t available yet.)</p>
            <img
              src={qrSrc}
              alt="QR code that opens the Rent Your Ride App Store listing"
              width={220}
              height={220}
              style={{ borderRadius: 16 }}
            />
            <a
              href={APP_STORE_URL}
              aria-label="Download on the App Store"
              onClick={() => trackEvent('cta_click', { page: 'download', cta: 'download' })}
            >
              <AppStoreBadge />
            </a>
          </div>
          <div className="mkt-topic-grid">
            {FEATURES.map((f) => (
              <div key={f.title} className="mkt-card">
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
