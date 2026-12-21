import { NativeTabs } from 'expo-router/native-tabs';

import { useReviewedSaved } from '@/hooks/user-data';

export default function TabsLayout() {
  const saved = useReviewedSaved();
  const flagged = saved.status === 'done' ? saved.data.filter((s) => s.status.kind !== 'unchanged').length : 0;
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="(lookup)">
        <NativeTabs.Trigger.Label>Lookup</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="number" md="numbers" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search">
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="banks">
        <NativeTabs.Trigger.Label>Banks</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="building.columns" md="account_balance" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="saved">
        <NativeTabs.Trigger.Label>Saved</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="star" md="star" />
        {flagged > 0 && <NativeTabs.Trigger.Badge>{String(flagged)}</NativeTabs.Trigger.Badge>}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
