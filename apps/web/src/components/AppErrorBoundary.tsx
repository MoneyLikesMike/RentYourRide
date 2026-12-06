import { Component, type ReactNode } from 'react';
import StatePage from './auth/StatePage';
import { Button } from './ui';

type Props = { children: ReactNode; resetKey?: string };
type State = { failed: boolean; key?: string };

/** Catches render errors so a crash shows "Something went wrong" instead of a blank page. */
export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    // Navigating somewhere else clears the error.
    if (props.resetKey !== state.key) return { failed: false, key: props.resetKey };
    return null;
  }

  componentDidCatch(error: unknown) {
    console.error('Render error', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <StatePage
        footer
        illustration="somethingWrong"
        title="Something went wrong"
        text="We couldn’t load this page. Try again, and tell us if it keeps happening."
        actions={
          <>
            <Button onClick={() => window.location.reload()}>Try again</Button>
            <Button variant="secondary" href="/contact">
              Contact support
            </Button>
          </>
        }
      />
    );
  }
}
