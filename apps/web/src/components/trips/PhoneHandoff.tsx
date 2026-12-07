import { useMemo, type ReactNode } from 'react';
import qrcode from 'qrcode-generator';
import { APP_STORE_URL } from '../../constants/appStore';
import { AppleLogoIcon } from '../ui/icons';
import { publicWebUrl } from '../../utils/webOrigin';

/** A QR code drawn as one SVG path, dark modules on a white tile. */
export function QrCode({ value, size = 168, label }: { value: string; size?: number; label: string }) {
  const { d, count } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let path = '';
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (qr.isDark(r, c)) path += `M${c} ${r}h1v1h-1z`;
      }
    }
    return { d: path, count: n };
  }, [value]);
  return (
    <span className="trip-qr" style={{ width: size, height: size }}>
      <svg viewBox={`-2 -2 ${count + 4} ${count + 4}`} role="img" aria-label={label} shapeRendering="crispEdges">
        <rect x={-2} y={-2} width={count + 4} height={count + 4} fill="#FEFFFF" />
        <path d={d} fill="#17252A" />
      </svg>
    </span>
  );
}

type Step = { icon: ReactNode; title: string; sub: string };

/** Desktop: check-in and return happen on a phone. Three steps, a QR to the same URL and the store badge. */
export function PhoneHandoff({
  title,
  intro,
  steps,
  path,
  cardTitle = 'Open your trip on your phone',
  onContinueHere,
  continueLabel = 'Continue on this computer',
}: {
  title: string;
  intro: string;
  steps: Step[];
  /** Path on this site the QR opens, e.g. /profile/trips/abc/check-in. */
  path: string;
  cardTitle?: string;
  onContinueHere?: () => void;
  continueLabel?: string;
}) {
  const url = publicWebUrl(path);
  return (
    <div className="trip-handoff">
      <div className="trip-handoff__copy">
        <h1 className="trip-handoff__title">{title}</h1>
        <p className="trip-handoff__intro">{intro}</p>
        <ol className="trip-handoff__steps">
          {steps.map((s) => (
            <li key={s.title}>
              <span className="trip-handoff__icon" aria-hidden>
                {s.icon}
              </span>
              <span>
                <b>{s.title}</b>
                <span>{s.sub}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="trip-handoff__card">
        <h2>{cardTitle}</h2>
        <QrCode value={url} label={`QR code that opens ${url}`} />
        <p>Scan with your phone’s camera. It opens in your browser, or in the app if you have it.</p>
        <a className="trip-store" href={APP_STORE_URL} target="_blank" rel="noreferrer">
          <AppleLogoIcon size={18} /> App Store
        </a>
        {onContinueHere ? (
          <button type="button" className="trip-handoff__here" onClick={onContinueHere}>
            {continueLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Small QR card for the trip page (check in, end the trip). */
export function QrCard({ title, text, path }: { title: string; text: string; path: string }) {
  const url = publicWebUrl(path);
  return (
    <div className="trip-qrcard">
      <QrCode value={url} size={112} label={`QR code that opens ${url}`} />
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </div>
  );
}
