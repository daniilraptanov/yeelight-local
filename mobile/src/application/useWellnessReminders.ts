import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create, useStore } from 'zustand';

import { caffeineReminders, sleepReminders } from '../domain/reminders.ts';
import {
  notificationsAvailable, replaceReminders, requestReminderPermission as requestAndroidPermission,
} from '../platform/androidReminders.ts';
import { caffeineStore } from './caffeineStore.ts';
import { sleepStore } from './sleepStore.ts';

const useStatus = create<{ notice: string | null }>(() => ({ notice: null }));

function refreshPermissionStatus(): void {
  useStatus.setState({
    notice: notificationsAvailable() ? null : 'Дозволь сповіщення в налаштуваннях Android.',
  });
}

export async function requestReminderPermission(): Promise<void> {
  try {
    await requestAndroidPermission();
    refreshPermissionStatus();
  } catch {
    useStatus.setState({ notice: 'Не вдалося перевірити доступ до сповіщень Android.' });
  }
}

export function useWellnessReminders(): void {
  const sleep = useStore(sleepStore, state => state.plan);
  const wakeAt = useStore(sleepStore, state => state.entries[0]?.wakeAt ?? null);
  const caffeine = useStore(caffeineStore);

  useEffect(() => {
    function sync() {
      try {
        const plan = [
          ...sleepReminders(sleep),
          ...(caffeine.reminders ? caffeineReminders(wakeAt, caffeine.offsets) : []),
        ];
        replaceReminders(plan);
        refreshPermissionStatus();
      } catch {
        useStatus.setState({ notice: 'Не вдалося запланувати нагадування.' });
      }
    }
    sync();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') sync();
    });
    return () => subscription.remove();
  }, [sleep, wakeAt, caffeine]);
}

export function useReminderStatus(enabled: boolean): string | null {
  return useStatus(state => enabled ? state.notice : null);
}
