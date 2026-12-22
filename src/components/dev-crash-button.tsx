import { useState } from 'react';

import { Button } from '@/components/ui';

function Crasher(): never {
  throw new Error('Simulated render error from the development test button');
}

/**
 * Development-only: throws during render so the global error boundary can be exercised by hand
 * (About screen → "Simulate render error"). `__DEV__` is false in release builds, so this renders
 * nothing there and Metro drops the code path; it can't be triggered in production.
 */
export function DevCrashButton() {
  const [crash, setCrash] = useState(false);
  if (!__DEV__) return null;
  if (crash) return <Crasher />;
  return (
    <Button
      label="Simulate render error"
      accessibilityHint="Development builds only. Triggers the global error screen."
      onPress={() => setCrash(true)}
      danger
      icon="warning"
    />
  );
}
