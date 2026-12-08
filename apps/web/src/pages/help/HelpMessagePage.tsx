import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { fetchAllBookings, type BookingDto } from '../../api/bookings';
import { createSupportCase, uploadSupportPhoto } from '../../api/support';
import PageMeta, { SITE_ORIGIN } from '../../components/PageMeta';
import { withAuthBackground } from '../../auth/authModal';
import { useAuth } from '../../auth/AuthContext';
import { Button, ChipGroup, PageShell, TextField, useToast } from '../../components/ui';
import { COMPANY_PHONE_DISPLAY, MESSAGE_US_TOPICS } from '../../constants/helpTopics';
import { tripCardTitle } from '../../utils/activeGuestTrip';
import { trackEvent } from '../../utils/analytics';

const TOPIC_LABELS = Object.fromEntries(
  MESSAGE_US_TOPICS.map((t) => [t.key, t.label]),
) as Record<string, string>;

type SentState = { caseNumber: string };

export default function HelpMessagePage() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const [topic, setTopic] = useState<string>('trip');
  const [message, setMessage] = useState('');
  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [trips, setTrips] = useState<BookingDto[] | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<SentState | null>(null);

  const showTripPicker = topic === 'trip';

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchAllBookings()
      .then((rows) => {
        const endMs = (b: BookingDto) => {
          const raw =
            (b.bookingDates as { end?: number | string; endDate?: string } | undefined)?.end ??
            (b.bookingDates as { endDate?: string } | undefined)?.endDate ??
            b.updatedAt ??
            b.createdAt ??
            0;
          const n = typeof raw === 'number' ? raw : Date.parse(String(raw));
          return Number.isFinite(n) ? n : 0;
        };
        const sorted = [...rows].sort((a, b) => endMs(b) - endMs(a));
        setTrips(sorted.slice(0, 40));
      })
      .catch(() => setTrips([]));
  }, [isAuthenticated]);

  const tripOptions = useMemo(() => trips ?? [], [trips]);
  const canSend = message.trim().length >= 10 && !busy;

  const onLogin = () => {
    navigate('/login', {
      state: withAuthBackground(location, { from: '/help/message' }),
    });
  };

  const onPickPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setPhotos((prev) => [...prev, ...files].slice(0, 3));
    e.target.value = '';
  };

  const onSend = async () => {
    if (!canSend) return;
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const file of photos) {
        const uploaded = await uploadSupportPhoto(file);
        if (uploaded.url) urls.push(uploaded.url);
      }
      const res = await createSupportCase({
        topic: TOPIC_LABELS[topic] || topic,
        message: message.trim(),
        bookingId: showTripPicker && booking?.id ? booking.id : undefined,
        photoUrls: urls.length ? urls : undefined,
      });
      trackEvent('support_case_sent', { topic });
      setSent({ caseNumber: res.caseNumber });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send. Try again.';
      toast.show(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <PageShell>
        <PageMeta
          title="Message us | Help centre"
          canonical={`${SITE_ORIGIN}/help/message`}
        />
        <div className="mkt">
          <p className="mkt__eyebrow">
            <Link to="/help" style={{ color: 'inherit', textDecoration: 'none' }}>
              Help centre
            </Link>
          </p>
          <h1 className="mkt__title">Message us</h1>
          <p className="mkt__lead">Log in to send us a message. We&apos;ll bring you back here.</p>
          <Button onClick={onLogin}>Log in</Button>
        </div>
      </PageShell>
    );
  }

  if (sent) {
    return (
      <PageShell>
        <PageMeta title="Message sent | Help centre" />
        <div className="mkt">
          <h1 className="mkt__title">Message sent</h1>
          <p className="mkt__lead">
            Your case number is <strong>{sent.caseNumber}</strong>. We reply by email, usually
            within a few hours{user?.email ? `, at ${user.email}` : ''}.
          </p>
          <div className="mkt__actions">
            <Button href="/help" variant="secondary">
              Back to Help centre
            </Button>
          </div>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageMeta
        title="Message us | Help centre"
        description="Send a message to Rent Your Ride support with optional trip details and photos."
        canonical={`${SITE_ORIGIN}/help/message`}
      />
      <div className="mkt mkt-form">
        <p className="mkt__eyebrow">
          <Link to="/help" style={{ color: 'inherit', textDecoration: 'none' }}>
            Help centre
          </Link>
        </p>
        <h1 className="mkt__title">Message us</h1>
        <p className="mkt__lead">
          On a trip right now? Call {COMPANY_PHONE_DISPLAY}. Otherwise tell us what&apos;s going on.
        </p>

        <section className="mkt-card" style={{ gap: 16 }}>
          <div>
            <p style={{ margin: '0 0 8px', font: '800 15px/1.3 var(--ui-font)' }}>What&apos;s it about?</p>
            <ChipGroup
              label="Support topic"
              options={MESSAGE_US_TOPICS.map((t) => ({ value: t.key, label: t.label }))}
              value={topic}
              onChange={setTopic}
            />
          </div>

          {showTripPicker ? (
            <div>
              <p style={{ margin: '0 0 8px', font: '800 15px/1.3 var(--ui-font)' }}>Which trip?</p>
              {booking ? (
                <div className="mkt-card" style={{ padding: 12, flexDirection: 'row', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <strong>{tripCardTitle(booking)}</strong>
                    <p style={{ margin: '4px 0 0', font: '600 13px/1.4 var(--ui-font)', color: 'var(--ui-text-2)' }}>
                      Selected trip
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setBooking(null)}>
                    Change
                  </Button>
                </div>
              ) : trips === null ? (
                <p style={{ color: 'var(--ui-text-2)' }}>Loading trips…</p>
              ) : tripOptions.length === 0 ? (
                <p style={{ color: 'var(--ui-text-2)' }}>No trips on your account yet.</p>
              ) : (
                <ul className="mkt-article-list">
                  {tripOptions.map((trip) => (
                    <li key={trip.id}>
                      <button
                        type="button"
                        className="mkt-article-list"
                        style={{
                          width: '100%',
                          border: 0,
                          cursor: 'pointer',
                          textAlign: 'left',
                          font: '700 15px/1.35 var(--ui-font)',
                          padding: '14px 16px',
                          borderRadius: 16,
                          background: 'var(--ui-surface)',
                          boxShadow: 'var(--ui-shadow-card)',
                          color: 'var(--ui-text)',
                        }}
                        onClick={() => setBooking(trip)}
                      >
                        {tripCardTitle(trip)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          <TextField
            label="Message"
            multiline
            rows={6}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            hint="At least 10 characters"
          />

          <div>
            <p style={{ margin: '0 0 8px', font: '800 15px/1.3 var(--ui-font)' }}>
              Photos (optional, up to 3)
            </p>
            <div className="mkt-photo-grid">
              {photos.map((file, index) => (
                <div key={`${file.name}-${index}`} className="mkt-photo-thumb">
                  <img src={URL.createObjectURL(file)} alt="" />
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== index))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            {photos.length < 3 ? (
              <div className="mkt__actions" style={{ marginTop: 10 }}>
                <label className="ui-btn ui-btn--secondary ui-btn--sm" style={{ cursor: 'pointer' }}>
                  Add photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    onChange={onPickPhotos}
                  />
                </label>
              </div>
            ) : null}
          </div>

          <Button full loading={busy} disabled={!canSend} onClick={onSend}>
            Send message
          </Button>
        </section>
      </div>
    </PageShell>
  );
}