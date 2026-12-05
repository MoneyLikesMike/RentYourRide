import React from 'react';
import { WentWrongScreen } from './states/ProblemScreens';

/**
 * Catches React render errors after splash so a bad provider/screen cannot
 * take down the whole process without a recoverable UI.
 */
export default class AppErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.warn('[AppErrorBoundary]', error?.message || error, info?.componentStack);
  }

  handleRetry = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      // Outside the navigator — close dismisses the boundary so the user is never trapped.
      return (
        <WentWrongScreen
          onRetry={this.handleRetry}
          onBack={this.handleRetry}
          backIcon="close"
        />
      );
    }
    return this.props.children;
  }
}
