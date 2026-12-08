import { persist } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';

import { parseLocalAddress } from '../domain/lamp.ts';
import { defaultSchedule, validateSchedule } from '../domain/schedule.ts';
import type { Schedule } from '../domain/schedule.ts';

export type Settings = Readonly<{ address: string; schedule: Schedule }>;

type SettingsStorage = {
  read: () => string | null;
  write: (value: string) => void;
};

const defaults: Settings = { address: '', schedule: defaultSchedule };

export function createSettingsStore({ read, write }: SettingsStorage) {
  return createStore<Settings>()(persist(() => defaults, {
    name: 'settings',
    storage: {
      getItem: () => {
        const value = read();
        if (!value) {
          return null;
        }
        try {
          const saved = JSON.parse(value) as Partial<Settings>;
          return {
            state: {
              address: parseLocalAddress(saved.address) ?? '',
              schedule: validateSchedule({ ...defaultSchedule, ...saved.schedule }),
            },
          };
        } catch {
          return null;
        }
      },
      // Keep the existing SharedPreferences JSON format readable by earlier builds.
      setItem: (_name, { state }) => write(JSON.stringify(state)),
      removeItem: () => write(''),
    },
  }));
}
