import type { ComponentProps } from 'react';
import { PageShell, StateScreen } from '../ui';
import PageMeta from '../PageMeta';

type Props = ComponentProps<typeof StateScreen> & {
  metaTitle?: string;
  /** System states (404, errors) keep the footer; auth steps don't. */
  footer?: boolean;
};

/** A StateScreen card centred on the tinted page, inside the shared header. */
export default function StatePage({ metaTitle, footer, ...state }: Props) {
  return (
    <PageShell tinted width="center" hideFooter={!footer}>
      <PageMeta title={metaTitle ?? `${state.title} | Rent Your Ride`} noindex />
      <div className="ui-statepage">
        <StateScreen card {...state} />
      </div>
    </PageShell>
  );
}
