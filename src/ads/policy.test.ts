import { type AdPlacement } from '@/ads/config';
import {
  AD_COOLDOWN_MS,
  AD_WARM_UP_MS,
  type AdGateInput,
  holdRetryDelay,
  MIN_CONTENT_ROWS,
  shouldShowAd,
} from '@/ads/policy';

const NOW = 1_700_000_000_000;

/** A request that is allowed: each test spoils exactly one thing about it. */
function eligible(over: Partial<AdGateInput> = {}): AdGateInput {
  return {
    placement: 'search-results',
    now: NOW,
    startedAt: NOW - AD_WARM_UP_MS - 1,
    lastReleasedAt: null,
    slotHeldBy: null,
    contentRows: 20,
    focused: true,
    keyboardVisible: false,
    sdkReady: true,
    unitConfigured: true,
    ...over,
  };
}

describe('shouldShowAd', () => {
  it('shows a banner on a settled, focused screen with plenty of content', () => {
    expect(shouldShowAd(eligible())).toEqual({ kind: 'show' });
  });

  it.each([
    ['no ad unit is configured', { unitConfigured: false }, 'no-unit'],
    ['consent or the SDK is not ready', { sdkReady: false }, 'sdk-not-ready'],
    ['the screen is not the one being looked at', { focused: false }, 'not-focused'],
    ['the keyboard is up', { keyboardVisible: true }, 'keyboard-open'],
    ['the screen has too little content', { contentRows: 2 }, 'too-little-content'],
    ['another screen holds the slot', { slotHeldBy: 'bank-directory' as AdPlacement }, 'slot-taken'],
    ['the app only just started', { startedAt: NOW - 1 }, 'warming-up'],
    ['a banner disappeared moments ago', { lastReleasedAt: NOW - 1 }, 'cooling-down'],
  ])('holds when %s', (_case, over, reason) => {
    expect(shouldShowAd(eligible(over))).toEqual({ kind: 'hold', reason });
  });

  it('reports the most fundamental reason first, so "no ad unit" never reads as "no content"', () => {
    expect(shouldShowAd(eligible({ unitConfigured: false, sdkReady: false, contentRows: 0 }))).toEqual({
      kind: 'hold',
      reason: 'no-unit',
    });
  });

  describe('a banner that is already on screen', () => {
    const running = { slotHeldBy: 'search-results' as AdPlacement };

    it('keeps running instead of being torn down by the cooldown', () => {
      expect(shouldShowAd(eligible({ ...running, lastReleasedAt: NOW - 1 }))).toEqual({ kind: 'show' });
    });

    it('keeps running during the start-up warm-up window', () => {
      expect(shouldShowAd(eligible({ ...running, startedAt: NOW - 1 }))).toEqual({ kind: 'show' });
    });

    it('still goes away when the keyboard opens', () => {
      expect(shouldShowAd(eligible({ ...running, keyboardVisible: true }))).toEqual({
        kind: 'hold',
        reason: 'keyboard-open',
      });
    });

    it('still goes away when results shrink below the minimum', () => {
      expect(shouldShowAd(eligible({ ...running, contentRows: 1 }))).toEqual({
        kind: 'hold',
        reason: 'too-little-content',
      });
    });
  });

  describe('timing boundaries', () => {
    it('waits out the full warm-up before the first banner of a session', () => {
      expect(shouldShowAd(eligible({ startedAt: NOW - AD_WARM_UP_MS + 1 }))).toEqual({
        kind: 'hold',
        reason: 'warming-up',
      });
      expect(shouldShowAd(eligible({ startedAt: NOW - AD_WARM_UP_MS }))).toEqual({ kind: 'show' });
    });

    it('waits out the full cooldown after a banner goes away', () => {
      expect(shouldShowAd(eligible({ lastReleasedAt: NOW - AD_COOLDOWN_MS + 1 }))).toEqual({
        kind: 'hold',
        reason: 'cooling-down',
      });
      expect(shouldShowAd(eligible({ lastReleasedAt: NOW - AD_COOLDOWN_MS }))).toEqual({ kind: 'show' });
    });
  });

  describe('per-placement content minimums', () => {
    it.each(Object.entries(MIN_CONTENT_ROWS))('%s needs %i rows', (placement, min) => {
      const at = (contentRows: number) =>
        shouldShowAd(eligible({ placement: placement as AdPlacement, contentRows }));
      expect(at(min - 1)).toEqual({ kind: 'hold', reason: 'too-little-content' });
      expect(at(min)).toEqual({ kind: 'show' });
    });

    it('never shows an ad on an empty screen', () => {
      for (const placement of Object.keys(MIN_CONTENT_ROWS) as AdPlacement[]) {
        expect(shouldShowAd(eligible({ placement, contentRows: 0 }))).toEqual({
          kind: 'hold',
          reason: 'too-little-content',
        });
      }
    });
  });
});

describe('holdRetryDelay (a time-based hold has to be reconsidered)', () => {
  it('waits out whatever is left of the warm-up', () => {
    expect(holdRetryDelay('warming-up', { now: NOW, startedAt: NOW - 1_000, lastReleasedAt: null })).toBe(
      AD_WARM_UP_MS - 1_000
    );
  });

  it('waits out whatever is left of the cooldown', () => {
    expect(holdRetryDelay('cooling-down', { now: NOW, startedAt: NOW, lastReleasedAt: NOW - 10_000 })).toBe(
      AD_COOLDOWN_MS - 10_000
    );
  });

  it('never asks to wait a negative time', () => {
    expect(holdRetryDelay('warming-up', { now: NOW, startedAt: NOW - 10 * AD_WARM_UP_MS, lastReleasedAt: null })).toBe(0);
  });

  it.each(['no-unit', 'sdk-not-ready', 'not-focused', 'keyboard-open', 'too-little-content', 'slot-taken'] as const)(
    'schedules nothing for %s, which only changes when something re-renders the banner',
    (reason) => {
      expect(holdRetryDelay(reason, { now: NOW, startedAt: NOW, lastReleasedAt: NOW })).toBeNull();
    }
  );

  it('schedules nothing for a cooldown that has no previous banner to measure from', () => {
    expect(holdRetryDelay('cooling-down', { now: NOW, startedAt: NOW, lastReleasedAt: null })).toBeNull();
  });

  it('is exactly long enough: re-running the gate after the wait lets the banner through', () => {
    const held = eligible({ lastReleasedAt: NOW - 1 });
    const decision = shouldShowAd(held);
    expect(decision).toEqual({ kind: 'hold', reason: 'cooling-down' });
    const wait = holdRetryDelay('cooling-down', held);
    expect(wait).not.toBeNull();
    expect(shouldShowAd({ ...held, now: NOW + wait! })).toEqual({ kind: 'show' });
  });
});
