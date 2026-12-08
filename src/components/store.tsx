import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert } from 'react-native';

import type { Store } from '@/db/database';

const StoreContext = createContext<Store | null>(null);
export function StoreProvider({ store, children }: { store: Store; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('The local database is unavailable.');
  return store;
}

export function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function useQuery<T>(read: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const retry = useRef<() => void>(() => undefined);
  const reload = useCallback(() => retry.current(), []);
  useFocusEffect(useCallback(() => {
    let active = true;
    let sequence = 0;
    function load() {
      const request = ++sequence;
      read().then((value) => {
        if (!active || request !== sequence) return;
        setData(value);
        setError('');
      }, (reason: unknown) => {
        if (active && request === sequence) setError(message(reason));
      });
    }
    retry.current = load;
    load();
    return () => { active = false; retry.current = () => undefined; };
  }, [read]));
  return { data, error, reload };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  async function run(action: () => Promise<unknown>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      Alert.alert('Could not complete the action', message(error));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return { busy, run };
}

export function confirm(title: string, detail: string, action: () => void, label = 'Delete') {
  Alert.alert(title, detail, [
    { text: 'Cancel', style: 'cancel' },
    { text: label, style: 'destructive', onPress: action },
  ]);
}

