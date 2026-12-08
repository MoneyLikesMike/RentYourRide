import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  createHostListing,
  decodeVin,
  draftToListingBody,
  emptyListRideDraft,
  getHostListing,
  listingToDraft,
  patchHostListing,
  syncHostListingMedia,
  type ListRideDraft,
} from '../../api/hostListings';
import { CAR_FEATURE_LABELS } from '../../api/listings';
import { isPayoutAccountReady, payoutsAccountStatus } from '../../api/payouts';
import GetPaidGate from '../../components/GetPaidGate';
import PlacesAutocomplete from '../../components/PlacesAutocomplete';
import ProfileLayout from '../../components/ProfileLayout';
import { Button, Note, Skeleton, TextField, Toggle } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { formatCadMoney } from '../../utils/formatMoney';
import { isValidVin, normalizeVin } from '../../utils/vin';

const STEPS = [
  { key: 'ride', label: 'Your ride' },
  { key: 'photos', label: 'Photos and video' },
  { key: 'describe', label: 'Describe it' },
  { key: 'price', label: 'Price' },
  { key: 'extras', label: 'Extras and delivery' },
  { key: 'hours', label: 'Hours and availability' },
  { key: 'book', label: 'How guests book' },
  { key: 'paid', label: 'Get paid' },
] as const;

const PHOTO_SLOTS = [
  'Front',
  'Back',
  'Driver side',
  'Passenger side',
  'Front interior',
  'Back interior',
] as const;

const NOTICE_OPTIONS = [
  { label: 'Right away', value: 0 },
  { label: '30 min', value: 30 },
  { label: '1 h', value: 60 },
  { label: '3 h', value: 180 },
  { label: '12 h', value: 720 },
  { label: '1 day', value: 1440 },
  { label: '2 days', value: 2880 },
];

const TURNOVER_OPTIONS = [
  { label: 'None', value: 0 },
  { label: '1 h', value: 60 },
  { label: '2 h', value: 120 },
  { label: '3 h', value: 180 },
  { label: 'Next day', value: -1 },
];

const FEATURE_KEYS = Object.keys(CAR_FEATURE_LABELS);

function photoPreview(item: File | string | null): string | null {
  if (!item) return null;
  if (typeof item === 'string') return item;
  return URL.createObjectURL(item);
}

function guestDaily(price: number): number {
  return Math.round(price * 1.1 * 100) / 100;
}

function hostDaily(price: number): number {
  return Math.round(price * 0.75 * 100) / 100;
}

