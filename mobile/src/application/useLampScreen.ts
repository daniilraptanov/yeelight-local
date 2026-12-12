import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create, useStore } from 'zustand';

import type { LampController, LampStatus } from '../domain/lamp.ts';
import { validateAddress } from '../domain/lamp.ts';
import { defaultLighting, validateLighting } from '../domain/lighting.ts';
import type { LightingSettings } from '../domain/lighting.ts';
import { validateSchedule } from '../domain/schedule.ts';
import type { Schedule } from '../domain/schedule.ts';
import {
  isIgnoringBatteryOptimizations, openBatterySettings, readReport, readRunId,
  requestLanAccess, startSchedule, stopSchedule,
} from '../platform/androidSchedule.ts';
import type { ScheduleReport } from '../platform/androidSchedule.ts';
import { closeLamp, recordManualChange, withLamp } from './lampController.ts';
import { settingsStore } from './lampSettings.ts';

type ScreenState = {
  editor: 'address' | 'schedule' | 'lighting' | null;
  status: LampStatus | null;
  statusTime: number;
  error: string | null;
  busy: boolean;
  running: boolean;
  report: ScheduleReport | null;
  unrestricted: boolean;
};

const useScreenStore = create<ScreenState>()(() => ({
  editor: settingsStore.getState().address ? null : 'address',
  status: null,
  statusTime: 0,
  error: null,
  busy: false,
  running: Boolean(readRunId()),
  report: readReport(),
  unrestricted: isIgnoringBatteryOptimizations(),
}));

const { getState, setState } = useScreenStore;
const setEditor = (editor: ScreenState['editor']) => setState({ editor });

async function perform(action: () => Promise<void>) {
  if (getState().busy) {
    return;
  }
  setState({ busy: true, error: null });
  try {
    await action();
  } catch (failure) {
    setState({ error: failure instanceof Error ? failure.message : 'Не вдалося виконати дію' });
  } finally {
    setState({ busy: false });
  }
}

async function control(action: (lamp: LampController) => Promise<void>) {
  const { address } = settingsStore.getState();
  if (!address) {
    setEditor('address');
    return;
  }
  await perform(async () => {
    await requestLanAccess();
    await withLamp(address, action);
  });
}

function setManualStatus(update: (previous: LampStatus | null) => LampStatus) {
  setState(({ status }) => ({ status: update(status), statusTime: Date.now() }));
}

const refresh = () => control(async lamp => {
  const response = await lamp.readStatus();
  setManualStatus(() => response);
});

const power = (on: boolean) => control(async lamp => {
  recordManualChange();
  await lamp.setPower(on);
  setManualStatus(previous => ({
    power: on ? 'on' : 'off',
    brightness: previous?.brightness ?? null,
  }));
});

const brightness = (level: number) => control(async lamp => {
  recordManualChange();
  await lamp.setBrightness(level);
  setManualStatus(previous => ({ power: previous?.power ?? null, brightness: level }));
});

const toggleSchedule = () => perform(async () => {
  if (readRunId()) {
    await stopSchedule();
  } else {
    if (!settingsStore.getState().address) {
      setEditor('address');
      return;
    }
    await startSchedule();
  }
  setState({ running: Boolean(readRunId()) });
});

function saveAddress(input: string): void {
  const address = validateAddress(input);
  if (address !== settingsStore.getState().address) {
    settingsStore.setState({ address });
    closeLamp();
    setState({ status: null, statusTime: Date.now(), error: null });
  }
  setEditor(null);
}

function saveSchedule(schedule: Schedule): void {
  settingsStore.setState({ schedule: validateSchedule(schedule) });
  setState({ error: null, editor: null });
}

function saveLighting(lighting: LightingSettings): void {
  settingsStore.setState({ lighting: validateLighting(lighting) });
  setState({ error: null, editor: null });
}

function updateScreen(): void {
  if (AppState.currentState === 'background') {
    return;
  }
  const running = Boolean(readRunId());
  const unrestricted = isIgnoringBatteryOptimizations();
  const latest = readReport();
  const previous = getState();
  const report = latest?.checkedAt === previous.report?.checkedAt ? previous.report : latest;
  if (!previous.busy && latest?.status && latest.checkedAt > previous.statusTime) {
    setState({ running, unrestricted, report, status: latest.status, statusTime: latest.checkedAt });
  } else if (running !== previous.running || unrestricted !== previous.unrestricted ||
      report !== previous.report) {
    setState({ running, unrestricted, report });
  }
}

export function useLampScreen() {
  const settings = useStore(settingsStore);
  const screen = useScreenStore();

  useEffect(() => {
    updateScreen();
    const interval = setInterval(updateScreen, 1_500);
    const listener = AppState.addEventListener('change', updateScreen);
    return () => {
      clearInterval(interval);
      listener.remove();
    };
  }, []);

  useEffect(() => {
    if (settings.address) {
      void refresh();
    }
  }, [settings.address]);

  return {
    ...screen, settings, lighting: settings.lighting ?? defaultLighting,
    setEditor, refresh, power, brightness, toggleSchedule,
    saveAddress, saveSchedule, saveLighting, openBatterySettings,
  };
}
