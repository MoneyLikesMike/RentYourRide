import type { ReactNode } from 'react';
import Illustration from './Illustration';
import type { ArtName } from '../illustrations/art.generated';
import { cx } from './cx';

type Props = {
  illustration?: ArtName;
  title: string;
  text?: ReactNode;
  /** Buttons, stacked/wrapped under the text. */
  actions?: ReactNode;
  /** Wrap in a white card (use on the tinted page background). */
  card?: boolean;
  illustrationSize?: number;
};

/** One layout for every empty / error / confirmation state. */
export default function StateScreen({
  illustration,
  title,
  text,
  actions,
  card,
  illustrationSize = 160,
}: Props) {
  return (
    <section className={cx('ui-state', card && 'ui-state--card')}>
      {illustration ? <Illustration name={illustration} size={illustrationSize} /> : null}
      <div>
        <h1 className="ui-state__title">{title}</h1>
        {text ? <p className="ui-state__text">{text}</p> : null}
      </div>
      {actions ? <div className="ui-state__actions">{actions}</div> : null}
    </section>
  );
}
