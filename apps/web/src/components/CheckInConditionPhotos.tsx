import { useCallback, useRef, useState } from 'react';
import { uploadConditionPhoto } from '../api/bookings';
import { ApiError } from '../api/http';

export type ConditionPhoto = {
  uri: string;
  preview: string;
  label: string;
  step: number;
};

export const CHECK_IN_PHOTO_STEPS = [
  'Front',
  'Passenger side',
  'Driver side',
  'Rear',
  'Interior',
  'Fuel gauge',
  'Odometer',
  'Proof of identification',
] as const;

const PLACEHOLDERS = [
  '/check-in/stencilFrontGreen.png',
  '/check-in/stencilSideGreen.png',
  '/check-in/stencilLeftSideGreen.png',
  '/check-in/stencilRearGreen.png',
  '/check-in/stencilInteriorGreen.png',
  '/check-in/fuel.png',
  '/check-in/gauges.png',
  '/check-in/drivingLicense1.png',
];

const INSTRUCTION_COPY =
  'Document the vehicles condition. We require a picture of all four sides of the vehicle , all four wheels, the odometer, fuel gauge, the interior and proof of identification. If there is any damage take photos and document them in the damage notes.';

const MAX_PHOTOS = 25;
const ADDITIONAL_LABEL = 'Additional';

function hintForStep(index: number): string {
  if (index === 5) return 'Fill the frame with the fuel gauge';
  if (index === 6) return 'Fill the frame with the odometer reading';
  if (index === 7) return 'Capture your ID clearly within the frame';
  return 'Position your vehicle within the frame';
}

type SubStep = 'intro' | 'capture' | 'review';

type Props = {
  bookingId: string;
  isCheckout: boolean;
  onBack: () => void;
  onComplete: (photos: ConditionPhoto[]) => void;
};

export default function CheckInConditionPhotos({
  bookingId,
  isCheckout,
  onBack,
  onComplete,
}: Props) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const libraryInputRef = useRef<HTMLInputElement>(null);
  const [sub, setSub] = useState<SubStep>('intro');
  const [currentStep, setCurrentStep] = useState(0);
  const [photos, setPhotos] = useState<ConditionPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addingExtra = sub === 'review';

  const requiredDone = CHECK_IN_PHOTO_STEPS.every((_, i) =>
    photos.some((p) => p.step === i && p.label !== ADDITIONAL_LABEL),
  );

  const handleFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      if (photos.length >= MAX_PHOTOS) {
        setError(`You can add up to ${MAX_PHOTOS} photos.`);
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const { uri } = await uploadConditionPhoto(bookingId, file);
        const preview = URL.createObjectURL(file);
        const isExtra = addingExtra || currentStep >= CHECK_IN_PHOTO_STEPS.length;
        const label = isExtra
          ? ADDITIONAL_LABEL
          : CHECK_IN_PHOTO_STEPS[currentStep];
        const step = isExtra ? photos.length : currentStep;
        const next = [...photos, { uri, preview, label, step }];
        setPhotos(next);
        if (!isExtra && currentStep >= CHECK_IN_PHOTO_STEPS.length - 1) {
          setSub('review');
        } else if (!isExtra) {
          setCurrentStep((s) => s + 1);
        }
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Could not upload photo',
        );
      } finally {
        setBusy(false);
      }
    },
    [addingExtra, bookingId, currentStep, photos],
  );

  const onCameraChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void handleFile(file);
  };

  const onLibraryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (addingExtra) {
      void (async () => {
        for (const file of files.slice(0, MAX_PHOTOS - photos.length)) {
          await handleFile(file);
        }
      })();
      return;
    }
    void handleFile(files[0]);
  };

  if (sub === 'intro') {
    return (
      <div className="trips-wizard-step">
        <h2 className="trips-photo-title">Show us the condition</h2>
        <p className="trips-wizard-copy">{INSTRUCTION_COPY}</p>
        <div className="trips-photo-grid" aria-hidden="true">
          {PLACEHOLDERS.map((src, i) => (
            <div key={src} className="trips-photo-cell">
              <img src={src} alt="" className="trips-photo-placeholder" />
              <span className="trips-photo-slot-name">
                {CHECK_IN_PHOTO_STEPS[i]}
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="trips-btn trips-btn--primary"
          onClick={() => {
            setCurrentStep(0);
            setSub('capture');
          }}
        >
          Continue
        </button>
        <button type="button" className="trips-btn trips-btn--ghost" onClick={onBack}>
          Back
        </button>
      </div>
    );
  }

  if (sub === 'capture') {
    const label = CHECK_IN_PHOTO_STEPS[currentStep];
    return (
      <div className="trips-wizard-step trips-photo-capture">
        <p className="trips-photo-step-label">{label}</p>
        <p className="trips-wizard-copy">{hintForStep(currentStep)}</p>
        <div className="trips-photo-frame">
          <img
            src={PLACEHOLDERS[currentStep]}
            alt=""
            className="trips-photo-placeholder trips-photo-placeholder--large"
          />
        </div>
        {error ? <p className="trips-error">{error}</p> : null}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={onCameraChange}
        />
        <input
          ref={libraryInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={onLibraryChange}
        />
        <button
          type="button"
          className="trips-btn trips-btn--primary"
          disabled={busy}
          onClick={() => cameraInputRef.current?.click()}
        >
          {busy ? 'Uploading…' : 'Take photo'}
        </button>
        <button
          type="button"
          className="trips-btn trips-btn--ghost"
          disabled={busy}
          onClick={() => libraryInputRef.current?.click()}
        >
          Choose from library
        </button>
        <button
          type="button"
          className="trips-btn trips-btn--ghost"
          disabled={busy}
          onClick={() => {
            if (currentStep === 0) setSub('intro');
            else setCurrentStep((s) => s - 1);
          }}
        >
          Back
        </button>
      </div>
    );
  }

  return (
    <div className="trips-wizard-step">
      <h2 className="trips-photo-title">Review photos</h2>
      <p className="trips-wizard-copy">
        Check each shot before finishing. Add more photos if you need extra
        angles or damage documentation.
      </p>
      <div className="trips-photo-grid">
        {photos.map((p, i) => (
          <div key={`${p.uri}-${i}`} className="trips-photo-cell trips-photo-cell--filled">
            <img src={p.preview || p.uri} alt={p.label} className="trips-photo-thumb" />
            <span className="trips-photo-slot-name">{p.label.toUpperCase()}</span>
          </div>
        ))}
      </div>
      {error ? <p className="trips-error">{error}</p> : null}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={onCameraChange}
      />
      <input
        ref={libraryInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={onLibraryChange}
      />
      {photos.length < MAX_PHOTOS ? (
        <button
          type="button"
          className="trips-photo-add"
          disabled={busy}
          onClick={() => libraryInputRef.current?.click()}
        >
          <img src="/check-in/photoCamera.png" alt="" width={28} height={28} />
          Add more photos
        </button>
      ) : null}
      <button
        type="button"
        className="trips-btn trips-btn--primary"
        disabled={busy || !requiredDone}
        onClick={() => onComplete(photos)}
      >
        {isCheckout ? 'Continue to check-out' : 'Continue to check-in'}
      </button>
      <button
        type="button"
        className="trips-btn trips-btn--ghost"
        onClick={() => setSub('intro')}
      >
        Back
      </button>
    </div>
  );
}
