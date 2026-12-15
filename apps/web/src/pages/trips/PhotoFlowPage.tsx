import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { uploadConditionPhoto } from '../../api/bookings';
import { CelebrationPage } from '../../components/trips/Celebration';
import HoldToEnd from '../../components/trips/HoldToEnd';
import { PhoneHandoff } from '../../components/trips/PhoneHandoff';
import { useIsDesktop } from '../../components/trips/TripUi';
import {
  BackIcon,
  Button,
  CameraIcon,
  CheckIcon,
  Checkbox,
  CloseIcon,
  DocumentIcon,
  FlashIcon,
  GaugeIcon,
  ImageIcon,
  KeyIcon,
  PageShell,
  PlusIcon,
  RedoIcon,
  StateScreen,
  TextField,
  useToast,
} from '../../components/ui';
import { trackEvent } from '../../utils/analytics';
import { FUELS, stepsForFlow, type Step } from '../../utils/checkInSteps';
import {
  clearDraft,
  clearShots,
  listShots,
  loadDraft,
  putShot,
  resizePhoto,
  saveDraft,
  shotId,
  type QueuedShot,
} from '../../utils/photoQueue';
import { ShortVersion } from '../../components/trips/ShortVersion';
import { useRegisterOwnChrome } from '../../components/ui/Chrome';
import { formatReturnMoment, formatTripRangeShort } from '../../utils/tripLocalDate';
import { guestEndTrip, isReturnFlow, signAndStart, submitConditionPhotos, type PhotoFlow } from '../../utils/tripFlow';
import { FUEL_LABEL, photoList } from '../../utils/tripMoney';
import { checkInOpensAt, isCheckInOpen, modelName, personName, type Trip } from '../../utils/tripsList';

type Kind = 'check-in' | 'check-out';
type Stage = 'loading' | 'handoff' | 'start' | 'camera' | 'done' | 'sign' | 'started' | 'end' | 'complete' | 'blocked';

type Props = {
  booking: Trip;
  viewer: 'guest' | 'host';
  kind: Kind;
  reload: () => Promise<Trip | null>;
};

const EXTRA = 'extra-';

function flowFor(viewer: 'guest' | 'host', kind: Kind): PhotoFlow {
  if (viewer === 'host') return kind === 'check-in' ? 'hostCheckIn' : 'hostCheckout';
  return kind === 'check-in' ? 'guestCheckIn' : 'guestCheckout';
}

