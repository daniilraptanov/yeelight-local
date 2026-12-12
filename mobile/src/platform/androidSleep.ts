import { requireNativeModule } from 'expo';

const native = requireNativeModule<{
  readSleepData(): string | null;
  writeSleepData(data: string | null): void;
}>('LampSchedule');

export const readSleepData = () => native.readSleepData();
export const writeSleepData = (data: string | null) => native.writeSleepData(data);
