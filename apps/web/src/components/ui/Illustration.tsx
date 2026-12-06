import { useId, useMemo } from 'react';
import { ART_HTML, type ArtName } from '../illustrations/art.generated';

type Props = {
  name: ArtName;
  /** Rendered square size in px (artwork is drawn on a 160 grid). */
  size?: number;
  /** Decorative by default; pass a label to expose it. */
  label?: string;
};

/**
 * State illustrations ported from the boards. Markup is static and trusted
 * (generated at build time); gradient ids are made unique per instance so the
 * same illustration can appear twice on a page (e.g. light and dark previews).
 */
export default function Illustration({ name, size = 160, label }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const html = useMemo(() => {
    const raw = ART_HTML[name];
    const ids = Array.from(raw.matchAll(/\bid="([^"]+)"/g)).map((m) => m[1]);
    let out: string = raw;
    for (const id of new Set(ids)) {
      const next = `${id}-${uid}`;
      out = out
        .split(`id="${id}"`).join(`id="${next}"`)
        .split(`url(#${id})`).join(`url(#${next})`)
        .split(`href="#${id}"`).join(`href="#${next}"`);
    }
    return out;
  }, [name, uid]);

  const wide = name === 'requestSent';
  return (
    <div
      className={wide ? 'art cf' : 'art'}
      style={{ width: size, height: wide ? Math.round(size * (229 / 320)) : size }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