function stepKey(step: number | string): string {
  return String(step);
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** What this person can do with this flow right now; null means go ahead. */
function blockReason(booking: Trip, flow: PhotoFlow): { title: string; text: string } | null {
  const s = String(booking.status || '');
  const live = ['active', 'extended', 'extension_pending', 'extension_declined'];
  if (flow === 'guestCheckIn') {
    if (live.includes(s) || s === 'checkout_pending' || s === 'completed') return { title: 'Check-in is done', text: 'Your trip has already started.' };
    if (!['confirmed', 'checkin_pending'].includes(s)) return { title: 'Check-in isn’t available', text: 'This trip can’t be checked in.' };
    if (!isCheckInOpen(booking)) return { title: `Check-in opens at ${checkInOpensAt(booking)}`, text: 'Come back an hour before pickup to take the photos with your host.' };
    return null;
  }
  if (flow === 'hostCheckIn') {
    if (photoList(booking.hostCheckInPhotos).length) return { title: 'Check-in photos saved', text: 'You already took the check-in photos for this trip.' };
    if (![...live, 'confirmed', 'checkin_pending'].includes(s)) return { title: 'Check-in isn’t available', text: 'This trip can’t be checked in.' };
    return null;
  }
  if (flow === 'guestCheckout') {
    if (s === 'checkout_pending' || s === 'completed') return { title: 'Trip ended', text: 'You already returned this ride.' };
    if (!live.includes(s)) return { title: 'Return isn’t available', text: 'The return opens once your trip has started.' };
    return null;
  }
  if (![...live, 'checkout_pending'].includes(s)) return { title: 'Return isn’t available', text: 'The return opens once the trip has started.' };
  return null;
}

export default function PhotoFlowPage({ booking, viewer, kind, reload }: Props) {
  const flow = flowFor(viewer, kind);
  const returnFlow = isReturnFlow(flow);
  const steps = useMemo(() => stepsForFlow(flow), [flow]);
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const toast = useToast();
  const tripHref = `/profile/trips/${encodeURIComponent(booking.id)}`;

  const [stage, setStage] = useState<Stage>('loading');
  const [shots, setShots] = useState<Record<string, QueuedShot>>({});
  const [index, setIndex] = useState(0);
  const [captureStep, setCaptureStep] = useState<number | string>(0);
  const [backToDone, setBackToDone] = useState(false);
  const [askReading, setAskReading] = useState<'fuel' | 'odo' | null>(null);
  const [uploadMode, setUploadMode] = useState(false);
  const [draft, setDraft] = useState(() => loadDraft(booking.id, flow));
  const [online, setOnline] = useState(() => navigator.onLine);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [trip, setTrip] = useState<Trip>(booking);
  const inflight = useRef(new Set<string>());
  const previews = useRef(new Map<string, string>());

  const preview = (shot: QueuedShot | undefined): string => {
    if (!shot) return '';
    let url = previews.current.get(shot.id + shot.takenAt);
    if (!url) {
      url = URL.createObjectURL(shot.blob);
      previews.current.set(shot.id + shot.takenAt, url);
    }
    return url;
  };

  useEffect(() => {
    const map = previews.current;
    return () => map.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const updateDraft = (patch: Partial<typeof draft>) => {
    setDraft((d) => {
      const next = { ...d, ...patch };
      saveDraft(booking.id, flow, next);
      return next;
    });
  };

  const upload = useCallback(
    async (shot: QueuedShot): Promise<QueuedShot> => {
      if (shot.uri || inflight.current.has(shot.id)) return shot;
      inflight.current.add(shot.id);
      try {
        const file = new File([shot.blob], `${stepKey(shot.step)}.jpg`, { type: 'image/jpeg' });
        const saved = await uploadConditionPhoto(booking.id, file);
        if (!saved?.uri) throw new Error('Upload failed');
        const next = { ...shot, uri: saved.uri };
        await putShot(next).catch(() => {});
        setShots((s) => (s[stepKey(shot.step)]?.takenAt === shot.takenAt ? { ...s, [stepKey(shot.step)]: next } : s));
        return next;
      } finally {
        inflight.current.delete(shot.id);
      }
    },
    [booking.id],
  );

  // Resume: load saved shots and start at the first missing one.
  useEffect(() => {
    let live = true;
    const block = blockReason(booking, flow);
    const photosSaved =
      flow === 'guestCheckIn'
        ? photoList(booking.guestCheckInPhotos).length > 0 && Boolean(booking.guestCheckInReadings?.fuel)
        : flow === 'guestCheckout'
          ? photoList(booking.guestReturnPhotos).length > 0 && Boolean(booking.guestReturnReadings?.fuel)
          : false;
    if (photosSaved && !block) {
      setStage(flow === 'guestCheckIn' ? 'sign' : 'end');
      return;
    }
    if (block) {
      setStage('blocked');
      return;
    }
    listShots(booking.id, flow).then((rows) => {
      if (!live) return;
      const map: Record<string, QueuedShot> = {};
      rows.forEach((r) => {
        map[stepKey(r.step)] = r;
      });
      setShots(map);
      const first = steps.findIndex((_, i) => !map[stepKey(i)]);
      setIndex(first < 0 ? steps.length - 1 : first);
      setCaptureStep(first < 0 ? steps.length - 1 : first);
      if (first < 0) setStage('done');
      else if (rows.length) setStage('camera');
      else setStage(desktop ? 'handoff' : 'start');
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking.id, flow]);

  // Retry uploads when the connection comes back.
  useEffect(() => {
    const retry = () => {
      setOnline(navigator.onLine);
      if (!navigator.onLine) return;
      Object.values(shots)
        .filter((s) => !s.uri)
        .forEach((s) => upload(s).catch(() => {}));
    };
    retry();
    window.addEventListener('online', retry);
    window.addEventListener('offline', retry);
    return () => {
      window.removeEventListener('online', retry);
      window.removeEventListener('offline', retry);
    };
    // Only re-run when the set of pending shots changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Object.values(shots).filter((s) => !s.uri).length, upload]);

  const nextMissing = (from: number, map: Record<string, QueuedShot>) => {
    for (let i = from + 1; i < steps.length; i += 1) if (!map[stepKey(i)]) return i;
    for (let i = 0; i < steps.length; i += 1) if (!map[stepKey(i)]) return i;
    return -1;
  };

  const advance = (map: Record<string, QueuedShot>) => {
    if (backToDone || typeof captureStep === 'string') {
      setBackToDone(false);
      setStage('done');
      return;
    }
    const n = nextMissing(index, map);
    if (n < 0) {
      setStage('done');
      return;
    }
    setIndex(n);
    setCaptureStep(n);
  };

  const onCaptured = async (blob: Blob) => {
    const step = captureStep;
    const shot: QueuedShot = { id: shotId(booking.id, flow, step), bookingId: booking.id, flow, step, blob, uri: null, takenAt: Date.now() };
    await putShot(shot).catch(() => {});
    const map = { ...shots, [stepKey(step)]: shot };
    setShots(map);
    upload(shot).catch(() => {});
    const after = typeof step === 'number' ? steps[step]?.after : undefined;
    if (after) {
      setAskReading(after);
      return;
    }
    advance(map);
  };

  const readingDone = () => {
    setAskReading(null);
    advance(shots);
  };

  const startCamera = (upload = false) => {
    setUploadMode(upload);
    trackEvent(returnFlow ? 'return_started' : 'check_in_started', { role: viewer });
    const first = steps.findIndex((_, i) => !shots[stepKey(i)]);
    const at = first < 0 ? 0 : first;
    setIndex(at);
    setCaptureStep(at);
    setStage('camera');
  };

  const redo = (step: number) => {
    setBackToDone(true);
    setIndex(step);
    setCaptureStep(step);
    setStage('camera');
  };

  const addCloseUp = () => {
    const used = Object.keys(shots).filter((k) => k.startsWith(EXTRA)).length;
    setBackToDone(true);
    setCaptureStep(`${EXTRA}${used + 1}-${Date.now()}`);
    setStage('camera');
  };

  const ordered = useMemo(() => {
    const car = steps.map((_, i) => shots[stepKey(i)]).filter(Boolean) as QueuedShot[];
    const extras = Object.entries(shots)
      .filter(([k]) => k.startsWith(EXTRA))
      .map(([, v]) => v)
      .sort((a, b) => a.takenAt - b.takenAt);
    return [...car, ...extras];
  }, [shots, steps]);
  const pending = ordered.filter((s) => !s.uri).length;
  const odoKm = Number(String(draft.odo || '').replace(/\D/g, ''));
  const complete = steps.every((_, i) => shots[stepKey(i)]) && Boolean(draft.fuel) && odoKm > 0;

  const submit = async () => {
    if (!complete || busy) return;
    setBusy(true);
    setError('');
    try {
      const uploaded = await Promise.all(ordered.map((s) => (s.uri ? s : upload(s))));
      const uris = uploaded.map((s) => s.uri).filter((u): u is string => Boolean(u));
      if (uris.length !== ordered.length) throw new Error('Some photos haven’t uploaded yet.');
      await submitConditionPhotos(booking.id, flow, { uris, fuel: String(draft.fuel), odometerKm: odoKm, damage: draft.damage || '' });
      await clearShots(booking.id, flow).catch(() => {});
      clearDraft(booking.id, flow);
      if (!returnFlow) trackEvent('check_in_photos_done', { role: viewer, photos: uris.length });
      const fresh = (await reload()) || trip;
      setTrip(fresh);
      if (flow === 'guestCheckIn') setStage('sign');
      else if (flow === 'guestCheckout') setStage('end');
      else if (flow === 'hostCheckIn') {
        toast.show('Check-in photos saved');
        navigate(tripHref, { replace: true });
      } else navigate(`${tripHref}/inspection`, { replace: true });
    } catch (err) {
      setError(
        navigator.onLine
          ? errorText(err, 'The photos didn’t save. Try again.')
          : 'You’re offline. Your photos are saved on this device and will upload when you’re back online.',
      );
    } finally {
      setBusy(false);
    }
  };

  const ride = modelName(trip) || 'ride';
  const host = personName(trip, 'host');

  if (stage === 'loading') return <PageShell width="center" hideFooter>{null}</PageShell>;

  if (stage === 'blocked') {
    const why = blockReason(booking, flow) || { title: 'Nothing to do here', text: '' };
    return (
      <PageShell width="center" tinted>
        <StateScreen illustration="datesBooked" title={why.title} text={why.text} actions={<Button href={tripHref}>Back to the trip</Button>} card />
      </PageShell>
    );
  }

  if (stage === 'handoff') {
    return (
      <PageShell width="content" tinted>
        <PhoneHandoff
          title={returnFlow ? 'End the trip on your phone' : 'Check in on your phone'}
          intro={
            returnFlow
              ? 'Walk around the car and take 8 return photos, including the odometer and fuel gauge. It takes about 5 minutes.'
              : viewer === 'guest'
                ? `Meet ${host} at the car. You'll take 10 photos together, sign the agreement and get the keys. It takes about 5 minutes.`
                : 'Meet the guest at the car and take 8 photos together, including the odometer and fuel gauge. It takes about 5 minutes.'
          }
          steps={[
            { icon: <CameraIcon size={20} />, title: 'Walk around the car', sub: returnFlow ? '8 photos, odometer and fuel included' : viewer === 'guest' ? '8 photos, then your licence' : '8 photos, odometer and fuel included' },
            ...(viewer === 'guest' && !returnFlow ? [{ icon: <DocumentIcon size={20} />, title: 'Sign the agreement', sub: 'The short version first, the full text one tap away' }] : []),
            { icon: <KeyIcon size={20} />, title: returnFlow ? 'Hand back the keys' : 'Get the keys', sub: returnFlow ? `Then hold to end the trip` : 'And you’re on your way' },
          ]}
          path={`${tripHref}/${kind}`}
          onContinueHere={() => setStage('start')}
        />
      </PageShell>
    );
  }

  if (stage === 'start') {
    return (
      <PageShell width="narrow" tinted>
        <div className="trip-flow-start">
          <Link className="trip-page__back" to={tripHref}>
            <BackIcon size={18} /> Trip
          </Link>
          <h1 className="trip-page__h1">{returnFlow ? 'Return photos' : 'Check-in photos'}</h1>
          <p className="trip-muted">
            {returnFlow
              ? `Same angles as at pickup, so ${viewer === 'guest' ? host : 'the guest'} can compare.`
              : 'Line each one up with the outline. Your photos protect you both.'}
          </p>
          <ol className="trip-flow-start__list">
            {steps.map((s, i) => (
              <li key={s.key} className={shots[stepKey(i)] ? 'is-done' : ''}>
                <span className="trip-flow-start__n" aria-hidden>
                  {shots[stepKey(i)] ? <CheckIcon size={14} /> : i + 1}
                </span>
                {s.title}
              </li>
            ))}
          </ol>
          <div className="trip-dialog__actions">
            <Button full icon={<CameraIcon size={18} />} onClick={() => startCamera(false)}>
              Start camera
            </Button>
            <Button full variant="secondary" icon={<ImageIcon size={18} />} onClick={() => startCamera(true)}>
              Upload photos instead
            </Button>
          </div>
          <p className="trip-muted trip-center">Photos are saved to the trip as you go.</p>
        </div>
      </PageShell>
    );
  }

  if (stage === 'camera') {
    const isExtra = typeof captureStep === 'string';
    const step: Step = isExtra
      ? { key: 'extra', title: 'Close-up', hint: 'Get close to the scratch, dent or mark you noted.', stencil: '' }
      : steps[captureStep as number];
    const current = shots[stepKey(captureStep)];
    return (
      <CameraStage
        title={returnFlow ? 'Return photos' : 'Check-in photos'}
        counter={isExtra ? 'CLOSE-UP' : `PHOTO ${(captureStep as number) + 1} OF ${steps.length}`}
        progress={isExtra ? null : { at: captureStep as number, total: steps.length, done: steps.map((_, i) => Boolean(shots[stepKey(i)])) }}
        step={step}
        uploadMode={uploadMode}
        captured={askReading ? preview(current) : ''}
        onCapture={onCaptured}
        onClose={() => (Object.keys(shots).length && steps.every((_, i) => shots[stepKey(i)]) ? setStage('done') : navigate(tripHref))}
        online={online}
      >
        {askReading === 'fuel' ? (
          <div className="trip-reading">
            <p className="trip-reading__label">Fuel level</p>
            <div className="trip-fuel" role="radiogroup" aria-label="Fuel level">
              {FUELS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  role="radio"
                  aria-checked={draft.fuel === f.key}
                  className={`trip-fuel__opt${draft.fuel === f.key ? ' is-on' : ''}`}
                  onClick={() => updateDraft({ fuel: f.key })}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <Button full variant="white" disabled={!draft.fuel} onClick={readingDone}>
              Next
            </Button>
          </div>
        ) : askReading === 'odo' ? (
          <form
            className="trip-reading"
            onSubmit={(e) => {
              e.preventDefault();
              if (odoKm > 0) readingDone();
            }}
          >
            <label className="trip-reading__label" htmlFor="odo">
              Odometer
            </label>
            <div className="trip-odo-input">
              <input
                id="odo"
                inputMode="numeric"
                autoComplete="off"
                placeholder="48210"
                value={draft.odo || ''}
                onChange={(e) => updateDraft({ odo: e.target.value.replace(/\D/g, '').slice(0, 7) })}
              />
              <span>km</span>
            </div>
            <Button full variant="white" type="submit" disabled={!(odoKm > 0)}>
              Next
            </Button>
          </form>
        ) : null}
      </CameraStage>
    );
  }

  if (stage === 'done') {
    return (
      <PageShell width="narrow" tinted>
        <div className="trip-flow-done">
          <h1 className="trip-page__h1">Photos done</h1>
          <p className="trip-body trip-body--strong">
            {[draft.fuel ? `Fuel ${FUEL_LABEL[String(draft.fuel)]}` : 'Fuel not set', odoKm ? `Odometer ${odoKm.toLocaleString('en-CA')} km` : 'Odometer not set'].join(' · ')}
          </p>
          <p className="trip-muted">Spot a scratch or dent? Note it below.</p>
          <div className="trip-shots">
            {steps.map((s, i) => {
              const shot = shots[stepKey(i)];
              return (
                <button key={s.key} type="button" className="trip-shots__cell" onClick={() => redo(i)} aria-label={shot ? `${s.title}. Tap to redo` : `${s.title}. Take this photo`}>
                  {shot ? <img src={preview(shot)} alt="" /> : <CameraIcon size={22} />}
                  <span className="trip-shots__cap">{s.title}</span>
                  {shot && !shot.uri ? <span className="trip-shots__badge">Saving…</span> : null}
                  <span className="trip-shots__redo" aria-hidden>
                    <RedoIcon size={14} />
                  </span>
                </button>
              );
            })}
            {ordered
              .filter((s) => typeof s.step === 'string')
              .map((s) => (
                <div key={s.id + s.takenAt} className="trip-shots__cell">
                  <img src={preview(s)} alt="Close-up" />
                  <span className="trip-shots__cap">Close-up</span>
                  {!s.uri ? <span className="trip-shots__badge">Saving…</span> : null}
                </div>
              ))}
            <button type="button" className="trip-shots__cell trip-shots__cell--add" onClick={addCloseUp} aria-label="Add a close-up">
              <PlusIcon size={24} />
            </button>
          </div>
          {!draft.fuel || !(odoKm > 0) ? (
            <div className="trip-fillcard">
              <p className="trip-label">Fuel level</p>
              <div className="trip-fuel trip-fuel--light" role="radiogroup" aria-label="Fuel level">
                {FUELS.map((f) => (
                  <button key={f.key} type="button" role="radio" aria-checked={draft.fuel === f.key} className={`trip-fuel__opt${draft.fuel === f.key ? ' is-on' : ''}`} onClick={() => updateDraft({ fuel: f.key })}>
                    {f.label}
                  </button>
                ))}
              </div>
              <TextField label="Odometer (km)" inputMode="numeric" value={draft.odo || ''} onChange={(e) => updateDraft({ odo: e.target.value.replace(/\D/g, '').slice(0, 7) })} />
            </div>
          ) : null}
          <TextField
            label="Existing damage"
            multiline
            rows={3}
            placeholder="Small scratch on the rear bumper…"
            hint="Tap + to add a close-up of anything you note."
            value={draft.damage || ''}
            onChange={(e) => updateDraft({ damage: e.target.value })}
          />
          {!online ? <p className="trip-note">You’re offline. Your photos are saved on this device and will upload when you’re back online.</p> : pending ? <p className="trip-muted">{`Saving ${pending} photo${pending === 1 ? '' : 's'}…`}</p> : null}
          {error ? <p className="trip-error" role="alert">{error}</p> : null}
          <div className="trip-dialog__actions">
            <Button full onClick={submit} loading={busy} disabled={!complete || !online}>
              {flow === 'guestCheckIn' ? 'Next: sign the agreement' : flow === 'guestCheckout' ? 'Next: end the trip' : 'Save photos'}
            </Button>
          </div>
        </div>
      </PageShell>
    );
  }

  if (stage === 'sign') {
    return (
      <SignAgreement
        booking={trip}
        onSigned={async () => {
          const fresh = (await reload()) || trip;
          setTrip(fresh);
          setStage('started');
        }}
      />
    );
  }

  if (stage === 'started') {
    const photos = photoList(trip.guestCheckInPhotos).length;
    const fuel = FUEL_LABEL[String(trip.guestCheckInReadings?.fuel || draft.fuel || '')];
    return (
      <CelebrationPage
        scene="tripStarted"
        title="You're on your way!"
        subtitle={`Your trip has started. Return the ${ride} by ${formatReturnMoment(trip.bookingDates, trip.listingSnapshot)}.`}
        chips={[{ label: 'Agreement signed' }, ...(photos ? [{ label: `${photos} photos saved` }] : []), ...(fuel ? [{ label: `Fuel ${fuel}` }] : [])]}
        note="Drive safe. Help is in your trip if anything comes up."
        actions={<Button href={tripHref}>Go to my trip</Button>}
      />
    );
  }

  if (stage === 'end') {
    return (
      <EndTrip
        booking={trip}
        onEnded={async () => {
          const fresh = (await reload()) || trip;
          setTrip(fresh);
          setStage('complete');
        }}
      />
    );
  }

  // complete
  const start: Record<string, any> = trip.guestCheckInReadings || {};
  const end: Record<string, any> = trip.guestReturnReadings || {};
  const driven = Number(end.odometerKm) && Number(start.odometerKm) ? Math.max(0, Math.round(Number(end.odometerKm) - Number(start.odometerKm))) : null;
  const returnPhotos = photoList(trip.guestReturnPhotos).length;
  return (
    <CelebrationPage
      scene="tripComplete"
      title="Trip complete!"
      subtitle={`${driven != null ? `You drove ${driven.toLocaleString('en-CA')} km and ` : ''}${host} has the keys. How was your trip?`}
      chips={[
        ...(returnPhotos ? [{ label: `${returnPhotos} return photos` }] : []),
        ...(end.fuel ? [{ label: `Fuel ${FUEL_LABEL[String(end.fuel)]}` }] : []),
        { label: 'Keys returned' },
      ]}
      actions={
        <>
          <Button href={`${tripHref}/review`}>Rate your trip</Button>
          <Button variant="secondary" href={tripHref}>
            Not now
          </Button>
        </>
      }
    />
  );
}

// ─── Camera ────────────────────────────────────────────────────────────────────

function CameraStage({
  title,
  counter,
  progress,
  step,
  uploadMode,
  captured,
  onCapture,
  onClose,
  online,
  children,
}: {
  title: string;
  counter: string;
  progress: { at: number; total: number; done: boolean[] } | null;
  step: Step;
  uploadMode: boolean;
  captured: string;
  onCapture: (blob: Blob) => void;
  onClose: () => void;
  online: boolean;
  children?: ReactNode;
}) {
  useRegisterOwnChrome();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [failed, setFailed] = useState(uploadMode || !navigator.mediaDevices?.getUserMedia);
  const [torchable, setTorchable] = useState(false);
  const [torch, setTorch] = useState(false);
  const [shooting, setShooting] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    const root = rootRef.current;
    if (!vv || !root) return undefined;
    const sync = () => {
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.paddingBottom = covered ? `${covered}px` : '';
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
      root.style.paddingBottom = '';
    };
  }, []);

  useEffect(() => {
    if (failed) return undefined;
    let live = true;
    let local: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (!live) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        local = s;
        setStream(s);
        const track = s.getVideoTracks()[0];
        const caps = (track?.getCapabilities?.() || {}) as MediaTrackCapabilities & { torch?: boolean };
        setTorchable(Boolean(caps.torch));
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      local?.getTracks().forEach((t) => t.stop());
    };
  }, [failed]);

  // The video element unmounts while a still is shown (fuel and odometer prompts), so attach on every mount.
  const attachVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      if (el && stream && el.srcObject !== stream) {
        el.srcObject = stream;
        el.play().catch(() => {});
      }
    },
    [stream],
  );

  const toggleTorch = async () => {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
    } catch {
      setTorchable(false);
    }
  };

  const shoot = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || shooting) return;
    setShooting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')?.drawImage(video, 0, 0);
      onCapture(await resizePhoto(canvas));
    } finally {
      setShooting(false);
    }
  };

  const picked = async (file: File | undefined) => {
    if (!file) return;
    setShooting(true);
    try {
      onCapture(await resizePhoto(file));
    } finally {
      setShooting(false);
    }
  };

  return (
    <div ref={rootRef} className="trip-cam" role="dialog" aria-modal="true" aria-label={title}>
      <header className="trip-cam__head">
        <button type="button" className="trip-cam__icon" onClick={onClose} aria-label="Close">
          <CloseIcon size={22} />
        </button>
        <div className="trip-cam__titles">
          <span className="trip-cam__title">{title}</span>
          <span className="trip-cam__counter">{counter}</span>
        </div>
        {torchable && !captured ? (
          <button type="button" className={`trip-cam__icon${torch ? ' is-on' : ''}`} onClick={toggleTorch} aria-label={torch ? 'Turn the light off' : 'Turn the light on'} aria-pressed={torch}>
            <FlashIcon size={20} />
          </button>
        ) : (
          <span className="trip-cam__icon" aria-hidden />
        )}
      </header>
      {progress ? (
        <div className="trip-cam__bars" aria-hidden>
          {progress.done.map((d, i) => (
            <span key={i} className={`${d ? 'is-done' : ''}${i === progress.at ? ' is-now' : ''}`} />
          ))}
        </div>
      ) : null}

      <div className="trip-cam__view">
        {captured ? (
          <img className="trip-cam__still" src={captured} alt={`${step.title} photo`} />
        ) : failed ? (
          <div className="trip-cam__fallback">{step.stencil ? <img className="trip-cam__stencil trip-cam__stencil--static" src={step.stencil} alt="" /> : <CameraIcon size={48} />}</div>
        ) : (
          <>
            <video ref={attachVideo} className="trip-cam__video" playsInline muted autoPlay />
            {step.stencil ? <img className="trip-cam__stencil" src={step.stencil} alt="" aria-hidden /> : null}
          </>
        )}
      </div>

      <div className="trip-cam__foot">
        <p className="trip-cam__step">{step.title}</p>
        <p className="trip-cam__hint">{step.hint}</p>
        {!online ? <p className="trip-cam__offline">Offline · photos are kept on this phone and upload when you’re back online</p> : null}
        {children || (
          <div className="trip-cam__controls">
            {failed ? (
              <Button variant="white" full icon={uploadMode ? <ImageIcon size={18} /> : <CameraIcon size={18} />} onClick={() => fileRef.current?.click()} loading={shooting}>
                {uploadMode ? 'Choose photo' : 'Take photo'}
              </Button>
            ) : (
              <>
                <button type="button" className="trip-cam__side" onClick={() => fileRef.current?.click()} aria-label="Upload a photo instead">
                  <ImageIcon size={22} />
                </button>
                <button type="button" className="trip-cam__shutter" onClick={shoot} disabled={!stream || shooting} aria-label={`Take the ${step.title} photo`} />
                <span className="trip-cam__side" aria-hidden />
              </>
            )}
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          {...(uploadMode ? {} : { capture: 'environment' as const })}
          hidden
          onChange={(e) => {
            picked(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
}

// ─── Sign ──────────────────────────────────────────────────────────────────────

function SignAgreement({ booking, onSigned }: { booking: Trip; onSigned: () => void }) {
  const [name, setName] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tripHref = `/profile/trips/${encodeURIComponent(booking.id)}`;
  const valid = name.trim().split(/\s+/).filter(Boolean).length >= 2 && agreed;

  const sign = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      await signAndStart(booking.id, name);
      trackEvent('agreement_signed');
      trackEvent('trip_started');
      onSigned();
    } catch (err) {
      setError(errorText(err, 'The agreement didn’t save. Try again.'));
      setBusy(false);
    }
  };

  return (
    <PageShell width="narrow" tinted>
      <div className="trip-sign">
        <h1 className="trip-page__h1">The short version</h1>
        <p className="trip-muted">What you’re agreeing to for this trip.</p>
        <p className="trip-body trip-body--strong">{formatTripRangeShort(booking.bookingDates, booking.listingSnapshot)}</p>
        <ShortVersion booking={booking} />
        <Link className="trip-link" to={`${tripHref}/agreement`} target="_blank">
          Read the full agreement
        </Link>
        <TextField label="Sign with your full name" placeholder="Full name, as on your licence" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        <Checkbox checked={agreed} onChange={setAgreed}>
          I’ve read the full rental agreement and I agree to it.
        </Checkbox>
        {error ? <p className="trip-error" role="alert">{error}</p> : null}
        <Button full onClick={sign} loading={busy} disabled={!valid}>
          {error ? 'Try again' : 'Sign and start my trip'}
        </Button>
      </div>
    </PageShell>
  );
}

// ─── End trip ──────────────────────────────────────────────────────────────────

function EndTrip({ booking, onEnded }: { booking: Trip; onEnded: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const host = personName(booking, 'host');
  const start: Record<string, any> = booking.guestCheckInReadings || {};
  const end: Record<string, any> = booking.guestReturnReadings || {};
  const photos = photoList(booking.guestReturnPhotos).length || Number(end.photoCount) || 0;
  const endKm = Number(end.odometerKm);
  const startKm = Number(start.odometerKm);
  const driven = endKm > 0 && startKm > 0 ? Math.max(0, Math.round(endKm - startKm)) : null;
  const readingsDone = endKm > 0 && Boolean(end.fuel);
  const ready = photos >= 8 && readingsDone;
  const readings =
    [endKm > 0 ? `${endKm.toLocaleString('en-CA')} km` : '', driven != null ? `${driven.toLocaleString('en-CA')} km driven` : '', end.fuel ? `Fuel ${FUEL_LABEL[String(end.fuel)]}` : '']
      .filter(Boolean)
      .join(' · ') || 'Fuel and odometer are required';

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await guestEndTrip(booking.id, booking.status);
      trackEvent('trip_ended');
      onEnded();
    } catch (err) {
      setError(errorText(err, 'Could not end the trip. Try again.'));
      setBusy(false);
    }
  };

  const row = (icon: ReactNode, title: string, detail: string, done: boolean) => (
    <li className={done ? 'is-done' : ''}>
      <span className="trip-sign__icon" aria-hidden>
        {icon}
      </span>
      <span>
        <b>{title}</b>
        <span>{detail}</span>
      </span>
      <span className="trip-endcheck__tick" aria-label={done ? 'Done' : 'Not done'}>
        {done ? <CheckIcon size={16} /> : null}
      </span>
    </li>
  );

  return (
    <PageShell width="narrow" tinted>
      <div className="trip-sign">
        <h1 className="trip-page__h1">Almost done</h1>
        <p className="trip-muted">Everything’s checked. Hold the button to end your trip.</p>
        <ul className="trip-sign__rows trip-endcheck">
          {row(<CameraIcon size={18} />, 'Return photos', `${photos} of 8 taken, odometer and fuel included`, photos >= 8)}
          {row(<GaugeIcon size={18} />, 'Odometer and fuel', readings, readingsDone)}
          {row(<KeyIcon size={18} />, 'Keys returned', `Hand them to ${host}`, true)}
        </ul>
        {error ? <p className="trip-error" role="alert">{error}</p> : null}
        <div className="trip-holdwrap">
          <HoldToEnd onEnd={finish} disabled={busy || !ready} />
        </div>
      </div>
    </PageShell>
  );
}
