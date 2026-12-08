import { requireNativeModule } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

import type { LampStatus } from '../domain/lamp.ts';

export type ScheduleReport = {
  checkedAt: number;
  status?: LampStatus;
  error?: string;
};

const native = requireNativeModule<{
  readSettings(): string | null;
  writeSettings(settings: string): void;
  readRunId(): string | null;
  readReport(): string | null;
  writeReport(runId: string, report: string): void;
  start(): Promise<void>;
  stop(): Promise<void>;
  needsLocalNetworkPermission(): boolean;
  isIgnoringBatteryOptimizations(): boolean;
  openBatterySettings(): Promise<void>;
}>('LampSchedule');

export const readSavedSettings = () => native.readSettings();
export const writeSavedSettings = (value: string) => native.writeSettings(value);

export function readReport(): ScheduleReport | null {
  const value = native.readReport();
  return value ? JSON.parse(value) as ScheduleReport : null;
}

export function writeReport(runId: string, report: ScheduleReport): void {
  native.writeReport(runId, JSON.stringify(report));
}

export async function requestLanAccess(): Promise<void> {
  if (!native.needsLocalNetworkPermission()) {
    return;
  }
  const permission = 'android.permission.ACCESS_LOCAL_NETWORK' as
    Parameters<typeof PermissionsAndroid.request>[0];
  if (await PermissionsAndroid.request(permission) !== PermissionsAndroid.RESULTS.GRANTED) {
    throw new Error('Дозволь доступ до локальної мережі в налаштуваннях Android');
  }
}

export async function startSchedule(): Promise<void> {
  await requestLanAccess();
  if (Number(Platform.Version) >= 33) {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }
  await native.start();
}

export const readRunId = () => native.readRunId();
export const stopSchedule = () => native.stop();
export const isIgnoringBatteryOptimizations = () => native.isIgnoringBatteryOptimizations();
export const openBatterySettings = () => native.openBatterySettings();
