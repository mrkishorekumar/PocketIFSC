import {
  buildErrorReport,
  buildObserveError,
  logToConsole,
  redactSensitive,
  reportError,
  type ErrorReport,
} from '@/lib/error-reporting';

const ENV = { platform: 'android', appVersion: '1.0.0' };
const NOW = new Date('2026-12-22T10:30:00.000Z');

describe('buildErrorReport', () => {
  it('captures message, stack, component stack, timestamp, platform and version', () => {
    const error = new Error('Boom');
    const report = buildErrorReport(error, '\n    at Screen\n    at App', ENV, NOW);
    expect(report).toEqual({
      message: 'Boom',
      stack: error.stack,
      componentStack: '\n    at Screen\n    at App',
      timestamp: '2026-12-22T10:30:00.000Z',
      platform: 'android',
      appVersion: '1.0.0',
    });
  });

  it('keeps a missing component stack and app version as null, never an empty string', () => {
    const report = buildErrorReport(new Error('x'), undefined, { platform: 'ios', appVersion: null }, NOW);
    expect(report.componentStack).toBeNull();
    expect(report.appVersion).toBeNull();
  });

  it.each([
    ['a string', 'plain text failure', 'plain text failure'],
    ['an object', { code: 7 }, 'Non-error value thrown: {"code":7}'],
    ['undefined', undefined, 'Non-error value thrown: undefined'],
  ])('describes %s that was thrown instead of an Error', (_name, thrown, message) => {
    const report = buildErrorReport(thrown, null, ENV, NOW);
    expect(report.message).toBe(message);
    expect(report.stack).toBeNull();
  });

  it('survives a thrown value that cannot be serialised', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(buildErrorReport(circular, null, ENV, NOW).message).toBe('Non-error value thrown (object)');
  });
});

describe('redactSensitive', () => {
  it.each([
    ['Bearer abc.def-123', 'Bearer [redacted]'],
    ['failed with token=sk_live_12345', 'failed with token=[redacted]'],
    ['password: hunter2', 'password: [redacted]'],
    ['{"api_key":"abc123"}', '{"api_key":"[redacted]"}'],
    ['contact jane.doe@example.com now', 'contact [email redacted] now'],
  ])('removes the secret in %j', (input, expected) => {
    expect(redactSensitive(input)).toBe(expected);
  });

  it('leaves bank codes alone, because they are public directory data', () => {
    expect(redactSensitive('No branch for HDFC0000001 (MICR 400240002)')).toBe(
      'No branch for HDFC0000001 (MICR 400240002)'
    );
  });

  it('truncates very long traces', () => {
    const out = redactSensitive('x'.repeat(10_000));
    expect(out.length).toBeLessThan(4100);
    expect(out.endsWith('[truncated]')).toBe(true);
  });

  it('redacts inside the stack and component stack of a report', () => {
    const error = new Error('request failed, token=abc123');
    const report = buildErrorReport(error, 'at Login (user@example.com)', ENV, NOW);
    expect(report.message).toBe('request failed, token=[redacted]');
    expect(report.stack).not.toContain('abc123');
    expect(report.componentStack).toBe('at Login ([email redacted])');
  });
});

describe('reportError', () => {
  it('passes the report to the sink and returns it', () => {
    const seen: ErrorReport[] = [];
    const report = reportError(new Error('Boom'), 'at X', ENV, (r) => seen.push(r));
    expect(seen).toHaveLength(1);
    expect(report).toBe(seen[0]);
    expect(report?.message).toBe('Boom');
  });

  it('never throws when the sink fails, so the fallback screen is not replaced by a crash', () => {
    const sink = () => {
      throw new Error('sink is broken');
    };
    expect(reportError(new Error('Boom'), null, ENV, sink)).toBeNull();
  });

  it('writes to the device log by default under a greppable tag', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      reportError(new Error('Boom'), null, ENV);
      expect(spy).toHaveBeenCalledWith('[PocketIFSC] Unhandled render error', expect.objectContaining({ message: 'Boom' }));
      expect(logToConsole).toBeDefined();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('buildObserveError (what may leave the device)', () => {
  it('keeps the error type and component stack but never the message or JS stack', () => {
    const thrown = new TypeError('No branch for HDFC0001234');
    const out = buildObserveError(thrown, '\n    at SearchScreen\n    at App');
    expect(out.name).toBe('TypeError');
    expect(out.message).toBe('Render error caught by GlobalErrorBoundary');
    expect(out.stack).toBe('TypeError: Render error caught by GlobalErrorBoundary\n    at SearchScreen\n    at App');
    expect(`${out.message}${out.stack}`).not.toContain('HDFC0001234');
  });

  it('uses a neutral name for non-Error throws and for names that are not identifiers', () => {
    expect(buildObserveError('HDFC0001234', null).name).toBe('NonError');
    const odd = new Error('x');
    odd.name = 'Bad name with HDFC0001234';
    expect(buildObserveError(odd, null).name).toBe('Error');
  });

  it('omits the component stack when React gives none', () => {
    expect(buildObserveError(new Error('x'), undefined).stack).toBe(
      'Error: Render error caught by GlobalErrorBoundary'
    );
  });
});
