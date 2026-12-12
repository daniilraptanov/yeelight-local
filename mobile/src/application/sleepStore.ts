import { createJSONStorage, persist } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';

import { defaultSleepData, recordSleep, removeSleep, updateSleepPlan } from '../domain/sleep.ts';
import type { SleepData, SleepEntry, SleepPlan } from '../domain/sleep.ts';
import { readSleepData, writeSleepData } from '../platform/androidSleep.ts';

export type SleepState = SleepData & {
  savePlan(plan: SleepPlan): void;
  saveEntry(entry: SleepEntry, existingWakeAt?: number): void;
  deleteEntry(wakeAt: number): void;
};

export const sleepStore = createStore<SleepState>()(persist(set => ({
  ...defaultSleepData,
  savePlan: plan => set(state => updateSleepPlan(state, plan)),
  saveEntry: (entry, existingWakeAt) => set(state => recordSleep(state, entry, existingWakeAt)),
  deleteEntry: wakeAt => set(state => removeSleep(state, wakeAt)),
}), {
  name: 'sleep',
  storage: createJSONStorage<SleepData>(() => ({
    getItem: readSleepData,
    setItem: (_key, data) => writeSleepData(data),
    removeItem: () => writeSleepData(null),
  })),
  partialize: ({ plan, entries, lastProcessedDay, stableNights }) => ({
    plan, entries, lastProcessedDay, stableNights,
  }),
}));
