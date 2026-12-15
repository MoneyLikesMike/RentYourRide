import { useEffect, useRef, type ReactNode } from 'react';
import PageShell from '../ui/PageShell';
import Scene from './Scene';
import { StatChips } from './parts';
import type { SceneName } from '../illustrations/scenes.generated';
import type { SceneCalendar } from '../illustrations/sceneCalendar';

type Props = {
  scene?: SceneName;
  /** The real month and days for the extension calendar scenes. */
  calendar?: SceneCalendar;
  /** Custom art instead of a scene (e.g. the W2 illustrations). */
  art?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  chips?: Array<{ label: string; icon?: ReactNode }>;
  note?: ReactNode;
  children?: ReactNode;
  /** Buttons, stacked. */
  actions: ReactNode;
};

/** A result: the scene, a Carter One title, optional chips, then the buttons. */
export function Celebration({ scene, calendar, art, title, subtitle, chips, note, children, actions }: Props) {
  // The result swaps in without a page load, so move focus to the title.
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section className="trip-celebrate">
      {scene ? <Scene name={scene} calendar={calendar} /> : art}
      <h1 ref={titleRef} tabIndex={-1} className="trip-celebrate__title">
        {title}
      </h1>
      {subtitle ? <p className="trip-celebrate__text">{subtitle}</p> : null}
      {chips?.length ? <StatChips chips={chips} /> : null}
      {children}
      {note ? <p className="trip-celebrate__note">{note}</p> : null}
      <div className="trip-celebrate__actions">{actions}</div>
    </section>
  );
}

/** A celebration as its own page: centred card on desktop, full screen on phones. */
export function CelebrationPage(props: Props) {
  return (
    <PageShell width="center" tinted>
      <div className="trip-celebrate-card">
        <Celebration {...props} />
      </div>
    </PageShell>
  );
}
