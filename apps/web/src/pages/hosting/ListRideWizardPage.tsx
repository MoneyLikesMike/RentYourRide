import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  createHostListing,
  decodeVin,
  DEFAULT_KM_OVERAGE_FEE,
  draftToListingBody,
  emptyListRideDraft,
  getHostListing,
  listingToDraft,
  patchHostListing,
  syncHostListingMedia,
  type ListRideDraft,
} from '../../api/hostListings';
import { CAR_FEATURE_LABELS } from '../../api/listings';
import {
  isPayoutAccountReady,
  payoutRequirements,
  payoutsAccountStatus,
  type PayoutRequirements,
} from '../../api/payouts';
import { suggestSmartPrice, type SmartPriceSuggest } from '../../api/smartPrice';
import { getMe, resolveAvatarUrl } from '../../api/users';
import PlacesAutocomplete from '../../components/PlacesAutocomplete';
import {
  Button,
  Dialog,
  Note,
  PageShell,
  Skeleton,
  TextField,
  Toggle,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { VEHICLE_COLOR_OPTIONS } from '../../data/vehicleColors';
import { formatCadMoney } from '../../utils/formatMoney';
import { changedListingFields, isDraftDirty } from '../../utils/listRideDraft';
import { afterServiceFeeLabel, resolveServiceFeeRate } from '../../utils/serviceFeeRateLabel';
import { isValidVin, normalizeVin } from '../../utils/vin';
import {
  draftRideName,
  formatListingVehicleType,
  guidedPhotoCount,
  isWizardStepComplete,
  isWizardStepTicked,
} from '../../utils/wizardSteps';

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
  { label: 'Front', stencil: '/stencils/stencil-front.png' },
  { label: 'Back', stencil: '/stencils/stencil-rear.png' },
  { label: 'Driver side', stencil: '/stencils/stencil-driver-side.png' },
  { label: 'Passenger side', stencil: '/stencils/stencil-passenger-side.png' },
  { label: 'Front interior', stencil: '/stencils/stencil-front-seats.png' },
  { label: 'Back interior', stencil: '/stencils/stencil-back-seats.svg' },
] as const;

const TYPE_TILES = ['SUV', 'Sedan', 'Hatchback', 'Truck', 'Van', 'Coupe', 'Wagon', 'Convertible'];
const ODOMETER = ['0-50K km', '50K-100K km', '100K-150K km', '150K-200K km', '200K+ km'];
const TRANSMISSIONS = ['Automatic', 'Manual'];
const FUELS = ['Gas', 'Hybrid', 'Electricity', 'Diesel', 'Plug-in Hybrid'];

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
  if (typeof item === 'string') return resolveAvatarUrl(item) || item;
  return URL.createObjectURL(item);
}

function guestDaily(price: number): number {
  return Math.round(price * 1.1 * 100) / 100;
}

function hostDaily(price: number, feeRate: number): number {
  return Math.round(price * (1 - feeRate) * 100) / 100;
}

