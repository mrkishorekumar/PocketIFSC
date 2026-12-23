import { type AdPlacement } from '@/ads/config';

/**
 * The one place that decides whether a banner may appear. Pure and synchronous, so the whole
 * policy is a table in `policy.test.ts` rather than something you have to reproduce on a device.
 *
 * The bias throughout is towards showing *fewer* ads: every rule here can only subtract.
 */

/**
 * No ad request in the first seconds after launch. Start-up is when the app copies the bundled
 * database into place and paints its first screen; an ad request competing for that is a slower
 * app for no revenue, and someone who opened the app to check one code may already be gone.
 */
export const AD_WARM_UP_MS = 5_000;

/**
 * Minimum gap between one banner disappearing and the next one appearing anywhere in the app.
 * Without it, tabbing between Search and Banks would request a fresh ad on every switch: churn
 * that burns impressions, data and battery while reading as a flickering interface.
 */
export const AD_COOLDOWN_MS = 30_000;

/**
 * How much real content a screen must have before it earns a banner. A three-row result list with
 * an ad under it reads as an ad with three results attached, so short screens stay clean.
 * Branch details is a single record, hence 1.
 */
export const MIN_CONTENT_ROWS: Record<AdPlacement, number> = {
  'search-results': 5,
  'bank-directory': 8,
  'branch-list': 5,
  'branch-details': 1,
};

export type AdHoldReason =
  /** No production unit configured for this placement (or a test unit was refused). */
  | 'no-unit'
  /** Native SDK missing (Expo Go), consent not gathered yet, or consent withheld. */
  | 'sdk-not-ready'
  /** Screen isn't the one the user is looking at. */
  | 'not-focused'
  | 'warming-up'
  | 'cooling-down'
  /** Another screen's banner already holds the single app-wide slot. */
  | 'slot-taken'
  /** The keyboard is up, so the user is typing: never put an ad under a moving layout. */
  | 'keyboard-open'
  | 'too-little-content';

export type AdDecision = { kind: 'show' } | { kind: 'hold'; reason: AdHoldReason };

export type AdGateInput = {
  placement: AdPlacement;
  /** `Date.now()` at the moment of the decision. */
  now: number;
  /** `Date.now()` when the app process started. */
  startedAt: number;
  /** When the last banner anywhere in the app went away, or `null` if none has yet. */
  lastReleasedAt: number | null;
  /** Which placement currently owns the single banner slot, if any. */
  slotHeldBy: AdPlacement | null;
  /** Rows of real content on this screen right now. */
  contentRows: number;
  focused: boolean;
  keyboardVisible: boolean;
  /** Consent gathered, SDK initialized and allowed to request ads. */
  sdkReady: boolean;
  /** A usable unit ID resolved for this placement. */
  unitConfigured: boolean;
};

const hold = (reason: AdHoldReason): AdDecision => ({ kind: 'hold', reason });

/**
 * Milliseconds until a hold could expire on its own, or `null` when the reason is not time-based.
 *
 * `warming-up` and `cooling-down` are the only two reasons that stop being true without anything
 * happening. Every other reason is driven by something that re-renders the banner when it changes
 * (focus, the keyboard, the result count, the slot), so only these two need a timer. Without one a
 * banner refused by the cooldown is simply never reconsidered.
 */
export function holdRetryDelay(
  reason: AdHoldReason,
  input: Pick<AdGateInput, 'now' | 'startedAt' | 'lastReleasedAt'>
): number | null {
  if (reason === 'warming-up') return Math.max(0, AD_WARM_UP_MS - (input.now - input.startedAt));
  if (reason === 'cooling-down' && input.lastReleasedAt !== null) {
    return Math.max(0, AD_COOLDOWN_MS - (input.now - input.lastReleasedAt));
  }
  return null;
}

/**
 * Note the ordering: a placement that already holds the slot skips the slot, warm-up and cooldown
 * checks. Those gate *starting* a banner; re-applying them to a running one would tear down an ad
 * the user is already looking at, which is both worse UX and a wasted impression.
 */
export function shouldShowAd(input: AdGateInput): AdDecision {
  if (!input.unitConfigured) return hold('no-unit');
  if (!input.sdkReady) return hold('sdk-not-ready');
  if (!input.focused) return hold('not-focused');
  if (input.keyboardVisible) return hold('keyboard-open');
  if (input.contentRows < MIN_CONTENT_ROWS[input.placement]) return hold('too-little-content');

  if (input.slotHeldBy === input.placement) return { kind: 'show' };
  if (input.slotHeldBy !== null) return hold('slot-taken');

  if (input.now - input.startedAt < AD_WARM_UP_MS) return hold('warming-up');
  if (input.lastReleasedAt !== null && input.now - input.lastReleasedAt < AD_COOLDOWN_MS) {
    return hold('cooling-down');
  }
  return { kind: 'show' };
}
