import { requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';

type ObserveLib = typeof import('expo-observe');
type ObserveConfig = Parameters<ObserveLib['Observe']['configure']>[0];

/**
 * The one place the app touches `expo-observe`. Importing that package throws at load time when its
 * native modules are missing, which is the case in Expo Go (it only bundles Expo's own modules). So
 * it is required lazily, and only after both native modules are confirmed. Without them every
 * export below is a no-op and the app runs as normal, with no metrics.
 */
function loadObserve(): ObserveLib | null {
  if (!requireOptionalNativeModule('ExpoAppMetrics') || !requireOptionalNativeModule('ExpoObserve')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay lazy, see above
    return require('expo-observe') as ObserveLib;
  } catch {
    // Metrics are optional: a package that fails to load must not stop the app from starting.
    return null;
  }
}

const lib = loadObserve();

/** False in Expo Go. Metrics need a development or release build. */
export const IS_OBSERVE_AVAILABLE = lib !== null;

export function configureObserve(config: ObserveConfig): void {
  lib?.Observe.configure(config);
}

export async function setObserveConsent(consent: 'granted' | 'not-granted'): Promise<void> {
  if (!lib) throw new Error('Performance metrics are not available in Expo Go.');
  await lib.Observe.setConsent(consent);
}

export function reportObserveError(error: Error): void {
  lib?.Observe.reportError(error);
}

/** Measures time to first render from this wrapper. Returns `Component` unchanged without Observe. */
export function withObserveRoot(Component: ComponentType<Record<string, unknown>>): ComponentType<Record<string, unknown>> {
  return lib ? lib.ObserveRoot.wrap(Component) : Component;
}

/** Marks the point the user can act. Renders nothing, with or without Observe. */
export function ObserveInteractiveMarker() {
  const Marker = lib?.ObserveInteractiveMarker;
  return Marker ? <Marker /> : null;
}
