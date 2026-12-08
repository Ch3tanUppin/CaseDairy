import { router } from 'expo-router';
import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useCallback, useState } from 'react';
import { Alert, Linking, Platform, Switch, View } from 'react-native';

import { confirm, useAction, useQuery, useStore } from '@/components/store';
import { Button, Card, Field, Heading, Label, ListRow, QueryState, Row, Screen } from '@/components/ui';
import type { ReminderOptions } from '@/db/models';
import { createBackup, restoreBackup } from '@/features/backup/backup';
import { validReminders } from '@/features/backup/validation';
import { shareLocal } from '@/features/files/storage';
import { refreshReminders, requestReminders } from '@/features/hearings/reminders';
import { biometricAvailable, newPin, readLock, verifyBiometrics, verifyPin } from '@/features/security/credentials';
import { useLock } from '@/features/security/LockProvider';
import { en } from '@/i18n/en';

export function SettingsScreen() {
  const store = useStore();
  const query = useQuery(useCallback(() => store.records.getReminders(), [store]));
  const action = useAction();

  async function chooseBackup() {
    const result = await getDocumentAsync({
      type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const [selected] = result.assets;
    confirm('Replace records from this backup?', `Restoring ${selected.name} replaces all current cases, hearings, drafts, attachments, letterheads and reminder settings on this device.`,
      () => void action.run(async () => {
        await restoreBackup(store, new File(selected.uri));
        query.reload();
        await refreshReminders(store.records);
        Alert.alert('Backup restored', 'Your records and attachments are ready to use.');
      }), 'Restore backup');
  }

  return <Screen>
    <Heading title="Settings" />
    <ListRow title="User profile" detail="Contact details, registration numbers and signature" icon="person-outline" onPress={() => router.push('/profile')} />
    <ListRow title="Letterheads" detail="Saved layouts and logo or seal images" icon="document-outline" onPress={() => router.push('/letterheads')} />
    {(!query.data || query.error) ? <QueryState error={query.error} retry={query.reload} />
      : <RemindersForm key={JSON.stringify(query.data)} settings={query.data} reload={query.reload} />}
    <LockSettings />
    <Card>
      <Label tone="heading">Backup and restore</Label>
      <Label tone="muted">A backup includes your database, attachments, and profile images. Keep this unencrypted ZIP in a trusted location. Restore supports archives up to 128 MB.</Label>
      <Row>
        <Button label={action.busy ? 'Working…' : 'Export backup'} icon="download-outline" disabled={action.busy}
          onPress={() => void action.run(async () => shareLocal(await createBackup(store), 'application/zip'))} />
        <Button label="Restore backup" icon="folder-open-outline" variant="secondary" disabled={action.busy}
          onPress={() => void action.run(chooseBackup)} />
      </Row>
    </Card>
    <Card>
      <Label tone="heading">Privacy policy</Label>
      {en.privacy.map((paragraph) => <Label key={paragraph} tone="muted">{paragraph}</Label>)}
      <Label tone="heading">Legal disclaimer</Label>
      <Label tone="muted">{en.disclaimer}</Label>
    </Card>
  </Screen>;
}

function RemindersForm({ settings, reload }: { settings: ReminderOptions; reload: () => void }) {
  const { records } = useStore();
  const [value, setValue] = useState(settings);
  const [lead, setLead] = useState(String(settings.leadMinutes));
  const action = useAction();
  return <Card>
    <Label tone="heading">Hearing reminders</Label>
    <Row>
      <View style={{ flex: 1 }}><Label>Enable local reminders</Label></View>
      <Switch accessibilityLabel="Enable local reminders" value={value.enabled}
        onValueChange={(enabled) => setValue({ ...value, enabled })} />
    </Row>
    <Field label="Day-before reminder (24-hour)" value={value.dayBeforeHour} placeholder="18:00"
      onChangeText={(dayBeforeHour) => setValue({ ...value, dayBeforeHour })} />
    <Field label="Morning reminder time (24-hour)" value={value.morningHour} placeholder="07:00"
      onChangeText={(morningHour) => setValue({ ...value, morningHour })} />
    <Field label="Minimum lead time in minutes" value={lead} keyboardType="number-pad" maxLength={3} onChangeText={setLead} />
    <Label tone="muted">For early hearings, the morning reminder moves earlier when possible. Notifications keep case details off the lock screen.</Label>
    <Button label="Save reminders" disabled={action.busy} onPress={() => void action.run(async () => {
      const next = { ...value, leadMinutes: lead.trim() ? Number(lead) : NaN };
      if (!validReminders(next)) throw new Error('Use HH:MM times and a lead time between 0 and 720 minutes.');
      if (next.enabled && !await requestReminders()) {
        Alert.alert('Notifications are off', 'Allow CaseDairy notifications in device settings to use hearing reminders.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Open settings', onPress: () => { void Linking.openSettings(); } },
        ]);
        return;
      }
      await records.saveReminders(next);
      await refreshReminders(records);
      reload();
    })} />
    {Platform.OS === 'android' && <Button label="Android exact alarm settings" variant="secondary" onPress={() => void action.run(
      () => Linking.sendIntent('android.settings.REQUEST_SCHEDULE_EXACT_ALARM').catch(() => Linking.openSettings()),
    )} />}
  </Card>;
}