export default function ListRideWizardPage() {
  const { isAuthenticated, user, applyMeUser } = useAuth();
  const navigate = useNavigate();
  const { listingId: routeId, step: stepParam } = useParams<{
    listingId?: string;
    step?: string;
  }>();
  const step = Math.min(8, Math.max(1, Number(stepParam) || 1));
  const [listingId, setListingId] = useState(routeId || '');
  const [baseline, setBaseline] = useState<ListRideDraft | null>(null);
  const [draft, setDraft] = useState<ListRideDraft>(() => emptyListRideDraft());
  const [loading, setLoading] = useState(Boolean(routeId));
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [vinBusy, setVinBusy] = useState(false);
  const [vinFound, setVinFound] = useState(false);
  const [vinNote, setVinNote] = useState<string | null>(null);
  const [showVinHelp, setShowVinHelp] = useState(false);
  const [payoutReady, setPayoutReady] = useState(false);
  const [payoutNeeds, setPayoutNeeds] = useState<PayoutRequirements | null>(null);
  const [isListed, setIsListed] = useState(false);
  /** Listed or unpublished-after-publish — rail ticks from content, not draftStep. */
  const [setupComplete, setSetupComplete] = useState(false);
  const [savedDraftStep, setSavedDraftStep] = useState<number | null>(null);
  const [listingTitle, setListingTitle] = useState('');
  const [hasPayoutAccount, setHasPayoutAccount] = useState(false);
  const [smartSuggest, setSmartSuggest] = useState<SmartPriceSuggest | null>(null);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [hasProfilePhoto, setHasProfilePhoto] = useState(Boolean(user?.avatarUrl?.trim()));
  const [saveErrorTitle, setSaveErrorTitle] = useState('Couldn’t save');
  const [miniMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const patch = useCallback((partial: Partial<ListRideDraft>) => {
    setDraft((prev) => ({ ...prev, ...partial }));
    setSaveError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getMe()
      .then((me) => {
        if (cancelled) return;
        applyMeUser(me);
        setHasProfilePhoto(Boolean(me.avatarUrl?.trim()));
      })
      .catch(() => {
        if (!cancelled) setHasProfilePhoto(Boolean(user?.avatarUrl?.trim()));
      });
    return () => {
      cancelled = true;
    };
  }, [applyMeUser, user?.avatarUrl]);

  useEffect(() => {
    if (!routeId) {
      setBaseline(emptyListRideDraft());
      setDraft(emptyListRideDraft());
      setSavedDraftStep(null);
      setSetupComplete(false);
      setIsListed(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    getHostListing(routeId)
      .then((listing) => {
        if (cancelled) return;
        const next = listingToDraft(listing);
        setListingId(listing.id);
        setBaseline(next);
        setDraft(next);
        setIsListed(listing.published === true);
        // Unpublished (draftStep cleared after publish) still ticks finished content.
        setSetupComplete(listing.published === true || listing.draftStep == null);
        setListingTitle(String(listing.title || '').trim());
        setSavedDraftStep(
          listing.draftStep == null ? null : Math.min(8, Math.max(0, Number(listing.draftStep) || 0)),
        );
        setVinFound(Boolean(next.vin && next.make));
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Could not load this ride');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [routeId]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      payoutsAccountStatus().catch(() => null),
      payoutRequirements().catch(() => null),
    ]).then(([status, needs]) => {
      if (cancelled) return;
      setHasPayoutAccount(Boolean(status?.hasAccount));
      setPayoutNeeds(needs);
      // Same “actually ready” rule as Your rides / preview (status + no open requirements).
      const ready =
        isPayoutAccountReady(status) &&
        !needs?.currentlyDue?.length &&
        !needs?.pastDue?.length &&
        !needs?.rows?.some((row) => row.status === 'needed') &&
        !needs?.payoutsPaused;
      setPayoutReady(ready);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (step !== 4) return;
    let cancelled = false;
    suggestSmartPrice({
      city: draft.city || undefined,
      vehicleType: draft.vehicleType || undefined,
      year: draft.year || undefined,
      price: draft.pricePerDay || 59,
    })
      .then((row) => {
        if (!cancelled) setSmartSuggest(row);
      })
      .catch(() => {
        if (!cancelled) setSmartSuggest(null);
      });
    return () => {
      cancelled = true;
    };
  }, [step, draft.city, draft.vehicleType, draft.year, draft.pricePerDay]);

  const dirty = isDraftDirty(baseline, draft);

  const goStep = (next: number, knownId?: string | null) => {
    const id = knownId || listingId || routeId;
    if (!id) {
      navigate('/list-your-ride');
      return;
    }
    navigate(`/list-your-ride/${encodeURIComponent(id)}/${next}`);
  };

  /** Never called on mount. Only from Continue / explicit save when dirty (or creating). */
  const persistIfNeeded = async (draftStep: number): Promise<string | null> => {
    if (!hasProfilePhoto) {
      setSaveErrorTitle('Add a profile photo');
      setSaveError('Guests need to see who they are booking with.');
      throw new Error('PROFILE_PHOTO_REQUIRED');
    }
    if (listingId && baseline && !isDraftDirty(baseline, draft)) {
      if (!isListed) {
        setSavedDraftStep(draftStep);
        // Persist draft progress + default km fee even when the host didn’t edit.
        const progressPatch: Record<string, unknown> = { draftStep };
        if (draftStep === 4) {
          progressPatch.extras = { kmOverageFee: Number(draft.kmOverageFee) || DEFAULT_KM_OVERAGE_FEE };
          progressPatch.dailyKm = draft.dailyKm || '200 km';
        }
        await patchHostListing(listingId, progressPatch as never).catch(() => undefined);
      }
      return listingId;
    }
    setSaving(true);
    setSaveError(null);
    try {
      if (!listingId) {
        const created = await createHostListing({
          ...(changedListingFields(emptyListRideDraft(), draft) || draftToListingBody(draft)),
          draftStep,
          applyHostingDefaults: true,
        });
        setListingId(created.id);
        const saved = listingToDraft(created);
        setBaseline(saved);
        setDraft(saved);
        setSavedDraftStep(draftStep);
        await syncHostListingMedia(created.id, draft).catch(() => undefined);
        return created.id;
      }
      let patchBody = changedListingFields(
        baseline || emptyListRideDraft(),
        draft,
        isListed ? undefined : draftStep,
      );
      // Price step always writes km overage (UI default 0.25) so preview matches.
      if (draftStep === 4) {
        const full = draftToListingBody(draft);
        patchBody = {
          ...(patchBody || {}),
          ...(isListed ? {} : { draftStep }),
          dailyKm: full.dailyKm,
          extras: {
            ...((patchBody?.extras as Record<string, unknown> | undefined) || {}),
            ...(full.extras || {}),
            kmOverageFee: Number(draft.kmOverageFee) || DEFAULT_KM_OVERAGE_FEE,
          },
        };
      }
      if (!patchBody) {
        if (!isListed) setSavedDraftStep(draftStep);
        return listingId;
      }
      // Never clear draftStep on a live listing.
      if (isListed && 'draftStep' in patchBody) delete (patchBody as { draftStep?: number }).draftStep;
      const updated = await patchHostListing(listingId, patchBody);
      if (draft.photos.some((p) => p instanceof File) || draft.video instanceof File) {
        await syncHostListingMedia(listingId, draft).catch(() => undefined);
      }
      const next = listingToDraft(updated);
      setBaseline(next);
      setDraft(next);
      if (!isListed) {
        setSavedDraftStep(
          updated.draftStep == null ? draftStep : Math.min(8, Math.max(0, Number(updated.draftStep) || draftStep)),
        );
      }
      return listingId;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const continueNext = async () => {
    if (step === 2 && guidedPhotoCount(draft) < 6) {
      setSaveErrorTitle('Add all 6 guided photos');
      setSaveError('Take or upload Front, Back, Driver side, Passenger side, Front interior and Back interior.');
      return;
    }
    if (!isWizardStepComplete(draft, step) && step < 8) {
      setSaveErrorTitle('Finish this step');
      if (step === 1) setSaveError('Add the VIN, ride details and pickup address to continue.');
      else if (step === 3) setSaveError('Add a description to continue.');
      else if (step === 4) setSaveError('Set a daily price to continue.');
      else setSaveError('Finish this step before continuing.');
      return;
    }
    setSaveErrorTitle('Couldn’t save');
    try {
      const id = await persistIfNeeded(step);
      if (!id && step < 8) return;
      if (step >= 8) {
        if (id) navigate(`/hosting/rides/${encodeURIComponent(id)}/preview`);
        return;
      }
      // Pass the just-created id — listingId state may not have flushed yet after step 1.
      goStep(step + 1, id);
    } catch {
      /* saveError shown next to Save */
    }
  };

  const saveAndExit = async () => {
    try {
      if (dirty || !listingId) await persistIfNeeded(step);
      navigate('/hosting');
    } catch {
      /* stay */
    }
  };

  const lookUpVin = async () => {
    const vin = normalizeVin(draft.vin);
    if (!isValidVin(vin)) {
      setVinNote('Enter a valid 17-character VIN');
      setVinFound(false);
      return;
    }
    setVinBusy(true);
    setVinNote(null);
    try {
      const result = await decodeVin(vin);
      if (result.exists) {
        setVinFound(false);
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
        transmission: String(vd.transmission || draft.transmission || 'Automatic'),
        fuelType: String(vd.fuelType || draft.fuelType || 'Gas'),
        trim: String(vd.trim || draft.trim),
        vehicleData: { ...(draft.vehicleData || {}), ...vd, vin },
      });
      setVinFound(true);
      setVinNote(null);
    } catch (err) {
      setVinFound(false);
      setVinNote(err instanceof Error ? err.message : 'Could not look up VIN');
    } finally {
      setVinBusy(false);
    }
  };

  const previewName = draftRideName({ ...draft, title: listingTitle });
  const previewType = formatListingVehicleType(draft.vehicleType);
  const price = Number(draft.pricePerDay) || 0;
  const hostFeeRate = resolveServiceFeeRate(user?.hostServiceFeeRate);
  const cover = useMemo(() => {
    const first = draft.photos.find(Boolean) || null;
    return photoPreview(first);
  }, [draft.photos]);
  const previewPath = listingId
    ? `/hosting/rides/${encodeURIComponent(listingId)}/preview`
    : '';
  const profileReturn = listingId
    ? `/list-your-ride/${encodeURIComponent(listingId)}/${step}`
    : '/list-your-ride';
  const payoutNeedsInfo =
    Boolean(payoutNeeds?.currentlyDue?.length) ||
    Boolean(payoutNeeds?.pastDue?.length) ||
    Boolean(payoutNeeds?.payoutsPaused) ||
    Boolean(payoutNeeds?.rows?.some((row) => row.status === 'needed'));
  const payoutSetupPath = `/hosting/payouts/setup?return=${encodeURIComponent(
    listingId ? `/list-your-ride/${listingId}/8` : '/list-your-ride',
  )}`;
  const miniDays = useMemo(() => {
    const [y, m] = miniMonth.split('-').map(Number);
    const count = new Date(y, m, 0).getDate();
    const startPad = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    return { y, m, count, startPad };
  }, [miniMonth]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: '/list-your-ride' }} />;
  }

  const body = loading ? (
    <div className="lyr-w5" aria-busy="true">
      <Skeleton height={36} width="40%" />
      <Skeleton height={280} />
    </div>
  ) : (
    <div className="lyr-w5">
      <div className="lyr-w5__shell">
        <aside className="lyr-w5__rail" aria-label="List your ride steps">
          <button type="button" className="lyr-w5__exit" onClick={() => void saveAndExit()}>
            Save and exit
          </button>
          <p className="lyr-w5__saved">Saved as you go</p>
          <ol className="lyr-w5__steps">
            {STEPS.map((item, index) => {
              const n = index + 1;
              const done = isWizardStepTicked(draft, n, savedDraftStep, isListed, {
                payoutReady,
                setupComplete,
              });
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
          <div className="lyr-w5__phone-head">
            <div className="lyr-w5__phone-top">
              <span>
                Step {step} of 8 · {STEPS[step - 1].label}
              </span>
              <button type="button" className="lyr-w5__exit" onClick={() => void saveAndExit()}>
                Save and exit
              </button>
            </div>
            <div className="lyr-w5__bars" aria-hidden>
              {STEPS.map((item, i) => (
                <span
                  key={item.key}
                  className={
                    isWizardStepTicked(draft, i + 1, savedDraftStep, isListed, {
                      payoutReady,
                      setupComplete,
                    }) || i + 1 === step
                      ? 'is-done'
                      : ''
                  }
                />
              ))}
            </div>
          </div>

          <h1 className="acct-title lyr-w5__title">{STEPS[step - 1].label}</h1>

          {loadError ? (
            <Note tone="error" title="Couldn’t load this ride">
              <p>{loadError}</p>
            </Note>
          ) : null}

          {step === 1 ? (
            <section className="lyr-w5__section">
              {!hasProfilePhoto ? (
                <Note title="Add a profile photo first">
                  <p>Guests want to see who they’re booking with.</p>
                  <Button
                    href={`/profile/personal-info?return=${encodeURIComponent(profileReturn)}`}
                  >
                    Add profile photo
                  </Button>
                </Note>
              ) : null}
              <p className="acct-muted">Look up the VIN, then confirm the details and pickup spot.</p>
              <div className="lyr-w5__row">
                <TextField
                  label="VIN"
                  value={draft.vin}
                  onChange={(e) => {
                    setVinFound(false);
                    patch({ vin: normalizeVin(e.target.value) });
                  }}
                  maxLength={17}
                />
                <Button variant="secondary" loading={vinBusy} onClick={() => void lookUpVin()}>
                  Look up
                </Button>
              </div>
              <button type="button" className="lyr-w5__text-link" onClick={() => setShowVinHelp((v) => !v)}>
                Where do I find my VIN?
              </button>
              {showVinHelp ? (
                <p className="acct-muted">
                  It’s on the driver’s door jamb, the windshield base, or your registration. 17 characters, no I, O or Q.
                </p>
              ) : null}
              {vinFound ? (
                <div className="lyr-w5__found">
                  <b>Found</b>
                  <span>
                    {draftRideName({ ...draft, title: listingTitle })}
                    {draft.vehicleType ? ` · ${formatListingVehicleType(draft.vehicleType)}` : ''}
                  </span>
                </div>
              ) : null}
              {vinNote ? <p className="acct-muted">{vinNote}</p> : null}

              <h3 className="lyr-w5__subhead">Type</h3>
              <div className="lyr-w5__chips">
                {TYPE_TILES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={`lyr-w5__chip${draft.vehicleType === type ? ' is-on' : ''}`}
                    onClick={() => patch({ vehicleType: type })}
                  >
                    {type}
                  </button>
                ))}
              </div>

              <div className="lyr-w5__grid2">
                <TextField label="Year" value={draft.year} onChange={(e) => patch({ year: e.target.value })} />
                <TextField label="Make" value={draft.make} onChange={(e) => patch({ make: e.target.value })} />
                <TextField label="Model" value={draft.model} onChange={(e) => patch({ model: e.target.value })} />
                <TextField label="Trim" value={draft.trim} onChange={(e) => patch({ trim: e.target.value })} />
              </div>

              <h3 className="lyr-w5__subhead">Transmission</h3>
              <div className="lyr-w5__chips">
                {TRANSMISSIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`lyr-w5__chip${draft.transmission === item ? ' is-on' : ''}`}
                    onClick={() => patch({ transmission: item })}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <h3 className="lyr-w5__subhead">Fuel</h3>
              <div className="lyr-w5__chips">
                {FUELS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`lyr-w5__chip${draft.fuelType === item ? ' is-on' : ''}`}
                    onClick={() => patch({ fuelType: item })}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <h3 className="lyr-w5__subhead">Colour</h3>
              <div className="lyr-w5__chips">
                {VEHICLE_COLOR_OPTIONS.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    className={`lyr-w5__chip${draft.color === item.name ? ' is-on' : ''}`}
                    onClick={() => patch({ color: item.name })}
                  >
                    {item.name}
                  </button>
                ))}
              </div>

              <h3 className="lyr-w5__subhead">Odometer</h3>
              <div className="lyr-w5__chips">
                {ODOMETER.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`lyr-w5__chip${draft.odometer === item ? ' is-on' : ''}`}
                    onClick={() => patch({ odometer: item })}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <TextField
                label="Licence plate"
                value={draft.licensePlate}
                onChange={(e) => patch({ licensePlate: e.target.value.toUpperCase() })}
                hint="Never shown to guests. It goes on the rental agreement."
              />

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
              {draft.latitude != null && draft.longitude != null ? (
                <div className="lyr-w5__map">
                  <iframe
                    title="Pickup area"
                    className="lyr-w5__map-frame"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    src={`https://maps.google.com/maps?q=${draft.latitude},${draft.longitude}&z=14&output=embed`}
                  />
                  <p className="acct-muted">Guests see an approximate area, not your exact pin.</p>
                </div>
              ) : (
                <p className="acct-muted">Guests see an approximate area, not your exact pin.</p>
              )}
            </section>
          ) : null}

          {step === 2 ? (
            <section className="lyr-w5__section">
              <p className="acct-muted">Six guided photos — slot 1 is the Cover. Then add more or a short muted video.</p>
              <div className="lyr-w5__slots">
                {PHOTO_SLOTS.map((slot, index) => {
                  const item = draft.photos[index] || null;
                  const src = photoPreview(item);
                  const nextEmpty = draft.photos.findIndex((p, i) => i < 6 && !p);
                  const isNext = !src && nextEmpty === index;
                  return (
                    <div
                      key={slot.label}
                      className={`lyr-w5__slot${src ? ' is-filled' : ''}${isNext ? ' is-next' : ''}${index === 0 ? ' is-cover' : ''}`}
                    >
                      <label className="lyr-w5__slot-hit">
                        {src ? (
                          <img src={src} alt="" />
                        ) : (
                          <>
                            <img src={slot.stencil} alt="" className="lyr-w5__stencil" />
                            <span>{slot.label}</span>
                          </>
                        )}
                        {index === 0 && src ? <em className="lyr-w5__cover-tag">Cover</em> : null}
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
                      {src ? (
                        <div className="lyr-w5__slot-actions">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => {
                              const next = [...draft.photos];
                              while (next.length < 6) next.push(null);
                              const swap = next[index - 1];
                              next[index - 1] = next[index];
                              next[index] = swap;
                              patch({ photos: next });
                            }}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={index >= 5 || !draft.photos[index + 1]}
                            onClick={() => {
                              const next = [...draft.photos];
                              while (next.length < 6) next.push(null);
                              const swap = next[index + 1];
                              next[index + 1] = next[index];
                              next[index] = swap;
                              patch({ photos: next });
                            }}
                          >
                            ↓
                          </button>
                        </div>
                      ) : null}
                    </div>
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
                    patch({ video: e.target.files?.[0] || null });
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
                  <p className="acct-muted">Stays below the big rental agencies. You can change it any time.</p>
                </div>
                <Toggle
                  checked={draft.smartPricingOn}
                  label="Smart pricing"
                  onChange={(checked) => patch({ smartPricingOn: checked })}
                />
              </div>
              {smartSuggest?.rangeLow != null && smartSuggest?.rangeHigh != null ? (
                <p className="lyr-w5__suggest">
                  Your price this week {formatCadMoney(smartSuggest.rangeLow)} –{' '}
                  {formatCadMoney(smartSuggest.rangeHigh)}
                </p>
              ) : null}
              <button type="button" className="lyr-w5__text-link" onClick={() => setHowItWorksOpen(true)}>
                How it works
              </button>
              {!draft.smartPricingOn ? (
                <>
                  <TextField
                    label="Daily price"
                    value={draft.pricePerDay}
                    onChange={(e) => patch({ pricePerDay: e.target.value.replace(/[^0-9.]/g, '') })}
                  />
                  <p className="acct-muted">
                    {smartSuggest?.rydComparable?.low != null && smartSuggest?.rydComparable?.high != null
                      ? `Similar ${formatListingVehicleType(draft.vehicleType || 'rides').toLowerCase() || 'rides'} near you: $${Math.round(Number(smartSuggest.rydComparable.low))} – $${Math.round(Number(smartSuggest.rydComparable.high))}.`
                      : smartSuggest?.message ||
                        (draft.vehicleType
                          ? `Similar ${formatListingVehicleType(draft.vehicleType).toLowerCase()}s load in a moment.`
                          : 'Similar rides load in a moment.')}
                  </p>
                  {smartSuggest?.suggestedDaily != null ? (
                    <button
                      type="button"
                      className="lyr-w5__text-link"
                      onClick={() =>
                        patch({ pricePerDay: String(Math.round(Number(smartSuggest.suggestedDaily))) })
                      }
                    >
                      Use suggested {formatCadMoney(smartSuggest.suggestedDaily)}
                    </button>
                  ) : null}
                </>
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
                {draft.smartPricingOn ? (
                  <>
                    <div className="lyr-w5__readonly">
                      <span>Weekly · 7+ days</span>
                      <b>Smart · 10%</b>
                    </div>
                    <div className="lyr-w5__readonly">
                      <span>Monthly · 30+ days</span>
                      <b>Smart · 25%</b>
                    </div>
                  </>
                ) : (
                  <>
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
                  </>
                )}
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
                  <b>{formatCadMoney(hostDaily(price, hostFeeRate))} / day</b>
                  <span className="acct-muted">{afterServiceFeeLabel(hostFeeRate)}</span>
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
              <div className="lyr-w5__mini-cal" aria-hidden>
                <div className="lyr-w5__mini-cal-head">
                  {new Date(miniDays.y, miniDays.m - 1, 1).toLocaleString('en-CA', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </div>
                <div className="lyr-w5__mini-cal-grid">
                  {Array.from({ length: miniDays.startPad }, (_, i) => (
                    <span key={`pad-${i}`} />
                  ))}
                  {Array.from({ length: miniDays.count }, (_, i) => (
                    <span key={i + 1}>{i + 1}</span>
                  ))}
                </div>
              </div>
              {listingId ? (
                <Button variant="secondary" href={`/hosting/calendar?ride=${encodeURIComponent(listingId)}`}>
                  Open calendar
                </Button>
              ) : (
                <p className="acct-muted">Save this step to open the full calendar.</p>
              )}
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
              {isListed ? (
                <Note title="You’re live">
                  <p>Guests can find this ride. Preview it any time from the card on the right.</p>
                </Note>
              ) : (
                <Note title="Almost there">
                  <p>
                    Next: Preview → Publish → Verify → You’re live. Nothing goes live until you publish.
                  </p>
                </Note>
              )}
              {!hasPayoutAccount ? (
                <Note title="Set up payouts">
                  <p>Add your details and bank so we can pay you after each trip.</p>
                  <Button href={payoutSetupPath}>Continue to Get paid</Button>
                </Note>
              ) : payoutNeedsInfo || !payoutReady ? (
                <Note title="Finish payout setup">
                  <p>
                    Stripe still needs a few details before it can send your earnings
                    {payoutNeeds?.pendingAmount
                      ? ` (${formatCadMoney(Number(payoutNeeds.pendingAmount))})`
                      : ''}
                    .
                  </p>
                  <Button href={payoutSetupPath}>Finish setup</Button>
                </Note>
              ) : (
                <Note title="Payouts ready">
                  <p>You’re set to get paid when trips end.</p>
                </Note>
              )}
              {listingId ? (
                <Button variant="secondary" href={previewPath}>
                  Preview listing
                </Button>
              ) : null}
            </section>
          ) : null}

          <div className="lyr-w5__footer">
            {saveError ? (
              <Note tone="error" title={saveErrorTitle}>
                <p>{saveError}</p>
              </Note>
            ) : null}
            <div className="lyr-w5__footer-row">
              <Button variant="secondary" disabled={step <= 1 || saving} onClick={() => goStep(step - 1)}>
                Back
              </Button>
              <Button
                loading={saving}
                disabled={loading}
                onClick={() => void continueNext()}
              >
                {step === 8
                  ? 'Preview'
                  : dirty || !listingId
                    ? 'Save and continue'
                    : 'Continue'}
              </Button>
            </div>
          </div>
        </main>

        <aside className="lyr-w5__preview" aria-label="Listing preview">
          <div className="lyr-w5__preview-card">
            {cover ? <img src={cover} alt="" /> : <div className="lyr-w5__preview-empty" />}
            <b>{previewName}</b>
            <span className="acct-muted">
              {[previewType, draft.transmission, draft.city || 'Your city']
                .filter(Boolean)
                .join(' · ')}
            </span>
            <b className="lyr-w5__preview-price">{formatCadMoney(price)} / day</b>
            {listingId ? (
              <Link to={previewPath} className="lyr-w5__text-link">
                Preview
              </Link>
            ) : (
              <span className="acct-muted">Preview after the first save</span>
            )}
          </div>
        </aside>
      </div>

      <Dialog
        open={howItWorksOpen}
        onClose={() => setHowItWorksOpen(false)}
        title="How smart pricing works"
        variant="wide"
      >
        <div className="lyr-w5__how">
          <p className="acct-muted">Always a better deal than the rental counter.</p>
          <ul>
            <li>
              <b>We check the rental agencies</b>
              <span>Every morning we look at what a similar ride costs that day.</span>
            </li>
            <li>
              <b>We price you below them</b>
              <span>Your price stays {draft.smartBelowPct || 10}% under that rate when we have nearby prices.</span>
            </li>
            <li>
              <b>We follow demand</b>
              <span>Weekdays stay put. Fridays, weekends and holiday weekends go up a little.</span>
            </li>
            <li>
              <b>Your limits always win</b>
              <span>Never below and never above are the last word.</span>
            </li>
          </ul>
            <h3 className="lyr-w5__subhead">How much below the agencies?</h3>
            <p className="acct-muted">
              {draft.smartBelowPct || 10}% below the agencies (you can change it here).
            </p>
            <div className="lyr-w5__chips">
              {([5, 10, 15] as const).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className={`lyr-w5__chip${draft.smartBelowPct === pct ? ' is-on' : ''}`}
                  onClick={() => patch({ smartBelowPct: pct })}
                >
                  {pct}%
                </button>
              ))}
            </div>
          {smartSuggest?.rangeLow != null && smartSuggest?.rangeHigh != null ? (
            <p className="lyr-w5__suggest">
              Your price this week {formatCadMoney(smartSuggest.rangeLow)} –{' '}
              {formatCadMoney(smartSuggest.rangeHigh)}
            </p>
          ) : null}
          <Button onClick={() => setHowItWorksOpen(false)}>Done</Button>
        </div>
      </Dialog>
    </div>
  );

  return (
    <PageShell width="bleed" hideFooter pageBg="headerStrip">
      {body}
    </PageShell>
  );
}
