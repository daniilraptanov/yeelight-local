import { readSavedSettings, writeSavedSettings } from '../platform/androidSchedule.ts';
import { createSettingsStore } from './settingsStore.ts';

export const settingsStore = createSettingsStore({
  read: readSavedSettings,
  write: writeSavedSettings,
});
