import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { type AdPlacement, hasAnyBannerUnit, isPlatformAdConfigured } from '@/ads/config';
import { type AdsSetup, IS_ADS_AVAILABLE, prepareAds, TEST_BANNER_UNIT_ID } from '@/ads/mobile-ads';
import { AD_WARM_UP_MS } from '@/ads/policy';

export type AdsStatus =
  /** No SDK (Expo Go), or nothing configured to show. The app simply has no ads. */
  | 'unavailable'
  /** Gathering consent and initializing, off the critical path. */
  | 'preparing'
  /** Consent settled and the SDK is up: banners may be requested. */
  | 'ready'
  /** Consent withheld or set-up failed. No ads this session; nothing is retried. */
  | 'blocked';

export type AdsContextValue = {
  status: AdsStatus;
  /** UMP wants an in-app way back to the consent form (EEA/UK). Drives the About-screen button. */
  privacyOptionsRequired: boolean;
  /** When the app process started, for the warm-up rule in `policy.ts`. */
  startedAt: number;
  /** Which placement owns the single app-wide banner slot. Re-renders consumers when it changes. */
  slotHeldBy: AdPlacement | null;
  /** Current slot owner, read without waiting for a render. */
  readSlot: () => AdPlacement | null;
  /** When the last banner anywhere went away, for the cooldown rule. */
  readLastReleasedAt: () => number | null;
  /** Takes the slot for `placement`. False when another placement already holds it. */
  claimSlot: (placement: AdPlacement) => boolean;
  releaseSlot: (placement: AdPlacement) => void;
  /** Applies a setup gathered elsewhere (the About screen's privacy-options form). */
  applySetup: (setup: AdsSetup) => void;
};

const UNAVAILABLE: AdsContextValue = {
  status: 'unavailable',
  privacyOptionsRequired: false,
  startedAt: 0,
  slotHeldBy: null,
  readSlot: () => null,
  readLastReleasedAt: () => null,
  claimSlot: () => false,
  releaseSlot: () => {},
  applySetup: () => {},
};

const AdsContext = createContext<AdsContextValue>(UNAVAILABLE);

/**
 * When the JS bundle started running — close enough to app launch for the warm-up rule, and read
 * once at module scope so it is a fixed point rather than something a re-render can move.
 */
const APP_STARTED_AT = Date.now();

/** Ads state for the whole app. Outside a provider this is the no-ads value, never an error. */
export function useAds(): AdsContextValue {
  return useContext(AdsContext);
}

/**
 * Owns consent, SDK start-up and the single banner slot.
 *
 * Nothing here is awaited by a screen: the provider renders its children immediately and the SDK
 * work happens in an effect, after a warm-up delay, so a slow or failing ad network can never
 * delay a lookup. If it all fails, `status` stays `blocked` and every banner stays hidden.
 */
export function AdsProvider({ children }: { children: React.ReactNode }) {
  const configured = useMemo(
    () =>
      IS_ADS_AVAILABLE &&
      isPlatformAdConfigured(Platform.OS === 'ios' ? 'ios' : 'android', __DEV__) &&
      hasAnyBannerUnit({ testUnitId: TEST_BANNER_UNIT_ID, development: __DEV__ }),
    []
  );
  const [status, setStatus] = useState<AdsStatus>(configured ? 'preparing' : 'unavailable');
  const [privacyOptionsRequired, setPrivacyOptionsRequired] = useState(false);
  const [slotHeldBy, setSlotHeldBy] = useState<AdPlacement | null>(null);

  // The slot is mirrored in a ref so two banners mounting in the same tick can't both read "free"
  // and both claim it. `setSlotHeldBy` only exists to re-render whoever is watching.
  const slotRef = useRef<AdPlacement | null>(null);
  const lastReleasedRef = useRef<number | null>(null);

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void prepareAds().then((setup) => {
        if (cancelled) return;
        setPrivacyOptionsRequired(setup.privacyOptionsRequired);
        setStatus(setup.canRequestAds ? 'ready' : 'blocked');
      });
    }, AD_WARM_UP_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [configured]);

  const claimSlot = useCallback((placement: AdPlacement) => {
    if (slotRef.current !== null && slotRef.current !== placement) return false;
    slotRef.current = placement;
    setSlotHeldBy(placement);
    return true;
  }, []);

  const releaseSlot = useCallback((placement: AdPlacement) => {
    if (slotRef.current !== placement) return;
    slotRef.current = null;
    lastReleasedRef.current = Date.now();
    setSlotHeldBy(null);
  }, []);

  const applySetup = useCallback((setup: AdsSetup) => {
    setPrivacyOptionsRequired(setup.privacyOptionsRequired);
    setStatus(setup.canRequestAds ? 'ready' : 'blocked');
  }, []);

  const value = useMemo<AdsContextValue>(
    () => ({
      status,
      privacyOptionsRequired,
      startedAt: APP_STARTED_AT,
      slotHeldBy,
      readSlot: () => slotRef.current,
      readLastReleasedAt: () => lastReleasedRef.current,
      claimSlot,
      releaseSlot,
      applySetup,
    }),
    [status, privacyOptionsRequired, slotHeldBy, claimSlot, releaseSlot, applySetup]
  );

  return <AdsContext value={value}>{children}</AdsContext>;
}
