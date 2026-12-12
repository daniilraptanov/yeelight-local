import { requireNativeModule } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

import type { LocalReminder } from '../domain/reminders.ts';

const native = requireNativeModule<{
  readCaffeineSettings(): string | null;
  writeCaffeineSettings(settings: string): void;
  replaceReminders(plan: string): void;
  notificationsAvailable(): boolean;
}>('WellnessReminders');

export const readCaffeineSettings = () => native.readCaffeineSettings();
export const writeCaffeineSettings = (settings: string) => native.writeCaffeineSettings(settings);
export const notificationsAvailable = () => native.notificationsAvailable();

export function replaceReminders(reminders: readonly LocalReminder[]): void {
  native.replaceReminders(JSON.stringify(reminders));
}

export async function requestReminderPermission(): Promise<boolean> {
  if (Number(Platform.Version) < 33) {
    return true;
  }
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  return await PermissionsAndroid.request(permission) === PermissionsAndroid.RESULTS.GRANTED;
}
