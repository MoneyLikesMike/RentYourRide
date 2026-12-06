import { useState, type FormEvent } from 'react';
import { apiFetch } from '../../api/http';
import { useAuth } from '../../auth/AuthContext';
import Button from '../ui/Button';
import Illustration from '../ui/Illustration';
import Skeleton from '../ui/Skeleton';
import TextField from '../ui/TextField';
import { CheckIcon } from '../ui/icons';

export function ResultsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="fb-grid" aria-busy="true" aria-label="Loading rides">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="fb-skel">
          <Skeleton height={260} radius={28} />
        </div>
      ))}
    </div>
  );
}

export function NoResults({ onClear, onChangeDates, canClear }: { onClear: () => void; onChangeDates: () => void; canClear: boolean }) {
  return (
    <section className="fb-state" aria-live="polite">
      <Illustration name="noRides" size={168} />
      <h2 className="fb-state__title">No rides match</h2>
      <p className="fb-state__text">Try other dates or remove a filter.</p>
      <div className="fb-state__actions">
        {canClear ? <Button onClick={onClear}>Clear filters</Button> : null}
        <Button variant="secondary" onClick={onChangeDates}>Change dates</Button>
      </div>
    </section>
  );
}

/** "Not in [city] yet": ask for the city, or list a ride there. Uses the same endpoint as the app. */
export function CityNotServed({ city, province, onListRide, onSearchAnother }: { city: string; province: string; onListRide: () => void; onSearchAnother: () => void }) {
  const { user, isAuthenticated } = useAuth();
  const accountEmail = typeof user?.email === 'string' ? user.email.trim() : '';
  const [email, setEmail] = useState(accountEmail);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const address = (accountEmail || email).trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) {
      setError('Enter a valid email so we can tell you.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      await apiFetch('v1/city-requests', {
        method: 'POST',
        auth: isAuthenticated,
        json: { city, province, email: address },
      });
      setSent(true);
    } catch {
      setError('We couldn’t send that. Try again, or email support@rentyourride.ca.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="fb-state fb-state--city">
      <Illustration name="cityNotServed" size={168} />
      <h2 className="fb-state__title">Not in {city || 'this city'} yet</h2>
      <p className="fb-state__text">We need hosts here first. Ask us to come, or be the first to list a ride.</p>
      <div className="fb-notify">
        {sent ? (
          <div className="fb-notify__thanks" role="status">
            <span className="fb-notify__check"><CheckIcon size={16} /></span>
            <span>
              <b>Thanks, we got it</b>
              <span>We’ll email you when Rent Your Ride comes to {city}.</span>
            </span>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <h3>Want us in {city}?</h3>
            <p>Tell us and we’ll email you the moment rides arrive.</p>
            {accountEmail ? null : (
              <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error ?? undefined} />
            )}
            {accountEmail && error ? <p className="fb-notify__error" role="alert">{error}</p> : null}
            <Button type="submit" full loading={sending}>
              Bring Rent Your Ride to {city}
            </Button>
          </form>
        )}
      </div>
      <div className="fb-state__actions">
        <Button variant="secondary" onClick={onListRide}>List my ride here</Button>
        <Button variant="link" onClick={onSearchAnother}>Search another city</Button>
      </div>
    </section>
  );
}
