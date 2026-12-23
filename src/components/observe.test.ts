import { configureObserve, reportObserveError, withObserveRoot } from '@/components/observe';

// jest-expo mocks native modules, so the lookup is forced to find none: the Expo Go case that
// crashed the app on launch with "Cannot find native module 'ExpoAppMetrics'".
jest.mock('expo', () => ({ ...jest.requireActual('expo'), requireOptionalNativeModule: () => null }));

describe('observe adapter (native metrics modules missing, as in Expo Go)', () => {
  it('turns configure and reportError into no-ops instead of throwing', () => {
    expect(() => configureObserve({ errorHandlingEnabled: false, networkTraces: false })).not.toThrow();
    expect(() => reportObserveError(new Error('x'))).not.toThrow();
  });

  it('returns the root component unchanged', () => {
    const Root = () => null;
    expect(withObserveRoot(Root)).toBe(Root);
  });
});
