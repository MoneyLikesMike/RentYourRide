import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import CheckInConditionPhotos, {
  CHECK_IN_PHOTO_STEPS,
  type ConditionPhoto,
} from '../components/CheckInConditionPhotos';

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

function PreviewShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="trips-page trips-wizard"
      style={{ margin: '0 auto', padding: '1.25rem', maxWidth: 390 }}
    >
      <div className="trips-page-head">
        <button type="button" className="trips-back" aria-label="Back">
          ‹
        </button>
        <h1 className="trips-page-title">{title}</h1>
      </div>
      {children}
    </div>
  );
}

function CapturePreview({ step }: { step: number }) {
  const label = CHECK_IN_PHOTO_STEPS[step];
  const hint =
    step === 5
      ? 'Fill the frame with the fuel gauge'
      : step === 6
        ? 'Fill the frame with the odometer reading'
        : step === 7
          ? 'Capture your ID clearly within the frame'
          : 'Position your vehicle within the frame';
  return (
    <div className="trips-wizard-step trips-photo-capture">
      <p className="trips-photo-step-label">{label}</p>
      <p className="trips-wizard-copy">{hint}</p>
      <div className="trips-photo-frame">
        <img
          src={PLACEHOLDERS[step]}
          alt=""
          className="trips-photo-placeholder trips-photo-placeholder--large"
        />
      </div>
      <button type="button" className="trips-btn trips-btn--primary">
        Take photo
      </button>
      <button type="button" className="trips-btn trips-btn--ghost">
        Choose from library
      </button>
      <button type="button" className="trips-btn trips-btn--ghost">
        Back
      </button>
    </div>
  );
}

function ReviewPreview() {
  const photos: ConditionPhoto[] = PLACEHOLDERS.map((src, i) => ({
    uri: src,
    preview: src,
    label: CHECK_IN_PHOTO_STEPS[i],
    step: i,
  }));
  return (
    <div className="trips-wizard-step">
      <h2 className="trips-photo-title">Review photos</h2>
      <p className="trips-wizard-copy">
        Check each shot before finishing. Add more photos if you need extra
        angles or damage documentation.
      </p>
      <div className="trips-photo-grid">
        {photos.map((p) => (
          <div
            key={p.label}
            className="trips-photo-cell trips-photo-cell--filled"
          >
            <img src={p.preview} alt={p.label} className="trips-photo-thumb" />
            <span className="trips-photo-slot-name">{p.label.toUpperCase()}</span>
          </div>
        ))}
      </div>
      <button type="button" className="trips-photo-add">
        <img src="/check-in/photoCamera.png" alt="" width={28} height={28} />
        Add more photos
      </button>
      <button type="button" className="trips-btn trips-btn--primary">
        Continue to check-in
      </button>
    </div>
  );
}

export default function DevCheckInPhotosPreview() {
  const [params] = useSearchParams();
  const view = params.get('view') || 'intro';

  const body = useMemo(() => {
    if (view === 'capture') return <CapturePreview step={0} />;
    if (view === 'fuel') return <CapturePreview step={5} />;
    if (view === 'review') return <ReviewPreview />;
    return (
      <CheckInConditionPhotos
        bookingId="preview"
        isCheckout={false}
        onBack={() => undefined}
        onComplete={() => undefined}
      />
    );
  }, [view]);

  return <PreviewShell title="Check in">{body}</PreviewShell>;
}
