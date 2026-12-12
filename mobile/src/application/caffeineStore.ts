import { persist } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';

import { defaultCaffeineOffsets, validateCaffeineOffsets } from '../domain/caffeine.ts';
import type { CaffeineOffsets } from '../domain/caffeine.ts';
import { readCaffeineSettings, writeCaffeineSettings } from '../platform/androidReminders.ts';

type CaffeineSettings = Readonly<{ offsets: CaffeineOffsets; reminders: boolean }>;
const defaults: CaffeineSettings = { offsets: defaultCaffeineOffsets, reminders: false };

export const caffeineStore = createStore<CaffeineSettings>()(persist(() => defaults, {
  name: 'caffeine',
  storage: {
    getItem: () => {
      const saved = readCaffeineSettings();
      if (!saved) {
        return null;
      }
      try {
        const value = JSON.parse(saved) as Partial<CaffeineSettings>;
        return {
          state: {
            offsets: validateCaffeineOffsets({ ...defaultCaffeineOffsets, ...value.offsets }),
            reminders: value.reminders === true,
          },
        };
      } catch {
        return null;
      }
    },
    setItem: (_key, { state }) => writeCaffeineSettings(JSON.stringify(state)),
    removeItem: () => writeCaffeineSettings(''),
  },
}));