function LockSettings() {
  const lock = useLock();
  const [pin, setPin] = useState('');
  const [repeat, setRepeat] = useState('');
  const [current, setCurrent] = useState('');
  const action = useAction();
  const { config } = lock;

  async function authorize() {
    if (config.pin) {
      if (!await verifyPin(current)) throw new Error('Enter your current PIN.');
    } else if (config.biometrics && !await verifyBiometrics()) {
      throw new Error('Authenticate to change your app lock.');
    }
    return readLock();
  }

  return <Card>
    <Label tone="heading">App lock</Label>
    <Label tone="muted">Require your PIN or biometrics when opening CaseDairy and when returning from another app.</Label>
    {config.pin && <Field label="Current PIN" value={current} secureTextEntry keyboardType="number-pad" maxLength={12} onChangeText={setCurrent} />}
    <Field label={config.pin ? 'New PIN' : 'Set a PIN'} value={pin} secureTextEntry keyboardType="number-pad"
      placeholder="6 to 12 digits" maxLength={12} onChangeText={setPin} />
    <Field label="Repeat new PIN" value={repeat} secureTextEntry keyboardType="number-pad" maxLength={12} onChangeText={setRepeat} />
    <Row>
      <Button label="Save PIN" disabled={action.busy || !pin || !repeat} onPress={() => void action.run(async () => {
        if (pin !== repeat) throw new Error('The PIN entries do not match.');
        const credential = await newPin(pin);
        await lock.save({ ...await authorize(), pin: credential });
        setPin(''); setRepeat(''); setCurrent('');
      })} />
      {config.pin && <Button label="Remove PIN" variant="secondary" disabled={action.busy} onPress={() => void action.run(async () => {
        const saved = await authorize();
        await lock.save({ biometrics: saved.biometrics });
        setCurrent('');
      })} />}
    </Row>
    <Button label={config.biometrics ? 'Disable biometrics' : 'Enable biometrics'} variant="secondary" icon="finger-print-outline"
      disabled={action.busy} onPress={() => void action.run(async () => {
        const saved = await authorize();
        if (!saved.biometrics && (!await biometricAvailable() || !await verifyBiometrics())) {
          throw new Error('Enrol and verify a supported fingerprint or face in device settings.');
        }
        await lock.save({ ...saved, biometrics: !saved.biometrics });
        setCurrent('');
      })} />
    {(config.pin || config.biometrics) && <Button label="Lock now" variant="secondary" icon="lock-closed-outline" onPress={lock.lock} />}
  </Card>;
}

