import * as Notifications from 'expo-notifications';
import { Alert, Platform } from 'react-native';

import type { Repository } from '@/db/repository';

import { planReminders } from './schedule';

const channel = 'hearings';
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

async function setChannel() {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(channel, {
    name: 'Hearing reminders',
    // The SDK re-exports the enum from a generated .types.js module.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}
function allowed(permission: Notifications.NotificationPermissionsStatus) {
  // eslint-disable-next-line import/namespace
  return permission.granted || permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}
export async function requestReminders() {
  await setChannel();
  const permission = await Notifications.getPermissionsAsync();
  return allowed(permission) || allowed(await Notifications.requestPermissionsAsync());
}

let syncQueue = Promise.resolve();
export function reconcileReminders(records: Repository): Promise<void> {
  const sync = syncQueue.then(async () => {
    await setChannel();
    const [settings, scheduled, permissions] = await Promise.all([
      records.getReminders(), Notifications.getAllScheduledNotificationsAsync(), Notifications.getPermissionsAsync(),
    ]);
    const desired = allowed(permissions) && settings.enabled
      ? planReminders(await records.scheduled(), settings, new Date(), Platform.OS === 'ios' ? 60 : 500)
      : [];
    const existing = new Set(scheduled.map((notification) => notification.identifier));
    const wanted = new Set(desired.map((reminder) => reminder.identifier));
    for (const item of scheduled) {
      if (item.identifier.startsWith('casedairy-hearing-') && !wanted.has(item.identifier)) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }
    for (const item of desired) {
      if (existing.has(item.identifier)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: item.identifier,
        content: {
          title: 'CaseDairy hearing reminder',
          body: item.kind === 'previous' ? 'You have a hearing tomorrow.' : 'You have a hearing today.',
          data: { hearingId: item.hearingId, caseId: item.caseId },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(item.at), channelId: channel },
      });
    }
  });
  syncQueue = sync.catch(() => undefined);
  return sync;
}
export async function refreshReminders(records: Repository) {
  try {
    await reconcileReminders(records);
  } catch {
    Alert.alert('Hearing reminders need attention', 'Your records are saved. Check notification and exact alarm permissions in your device settings, then save your reminder settings again.');
  }
}

