import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { message, useAction } from '@/components/store';
import { Button, Field, Heading, Label, QueryState, Screen } from '@/components/ui';
import { useTheme } from '@/theme/useTheme';

import { readLock, verifyBiometrics, verifyPin, writeLock, type LockConfig } from './credentials';

type Lock = { config: LockConfig; save: (config: LockConfig) => Promise<void>; lock: () => void };
const LockContext = createContext<Lock | null>(null);
export function useLock() {
  const state = useContext(LockContext);
  if (!state) throw new Error('App lock is unavailable.');
  return state;
}

export function LockProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<LockConfig>();
  const [locked, setLocked] = useState(false);
  const [away, setAway] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const theme = useTheme();
  const enabled = Boolean(config?.pin || config?.biometrics);

  useEffect(() => {
    let active = true;
    readLock().then((saved) => {
      if (!active) return;
      setConfig(saved);
      setLocked(Boolean(saved.pin || saved.biometrics));
      setError('');
    }, (failure: unknown) => { if (active) setError(message(failure)); });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (!enabled) return;
    const subscription = AppState.addEventListener('change', (state) => {
      setAway(state !== 'active');
      if (state === 'background') setLocked(true);
    });
    return () => subscription.remove();
  }, [enabled]);

  if (!config) return <Screen top><QueryState error={error} retry={() => setRevision((value) => value + 1)} /></Screen>;
  const blocked = enabled && (locked || away);
  return <LockContext.Provider value={{ config, lock: () => setLocked(true), save: async (next) => {
    await writeLock(next);
    setConfig(next);
    setAway(false);
  } }}>
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, opacity: blocked ? 0 : 1 }} pointerEvents={blocked ? 'none' : 'auto'}
        importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={blocked}>
        {children}
      </View>
      {blocked && <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]}>
        <UnlockScreen config={config} unlock={() => setLocked(false)} />
      </View>}
    </View>
  </LockContext.Provider>;
}

function UnlockScreen({ config, unlock }: { config: LockConfig; unlock: () => void }) {
  const [pin, setPin] = useState('');
  const [invalid, setInvalid] = useState('');
  const action = useAction();
  return <Screen top>
    <Heading title="CaseDairy is locked" detail="Unlock to view your diary." />
    {!!config.pin && <>
      <Field label="PIN" value={pin} secureTextEntry keyboardType="number-pad" maxLength={12} onChangeText={setPin} />
      <Button label="Unlock with PIN" disabled={action.busy || pin.length < 6} onPress={() => void action.run(async () => {
        if (await verifyPin(pin)) unlock();
        else { setInvalid('That PIN did not match.'); setPin(''); }
      })} />
    </>}
    {config.biometrics && <Button label="Unlock with biometrics" icon="finger-print-outline" variant={config.pin ? 'secondary' : 'primary'}
      disabled={action.busy} onPress={() => void action.run(async () => {
        if (await verifyBiometrics()) unlock();
        else setInvalid('Biometric unlock did not complete.');
      })} />}
    {!!invalid && <Label tone="muted">{invalid}</Label>}
  </Screen>;
}

