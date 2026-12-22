import Constants from 'expo-constants';
import * as SplashScreen from 'expo-splash-screen';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { ErrorFallback } from '@/components/error-fallback';
import { reportObserveError } from '@/components/observe';
import { buildObserveError, reportError, type ErrorSink } from '@/lib/error-reporting';

type Props = {
  children: ReactNode;
  /** Replaces the default fallback. Receives `reset`, which re-renders `children`. */
  renderFallback?: (reset: () => void) => ReactNode;
  /** Replaces the device-log sink, e.g. to forward reports to a monitoring service. */
  sink?: ErrorSink;
};

type State = { hasError: boolean };

/**
 * Catches errors thrown while React renders, in lifecycle methods and in constructors anywhere
 * below it, and shows a recovery screen instead of leaving the app blank.
 *
 * It does NOT catch errors in event handlers, async code, timers or native crashes; React doesn't
 * route those here and they keep their existing handling. An error thrown by the fallback itself
 * also escapes, which is why the fallback is kept minimal.
 *
 * Recovery is only ever user-initiated: "Try Again" clears the error and renders `children` again.
 * It touches no storage, so saved branches and recents survive, and if the same error comes back
 * the fallback simply returns, with no automatic retry loop.
 */
export class GlobalErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    reportError(
      error,
      info.componentStack,
      { platform: Platform.OS, appVersion: Constants.expoConfig?.version ?? null },
      this.props.sink
    );
    try {
      // Observe drops this unless the user opted in (About → Performance metrics). Only the error
      // type and component stack are sent, never the message: see `buildObserveError`.
      reportObserveError(buildObserveError(error, info.componentStack));
    } catch {
      // Reporting must never replace the fallback screen with a crash.
    }
    // The root layout holds the splash screen until fonts are ready. An error before that point
    // would otherwise leave the splash covering the fallback for good.
    SplashScreen.hideAsync().catch(() => {
      // Already hidden, or no splash to hide: either way there is nothing to recover.
    });
  }

  reset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return this.props.renderFallback ? this.props.renderFallback(this.reset) : <ErrorFallback onRetry={this.reset} />;
  }
}
