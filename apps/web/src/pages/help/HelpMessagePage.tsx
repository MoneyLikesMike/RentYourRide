import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { fetchAllBookings, type BookingDto } from '../../api/bookings';
import { createSupportCase, uploadSupportPhoto } from '../../api/support';
import PageMeta, { SITE_ORIGIN } from '../../components/PageMeta';
import { withAuthBackground } from '../../auth/authModal';
import { useAuth } from '../../auth/AuthContext';
import { Button, ChipGroup, PageShell, TextField, useToast } from '../../components/ui';
import { COMPANY_PHONE_DISPLAY, MESSAGE_US_TOPICS } from '../../constants/helpTopics';
import { partitionSupportTrips, supportTripLabel } from '../../utils/supportTripPicker';
import { trackEvent } from '../../utils/analytics';

const TOPIC_LABELS = Object.fromEntries(
  MESSAGE_US_TOPICS.map((t) => [t.key, t.label]),
) as Record<string, string>;

type SentState = { caseNumber: string };

function formatCaseNumber(caseNumber: string): string {
  const digits = String(caseNumber || '')
    .replace(/^RYR-/i, '')
    .trim();
  return digits ? `Case #${digits}` : 'Case';
}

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
  const [showOlder, setShowOlder] = useState(false);
  const [olderQuery, setOlderQuery] = useState('');

  const showTripPicker = topic === 'trip';
  const userId = user?.id;

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchAllBookings()
      .then((rows) => setTrips(Array.isArray(rows) ? rows : []))
      .catch(() => setTrips([]));
  }, [isAuthenticated]);

  const { primary, rest } = useMemo(
    () => partitionSupportTrips(trips ?? []),
    [trips],
  );

  const olderFiltered = useMemo(() => {
    const q = olderQuery.trim().toLowerCase();
    if (!q) return rest;
    return rest.filter((trip) =>
      supportTripLabel(trip, userId).toLowerCase().includes(q),
    );
  }, [rest, olderQuery, userId]);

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

  const selectTrip = (trip: BookingDto) => {
    setBooking(trip);
    setShowOlder(false);
    setOlderQuery('');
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
            <strong>{formatCaseNumber(sent.caseNumber)}</strong>. We&apos;ll reply in chat here
            {user?.email ? (
              <>
                , and by email at <strong>{user.email}</strong>
              </>
            ) : null}
            .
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
              onChange={(next) => {
                setTopic(next);
                if (next !== 'trip') {
                  setBooking(null);
                  setShowOlder(false);
                }
              }}
            />
          </div>

          {showTripPicker ? (
            <div>
              <p style={{ margin: '0 0 8px', font: '800 15px/1.3 var(--ui-font)' }}>Which trip?</p>
              {booking ? (
                <div className="mkt-card" style={{ padding: 12, flexDirection: 'row', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <strong>{supportTripLabel(booking, userId)}</strong>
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
              ) : primary.length === 0 && rest.length === 0 ? (
                <p style={{ color: 'var(--ui-text-2)' }}>No trips on your account yet.</p>
              ) : (
                <>
                  <ul className="mkt-trip-pick">
                    {primary.map((trip) => (
                      <li key={trip.id}>
                        <button type="button" onClick={() => selectTrip(trip)}>
                          {supportTripLabel(trip, userId)}
                        </button>
                      </li>
                    ))}
                    {rest.length > 0 ? (
                      <li>
                        <button
                          type="button"
                          className="mkt-trip-pick__other"
                          onClick={() => setShowOlder((v) => !v)}
                          aria-expanded={showOlder}
                        >
                          Another trip
                        </button>
                      </li>
                    ) : null}
                  </ul>
                  {showOlder ? (
                    <div className="mkt-trip-search">
                      <label className="ui-sr-only" htmlFor="support-trip-search">
                        Search older trips
                      </label>
                      <input
                        id="support-trip-search"
                        type="search"
                        placeholder="Search by car or dates"
                        value={olderQuery}
                        onChange={(e) => setOlderQuery(e.target.value)}
                        autoComplete="off"
                      />
                      {olderFiltered.length === 0 ? (
                        <p style={{ color: 'var(--ui-text-2)', margin: '8px 0 0' }}>No matching trips.</p>
                      ) : (
                        <ul className="mkt-trip-pick mkt-trip-pick--nested">
                          {olderFiltered.map((trip) => (
                            <li key={trip.id}>
                              <button type="button" onClick={() => selectTrip(trip)}>
                                {supportTripLabel(trip, userId)}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : null}
                </>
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
