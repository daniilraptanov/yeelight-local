import { persist } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';

import { parseLocalAddress } from '../domain/lamp.ts';
import { validateLighting } from '../domain/lighting.ts';
import type { LightingSettings } from '../domain/lighting.ts';
import { defaultSchedule, validateSchedule } from '../domain/schedule.ts';
import type { Schedule } from '../domain/schedule.ts';

export type Settings = Readonly<{
  address: string;
  schedule: Schedule;
  lighting?: LightingSettings;
  lastPulseNight?: string;
}>;

type SettingsStorage = {
  read: () => string | null;
  write: (value: string) => void;
};

const defaults: Settings = { address: '', schedule: defaultSchedule };

function readLighting(lighting: LightingSettings | undefined): LightingSettings | undefined {
  try {
    return lighting && validateLighting(lighting);
  } catch {
    return undefined;
  }
}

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
          const lighting = readLighting(saved.lighting);
          return {
            state: {
              address: parseLocalAddress(saved.address) ?? '',
              schedule: validateSchedule({ ...defaultSchedule, ...saved.schedule }),
              ...(lighting && { lighting }),
              ...(typeof saved.lastPulseNight === 'string' && { lastPulseNight: saved.lastPulseNight }),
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
