import { Stack, useRootNavigationState, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';

import { message, StoreProvider, useStore } from '@/components/store';
import { QueryState, Screen } from '@/components/ui';
import { openStore, type Store } from '@/db/database';
import { reconcileReminders } from '@/features/hearings/reminders';
import { LockProvider } from '@/features/security/LockProvider';
import { useTheme } from '@/theme/useTheme';

export const unstable_settings = { initialRouteName: '(tabs)' };

export default function RootLayout() {
  const [store, setStore] = useState<Store>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    openStore().then((value) => { if (active) setStore(value); },
      (failure: unknown) => { if (active) setError(message(failure)); });
    return () => { active = false; };
  }, [revision]);
  if (!store) return <Screen top><QueryState error={error} retry={() => {
    setError('');
    setRevision((value) => value + 1);
  }} /></Screen>;
  return <StoreProvider store={store}><LockProvider><Navigation /></LockProvider></StoreProvider>;
}

function Navigation() {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const router = useRouter();
  const navigationKey = useRootNavigationState()?.key;
  const { records } = useStore();
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const sync = () => { void reconcileReminders(records).catch(() => undefined); };
    sync();
    const state = AppState.addEventListener('change', (value) => { if (value === 'active') sync(); });
    return () => state.remove();
  }, [records]);

  useEffect(() => {
    if (!navigationKey) return;
    const data = response?.notification.request.content.data;
    if (typeof data?.caseId !== 'string' || typeof data.hearingId !== 'string') return;
    router.push({ pathname: '/case/[id]/hearing/[hearingId]', params: { id: data.caseId, hearingId: data.hearingId } });
    Notifications.clearLastNotificationResponse();
  }, [navigationKey, response, router]);

  return <>
    <StatusBar style={dark ? 'light' : 'dark'} />
    <Stack screenOptions={{
      headerStyle: { backgroundColor: theme.background }, headerTintColor: theme.text, headerShadowVisible: false,
      contentStyle: { backgroundColor: theme.background },
    }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="case/new" options={{ title: 'Cases' }} />
      <Stack.Screen name="case/[id]/index" options={{ title: 'Case details' }} />
      <Stack.Screen name="case/[id]/edit" options={{ title: 'Case details' }} />
      <Stack.Screen name="case/[id]/hearing/[hearingId]" options={{ title: 'Hearing' }} />
      <Stack.Screen name="draft/[id]" options={{ title: 'Draft editor' }} />
      <Stack.Screen name="letterheads" options={{ title: 'Draft settings' }} />
      <Stack.Screen name="letterhead/[id]" options={{ title: 'Letterhead editor' }} />
      <Stack.Screen name="profile" options={{ title: 'Profile' }} />
      <Stack.Screen name="settings" options={{ title: 'CaseDairy' }} />
    </Stack>
  </>;
}

