import { useEffect, useId, useMemo, useRef } from 'react';
import { SCENES, type SceneName } from '../illustrations/scenes.generated';
import { withSceneCalendar, type SceneCalendar } from '../illustrations/sceneCalendar';

type Props = {
  name: SceneName;
  /** Rendered width in px; the scenes are drawn 320 × 229. */
  width?: number;
  /** Real month and days for the extension calendars. */
  calendar?: SceneCalendar;
};

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The app's trip and hosting scenes. They play once when the screen appears. With Reduce Motion,
 * one-shot animations jump to their last frame and loops stop.
 */
export default function Scene({ name, width = 310, calendar }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const ref = useRef<HTMLDivElement>(null);
  const { scope, html: baseHtml } = SCENES[name];
  const html = useMemo(
    () => withSceneCalendar(baseHtml, calendar),
    [baseHtml, calendar?.month, calendar?.fromDay, calendar?.toDay], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const markup = useMemo(() => {
    const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g)).map((m) => m[1]);
    let out: string = html;
    for (const id of new Set(ids)) {
      const next = `${id}-${uid}`;
      out = out
        .split(`id="${id}"`).join(`id="${next}"`)
        .split(`url(#${id})`).join(`url(#${next})`)
        .split(`href="#${id}"`).join(`href="#${next}"`);
    }
    return out;
  }, [html, uid]);

  useEffect(() => {
    const node = ref.current;
    if (!node || !reducedMotion() || typeof node.getAnimations !== 'function') return;
    for (const animation of node.getAnimations({ subtree: true })) {
      const timing = animation.effect?.getTiming();
      if (timing?.iterations === Infinity) animation.cancel();
      else animation.finish();
    }
  }, [markup]);

  const scale = width / 320;
  return (
    <div className="trip-scene" style={{ width, height: Math.round(229 * scale) }} aria-hidden>
      <div
        ref={ref}
        className={scope}
        style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: 320, height: 229 }}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    </div>
  );
}
