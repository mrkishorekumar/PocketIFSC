/**
 * What gets recorded when the app catches an unexpected render error.
 *
 * The full report (message, stack) only goes to the device log, where `adb logcat` / Xcode / a
 * bug-report attachment can read it. A reduced copy (error type and component stack, no message)
 * goes to Observe if the user opted in: see `buildObserveError`. The sink is a parameter so the
 * log destination can change without touching the error boundary.
 */
export type ErrorReport = {
  message: string;
  stack: string | null;
  componentStack: string | null;
  /** ISO 8601, UTC. */
  timestamp: string;
  platform: string;
  appVersion: string | null;
};

export type ErrorEnvironment = {
  platform: string;
  appVersion: string | null;
};

export type ErrorSink = (report: ErrorReport) => void;

/** A trace this long is already enough to find the failing component; the rest is noise. */
const MAX_FIELD_LENGTH = 4000;

// Nothing in this app handles credentials, but an error message can echo whatever it was given, so
// the usual secret shapes are removed before anything is written to a log that outlives the app.
const REDACTIONS: readonly (readonly [RegExp, string])[] = [
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]'],
  [/\b(password|passwd|pwd|secret|token|api[_-]?key|authorization|auth)(["']?\s*[:=]\s*)(["']?)[^\s"',;&]+/gi, '$1$2$3[redacted]'],
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email redacted]'],
];

export function redactSensitive(text: string): string {
  let result = text;
  for (const [pattern, replacement] of REDACTIONS) result = result.replace(pattern, replacement);
  return result.length > MAX_FIELD_LENGTH ? `${result.slice(0, MAX_FIELD_LENGTH)}… [truncated]` : result;
}

/** Anything can be thrown in JavaScript, so a non-Error value is described rather than assumed. */
function describeThrown(thrown: unknown): { message: string; stack: string | null } {
  if (thrown instanceof Error) return { message: thrown.message || thrown.name, stack: thrown.stack ?? null };
  if (typeof thrown === 'string') return { message: thrown, stack: null };
  try {
    return { message: `Non-error value thrown: ${JSON.stringify(thrown)}`, stack: null };
  } catch {
    // Circular structures and BigInts make JSON.stringify throw; the type name is all that's safe.
    return { message: `Non-error value thrown (${typeof thrown})`, stack: null };
  }
}

export function buildErrorReport(
  thrown: unknown,
  componentStack: string | null | undefined,
  environment: ErrorEnvironment,
  now: Date = new Date()
): ErrorReport {
  const { message, stack } = describeThrown(thrown);
  return {
    message: redactSensitive(message),
    stack: stack === null ? null : redactSensitive(stack),
    componentStack: componentStack ? redactSensitive(componentStack) : null,
    timestamp: now.toISOString(),
    platform: environment.platform,
    appVersion: environment.appVersion,
  };
}

/** The default sink: the device log, under one greppable tag. */
export const logToConsole: ErrorSink = (report) => {
  console.error('[PocketIFSC] Unhandled render error', report);
};

/**
 * Builds a report and hands it to `sink`. Reporting runs while the app is already failing, so it
 * must never throw itself: a broken sink would otherwise replace the fallback screen with a crash.
 */
export function reportError(
  thrown: unknown,
  componentStack: string | null | undefined,
  environment: ErrorEnvironment,
  sink: ErrorSink = logToConsole
): ErrorReport | null {
  try {
    const report = buildErrorReport(thrown, componentStack, environment);
    sink(report);
    return report;
  } catch {
    return null;
  }
}

/**
 * The only part of a render error that may leave the device through Observe: the error's type name
 * and the component stack. The message and JS stack are dropped on purpose, because they can echo
 * a searched IFSC/MICR code (AGENTS.md). Component names and file paths hold no user data.
 */
export function buildObserveError(thrown: unknown, componentStack: string | null | undefined): Error {
  const rawName = thrown instanceof Error ? thrown.name : 'NonError';
  // The name is developer-chosen, but a custom class could put anything in it, so it is checked.
  const name = /^[A-Za-z_$][\w$]{0,60}$/.test(rawName) ? rawName : 'Error';
  const error = new Error('Render error caught by GlobalErrorBoundary');
  error.name = name;
  error.stack = `${name}: ${error.message}${componentStack ? redactSensitive(componentStack) : ''}`;
  return error;
}