export default function ListRideWizardPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { listingId: routeId, step: stepParam } = useParams<{
    listingId?: string;
    step?: string;
  }>();
  const step = Math.min(8, Math.max(1, Number(stepParam) || 1));
  const [listingId, setListingId] = useState(routeId || '');
  const [draft, setDraft] = useState<ListRideDraft>(() => emptyListRideDraft());
  const [loading, setLoading] = useState(Boolean(routeId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vinBusy, setVinBusy] = useState(false);
  const [vinNote, setVinNote] = useState<string | null>(null);
  const [payoutReady, setPayoutReady] = useState(false);

  const patch = useCallback((partial: Partial<ListRideDraft>) => {
    setDraft((prev) => ({ ...prev, ...partial }));
  }, []);

  useEffect(() => {
    if (!routeId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getHostListing(routeId)
      .then((listing) => {
        if (cancelled) return;
        setListingId(listing.id);
        setDraft(listingToDraft(listing));
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load draft');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [routeId]);

  useEffect(() => {
    payoutsAccountStatus()
      .then((status) => setPayoutReady(isPayoutAccountReady(status)))
      .catch(() => setPayoutReady(false));
  }, []);

  const goStep = (next: number) => {
    const id = listingId || routeId;
    if (!id) {
      navigate(`/list-your-ride`);
      return;
    }
    navigate(`/list-your-ride/${encodeURIComponent(id)}/${next}`);
  };

  const persist = async (draftStep: number, bodyExtra: Record<string, unknown> = {}) => {
    setSaving(true);
    setError(null);
    try {
      const body = {
        ...draftToListingBody(draft, { includeAvailability: !listingId }),
        draftStep,
        ...bodyExtra,
      };
      if (!listingId) {
        const created = await createHostListing(body);
        setListingId(created.id);
        await syncHostListingMedia(created.id, draft).catch(() => undefined);
        navigate(`/list-your-ride/${encodeURIComponent(created.id)}/${Math.min(8, draftStep + 1)}`, {
          replace: true,
        });
        return created.id;
      }
      await patchHostListing(listingId, body);
      if (draftStep === 2 || draft.photos.some((p) => p instanceof File) || draft.video instanceof File) {
        await syncHostListingMedia(listingId, draft).catch(() => undefined);
      }
      return listingId;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const continueNext = async () => {
    try {
      const id = await persist(step);
      if (!id) return;
      if (step >= 8) {
        navigate(`/hosting/rides/${encodeURIComponent(id)}`);
        return;
      }
      goStep(step + 1);
    } catch {
      /* error shown */
    }
  };

  const lookUpVin = async () => {
    const vin = normalizeVin(draft.vin);
    if (!isValidVin(vin)) {
      setVinNote('Enter a valid 17-character VIN');
      return;
    }
    setVinBusy(true);
    setVinNote(null);
    try {
      const result = await decodeVin(vin);
      if (result.exists) {
        setVinNote(result.message || 'That VIN is already listed.');
        return;
      }
      const vd = result.vehicleData || {};
      patch({
        vin,
        make: String(vd.make || draft.make),
        model: String(vd.model || draft.model),
        year: String(vd.year || draft.year),
        vehicleType: String(vd.vehicleType || draft.vehicleType || 'SUV'),
        transmission: String(vd.transmission || draft.transmission),
        fuelType: String(vd.fuelType || draft.fuelType),
        trim: String(vd.trim || draft.trim),
        vehicleData: { ...(draft.vehicleData || {}), ...vd, vin },
      });
      setVinNote('Found — details filled in below.');
    } catch (err) {
      setVinNote(err instanceof Error ? err.message : 'Could not look up VIN');
    } finally {
      setVinBusy(false);
    }
  };

  const previewName = [draft.year, draft.make, draft.model].filter(Boolean).join(' ') || 'Your ride';
  const price = Number(draft.pricePerDay) || 0;
  const cover = useMemo(() => {
    const first = draft.photos.find(Boolean) || null;
    return photoPreview(first);
  }, [draft.photos]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: '/list-your-ride' }} />;
  }

  if (loading) {
    return (
      <ProfileLayout title="List your ride">
        {() => (
          <div className="lyr-w5" aria-busy="true">
            <Skeleton height={36} width="40%" />
            <Skeleton height={280} />
          </div>
        )}
      </ProfileLayout>
    );
  }

  return (
    <ProfileLayout title="List your ride">
    {() => (
    <div className="lyr-w5">
      <div className="lyr-w5__shell">
        <aside className="lyr-w5__rail" aria-label="List your ride steps">
          <Link to="/hosting" className="lyr-w5__exit">
            Save and exit
          </Link>
          <p className="lyr-w5__saved">Saved as you go</p>
          <ol className="lyr-w5__steps">
            {STEPS.map((item, index) => {
              const n = index + 1;
              const done = n < step;
              const current = n === step;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    className={`lyr-w5__step${done ? ' is-done' : ''}${current ? ' is-current' : ''}`}
                    onClick={() => listingId && goStep(n)}
                    disabled={!listingId && n > 1}
                  >
                    <span className="lyr-w5__step-n">{done ? '✓' : n}</span>
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>

        <main className="lyr-w5__main">
          <div className="lyr-w5__phone-head acct-phone-only">
            <div className="lyr-w5__phone-top">
              <span>
                Step {step} of 8 · {STEPS[step - 1].label}
              </span>
              <Link to="/hosting">Save and exit</Link>
            </div>
            <div className="lyr-w5__bars" aria-hidden>
              {STEPS.map((_, i) => (
                <span key={STEPS[i].key} className={i < step ? 'is-done' : ''} />
              ))}
            </div>
          </div>

          <h1 className="acct-title lyr-w5__title">{STEPS[step - 1].label}</h1>

          {error ? (
            <Note tone="error" title="Couldn’t save">
              <p>{error}</p>
            </Note>
          ) : null}

          {step === 1 ? (
            <section className="lyr-w5__section">
              <p className="acct-muted">Look up the VIN, then confirm the details and pickup spot.</p>
              <div className="lyr-w5__row">
                <TextField
                  label="VIN"
                  value={draft.vin}
                  onChange={(e) => patch({ vin: normalizeVin(e.target.value) })}
                  maxLength={17}
                />
                <Button variant="secondary" loading={vinBusy} onClick={() => void lookUpVin()}>
                  Look up
                </Button>
              </div>
              {vinNote ? <p className="acct-muted">{vinNote}</p> : null}
              <div className="lyr-w5__grid2">
                <TextField label="Year" value={draft.year} onChange={(e) => patch({ year: e.target.value })} />
                <TextField label="Make" value={draft.make} onChange={(e) => patch({ make: e.target.value })} />
                <TextField label="Model" value={draft.model} onChange={(e) => patch({ model: e.target.value })} />
                <TextField
                  label="Type"
                  value={draft.vehicleType}
                  onChange={(e) => patch({ vehicleType: e.target.value })}
                />
                <TextField
                  label="Transmission"
                  value={draft.transmission}
                  onChange={(e) => patch({ transmission: e.target.value })}
                />
                <TextField
                  label="Fuel"
                  value={draft.fuelType}
                  onChange={(e) => patch({ fuelType: e.target.value })}
                />
                <TextField label="Colour" value={draft.color} onChange={(e) => patch({ color: e.target.value })} />
                <TextField
                  label="Licence plate"
                  value={draft.licensePlate}
                  onChange={(e) => patch({ licensePlate: e.target.value.toUpperCase() })}
                />
              </div>
              <p className="acct-muted">Licence plate is never shown to guests. It goes on the rental agreement.</p>
              <label className="lyr-w5__check">
                <input
                  type="checkbox"
                  checked={draft.neverHadSalvageTitle}
                  onChange={(e) => patch({ neverHadSalvageTitle: e.target.checked })}
                />
                This ride has never had a salvage title
              </label>
              <label className="lyr-w5__field">
                <span>Pickup address</span>
                <PlacesAutocomplete
                  value={draft.pickupAddress}
                  onChange={(text) =>
                    patch({
                      pickupAddress: text,
                      city: '',
                      latitude: null,
                      longitude: null,
                    })
                  }
                  onPlaceSelected={(place) =>
                    patch({
                      pickupAddress: place.query || draft.pickupAddress,
                      city: place.city || draft.city,
                      country: place.country || draft.country,
                      latitude: place.latitude ?? null,
                      longitude: place.longitude ?? null,
                    })
                  }
                  placeholder="Address"
                />
              </label>
            </section>
          ) : null}

          {step === 2 ? (
            <section className="lyr-w5__section">
              <p className="acct-muted">Six guided photos — slot 1 is the cover. Then add more or a short muted video.</p>
              <div className="lyr-w5__slots">
                {PHOTO_SLOTS.map((label, index) => {
                  const item = draft.photos[index] || null;
                  const src = photoPreview(item);
                  return (
                    <label key={label} className="lyr-w5__slot">
                      {src ? <img src={src} alt="" /> : <span>{label}</span>}
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const next = [...draft.photos];
                          while (next.length < 6) next.push(null);
                          next[index] = file;
                          patch({ photos: next });
                          e.target.value = '';
                        }}
                      />
                    </label>
                  );
                })}
              </div>
              <label className="lyr-w5__add-more">
                Add more photos
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    if (!files.length) return;
                    patch({ photos: [...draft.photos.filter(Boolean), ...files] });
                    e.target.value = '';
                  }}
                />
              </label>
              <label className="lyr-w5__add-more">
                {draft.video ? 'Replace video' : 'Add a video (up to 30 s)'}
                <input
                  type="file"
                  accept="video/*"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    patch({ video: file });
                    e.target.value = '';
                  }}
                />
              </label>
            </section>
          ) : null}

          {step === 3 ? (
            <section className="lyr-w5__section">
              <label className="lyr-w5__field">
                <span>Description</span>
                <textarea
                  value={draft.description}
                  maxLength={1000}
                  rows={6}
                  onChange={(e) => patch({ description: e.target.value.slice(0, 1000) })}
                  placeholder="Describe to guests why your ride is so special."
                />
                <span className="acct-muted">{draft.description.length}/1000</span>
              </label>
              <h3 className="lyr-w5__subhead">Car features</h3>
              <div className="lyr-w5__features">
                {FEATURE_KEYS.map((key) => {
                  const on = draft.carFeatures.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`lyr-w5__chip${on ? ' is-on' : ''}`}
                      onClick={() =>
                        patch({
                          carFeatures: on
                            ? draft.carFeatures.filter((k) => k !== key)
                            : [...draft.carFeatures, key],
                        })
                      }
                    >
                      {CAR_FEATURE_LABELS[key] || key}
                    </button>
                  );
                })}
              </div>
              <label className="lyr-w5__field">
                <span>Check-in instructions</span>
                <textarea
                  value={draft.checkInInstructions}
                  rows={3}
                  onChange={(e) => patch({ checkInInstructions: e.target.value })}
                  placeholder="Guests see these after you accept."
                />
              </label>
              <label className="lyr-w5__field">
                <span>Check-out instructions</span>
                <textarea
                  value={draft.checkOutInstructions}
                  rows={3}
                  onChange={(e) => patch({ checkOutInstructions: e.target.value })}
                />
              </label>
            </section>
          ) : null}

          {step === 4 ? (
            <section className="lyr-w5__section">
              <div className="lyr-w5__switch-row">
                <div>
                  <b>Smart pricing</b>
                  <p className="acct-muted">Keeps you competitive. You can change it any time.</p>
                </div>
                <Toggle
                  checked={draft.smartPricingOn}
                  label="Smart pricing"
                  onChange={(checked) => patch({ smartPricingOn: checked })}
                />
              </div>
              {!draft.smartPricingOn ? (
                <TextField
                  label="Daily price"
                  value={draft.pricePerDay}
                  onChange={(e) => patch({ pricePerDay: e.target.value.replace(/[^0-9.]/g, '') })}
                />
              ) : (
                <div className="lyr-w5__grid2">
                  <TextField
                    label="Never below / day"
                    value={draft.smartFloor}
                    onChange={(e) => patch({ smartFloor: e.target.value.replace(/[^0-9.]/g, '') })}
                  />
                  <TextField
                    label="Never above / day"
                    value={draft.smartCeiling}
                    onChange={(e) => patch({ smartCeiling: e.target.value.replace(/[^0-9.]/g, '') })}
                  />
                  <TextField
                    label="Base daily price"
                    value={draft.pricePerDay}
                    onChange={(e) => patch({ pricePerDay: e.target.value.replace(/[^0-9.]/g, '') })}
                  />
                </div>
              )}
              <h3 className="lyr-w5__subhead">Longer trips cost less</h3>
              <div className="lyr-w5__grid2">
                <TextField
                  label="Weekly · 7+ days"
                  value={draft.weeklyDiscount}
                  onChange={(e) => patch({ weeklyDiscount: e.target.value })}
                />
                <TextField
                  label="Monthly · 30+ days"
                  value={draft.monthlyDiscount}
                  onChange={(e) => patch({ monthlyDiscount: e.target.value })}
                />
              </div>
              <h3 className="lyr-w5__subhead">Kilometres</h3>
              <div className="lyr-w5__chips">
                {['100 km', '200 km', '300 km', '400 km'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`lyr-w5__chip${draft.dailyKm === opt ? ' is-on' : ''}`}
                    onClick={() => patch({ dailyKm: opt })}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <TextField
                label="Each extra kilometre"
                value={String(draft.kmOverageFee)}
                onChange={(e) => patch({ kmOverageFee: Number(e.target.value) || 0 })}
              />
              <div className="lyr-w5__earn">
                <div>
                  <span className="acct-muted">Guests see</span>
                  <b>{formatCadMoney(guestDaily(price))} / day</b>
                  <span className="acct-muted">Plus the 10% trip fee</span>
                </div>
                <div>
                  <span className="acct-muted">You earn</span>
                  <b>{formatCadMoney(hostDaily(price))} / day</b>
                  <span className="acct-muted">After the 25% Rent Your Ride fee</span>
                </div>
              </div>
            </section>
          ) : null}

          {step === 5 ? (
            <section className="lyr-w5__section">
              <div className="lyr-w5__switch-row">
                <div>
                  <b>Delivery</b>
                  <p className="acct-muted">One price both ways. Paid to you in full.</p>
                </div>
                <Toggle
                  checked={draft.deliveryEnabled}
                  label="Delivery"
                  onChange={(checked) => patch({ deliveryEnabled: checked })}
                />
              </div>
              {draft.deliveryEnabled ? (
                <>
                  <TextField
                    label="Delivery price"
                    value={draft.deliveryPrice}
                    onChange={(e) => patch({ deliveryPrice: e.target.value.replace(/[^0-9.]/g, '') })}
                  />
                  <div className="lyr-w5__chips">
                    {[5, 10, 15, 25].map((km) => (
                      <button
                        key={km}
                        type="button"
                        className={`lyr-w5__chip${draft.deliveryRadiusKm === km ? ' is-on' : ''}`}
                        onClick={() => patch({ deliveryRadiusKm: km })}
                      >
                        {km} km
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              {(
                [
                  ['extrasFuelOn', 'extrasFuelPrice', 'Prepaid fuel'],
                  ['extrasUnlimitedKmOn', 'extrasUnlimitedKmPrice', 'Unlimited kilometres'],
                  ['extrasCleaningOn', 'extrasCleaningPrice', 'Prepaid cleaning'],
                ] as const
              ).map(([onKey, priceKey, label]) => (
                <div key={onKey} className="lyr-w5__extra">
                  <div className="lyr-w5__switch-row">
                    <div>
                      <b>{label}</b>
                      <p className="acct-muted">Paid to you in full.</p>
                    </div>
                    <Toggle
                      checked={Boolean(draft[onKey])}
                      label={label}
                      onChange={(checked) => patch({ [onKey]: checked })}
                    />
                  </div>
                  {draft[onKey] ? (
                    <TextField
                      label="Price"
                      value={String(draft[priceKey])}
                      onChange={(e) =>
                        patch({ [priceKey]: e.target.value.replace(/[^0-9.]/g, '') })
                      }
                    />
                  ) : null}
                </div>
              ))}
            </section>
          ) : null}

          {step === 6 ? (
            <section className="lyr-w5__section">
              <h3 className="lyr-w5__subhead">Pickup and return hours</h3>
              <div className="lyr-w5__chips">
                {(
                  [
                    ['always', 'Open 24 hours'],
                    ['set', 'Set hours'],
                    ['by_day', 'By day'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`lyr-w5__chip${draft.hoursMode === value ? ' is-on' : ''}`}
                    onClick={() => patch({ hoursMode: value })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {draft.hoursMode !== 'always' ? (
                <div className="lyr-w5__grid2">
                  <TextField
                    label="Opens"
                    value={draft.hoursOpen}
                    onChange={(e) => patch({ hoursOpen: e.target.value })}
                  />
                  <TextField
                    label="Closes"
                    value={draft.hoursClose}
                    onChange={(e) => patch({ hoursClose: e.target.value })}
                  />
                </div>
              ) : null}
              <h3 className="lyr-w5__subhead">Notice</h3>
              <div className="lyr-w5__chips">
                {NOTICE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`lyr-w5__chip${draft.noticeMinutes === opt.value ? ' is-on' : ''}`}
                    onClick={() => patch({ noticeMinutes: opt.value })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <h3 className="lyr-w5__subhead">Time between trips</h3>
              <div className="lyr-w5__chips">
                {TURNOVER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`lyr-w5__chip${draft.turnoverMinutes === opt.value ? ' is-on' : ''}`}
                    onClick={() => patch({ turnoverMinutes: opt.value })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="lyr-w5__grid2">
                <TextField
                  label="Shortest trip"
                  value={draft.shortestTrip}
                  onChange={(e) => patch({ shortestTrip: e.target.value })}
                />
                <TextField
                  label="Longest trip"
                  value={draft.longestTrip}
                  onChange={(e) => patch({ longestTrip: e.target.value })}
                />
              </div>
              {listingId ? (
                <Button variant="secondary" href={`/hosting/calendar?ride=${encodeURIComponent(listingId)}`}>
                  Open calendar
                </Button>
              ) : null}
            </section>
          ) : null}

          {step === 7 ? (
            <section className="lyr-w5__section">
              <div className="lyr-w5__book-cards">
                <button
                  type="button"
                  className={`lyr-w5__book-card${draft.instantBooking ? ' is-on' : ''}`}
                  onClick={() => patch({ instantBooking: true })}
                >
                  <b>Instant book</b>
                  <span className="acct-muted">Guests book right away when they meet your rules.</span>
                </button>
                <button
                  type="button"
                  className={`lyr-w5__book-card${!draft.instantBooking ? ' is-on' : ''}`}
                  onClick={() => patch({ instantBooking: false })}
                >
                  <b>Approve each request</b>
                  <span className="acct-muted">You review every trip before it’s confirmed.</span>
                </button>
              </div>
              <p className="acct-muted">
                {draft.instantBooking
                  ? 'By turning Instant book on, you agree to host trips that meet your settings.'
                  : 'You’ll get a request and have time to accept or decline.'}
              </p>
            </section>
          ) : null}

          {step === 8 ? (
            <section className="lyr-w5__section">
              {payoutReady ? (
                <Note title="Payouts ready">
                  <p>You’re set to get paid when trips end.</p>
                </Note>
              ) : (
                <GetPaidGate returnPath={listingId ? `/list-your-ride/${listingId}/8` : '/list-your-ride'} />
              )}
            </section>
          ) : null}

          <div className="lyr-w5__footer">
            <Button
              variant="secondary"
              disabled={step <= 1 || saving}
              onClick={() => goStep(step - 1)}
            >
              Back
            </Button>
            <Button loading={saving} onClick={() => void continueNext()}>
              {step === 8 ? 'Done' : 'Continue'}
            </Button>
          </div>
        </main>

        <aside className="lyr-w5__preview" aria-label="Listing preview">
          <div className="lyr-w5__preview-card">
            {cover ? (
              <img src={cover} alt="" />
            ) : listingId ? (
              // fallback if only remote cover exists on listing
              <div className="lyr-w5__preview-empty" />
            ) : (
              <div className="lyr-w5__preview-empty" />
            )}
            <b>{previewName}</b>
            <span className="acct-muted">
              {[draft.vehicleType, draft.transmission, draft.city || 'Your city']
                .filter(Boolean)
                .join(' · ')}
            </span>
            <b className="lyr-w5__preview-price">{formatCadMoney(price)} / day</b>
          </div>
        </aside>
      </div>
    </div>
    )}
    </ProfileLayout>
  );
}
