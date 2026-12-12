import { minutes, targetAt, untilNextMinute } from './schedule.ts';
import type { LightTarget, Schedule } from './schedule.ts';
import type { SolarSettings } from './solar.ts';

export type LightingMode = 'fixed' | 'sleep' | 'solar';
export type LightingSettings = Readonly<{ mode: LightingMode; solar: SolarSettings }>;
export type SleepPlan = Readonly<{ currentBedtime: string; currentWakeTime: string }>;

export const lightingModes = [
  ['fixed', 'Фіксований'],
  ['sleep', 'За планом сну'],
  ['solar', 'За сонцем'],
] as const;

export const defaultLighting: LightingSettings = {
  mode: 'fixed',
  solar: { latitude: null, longitude: null, onEvent: 'sunrise', offEvent: 'sunset', onOffset: 0, offOffset: 0 },
};

export function validateLighting(settings: LightingSettings): LightingSettings {
  if (!lightingModes.some(([mode]) => mode === settings.mode)) {
    throw new Error('Обери режим освітлення');
  }
  const { latitude, longitude, onEvent, offEvent, onOffset, offOffset } = settings.solar;
  if (settings.mode === 'solar' &&
      (latitude === null || longitude === null || !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180)) {
    throw new Error('Введи широту від −90° до 90° і довготу від −180° до 180°');
  }
  if (![onEvent, offEvent].every(event => event === null || event === 'sunrise' || event === 'sunset') ||
      (settings.mode === 'solar' && onEvent === null && offEvent === null)) {
    throw new Error('Обери принаймні одну подію для лампи');
  }
  if (![onOffset, offOffset].every(offset => Number.isInteger(offset) && Math.abs(offset) <= 720)) {
    throw new Error('Зсув має бути цілим числом хвилин від −720 до 720');
  }
  return settings;
}

const dayMinutes = 24 * 60;
const dawnMinutes = 30;
const pulseLeadMinutes = 30;
const wrap = (minute: number) => (minute + dayMinutes) % dayMinutes;
const localMinute = (now: Date) => now.getHours() * 60 + now.getMinutes();
const off: LightTarget = { power: 'off' };

type Fade = Readonly<{ brightness: number; duration: number }>;
export type LightTransition = Readonly<{ target: LightTarget; fade?: Fade }>;

function ramp(now: Date, current: number, next: number): LightTransition {
  return {
    target: { power: 'on', brightness: current },
    ...(current !== next && { fade: { brightness: next, duration: Math.max(30, untilNextMinute(now.getTime())) } }),
  };
}

function rampBetween(now: Date, elapsed: number, span: number, from: number, to: number): LightTransition {
  const at = (minute: number) => Math.round(from + (to - from) * (minute / span));
  return ramp(now, at(elapsed), at(elapsed + 1));
}

export function fixedTransitionAt(schedule: Schedule, now: Date): LightTransition {
  const minute = localMinute(now);
  const morningStart = minutes(schedule.morningStart);
  const morningPeak = minutes(schedule.morningPeak);
  const eveningStart = minutes(schedule.eveningStart);
  const eveningDim = minutes(schedule.eveningDim);

  if (minute >= morningStart && minute < morningPeak) {
    return rampBetween(now, minute - morningStart, morningPeak - morningStart, schedule.minimum, schedule.peak);
  }
  if (minute >= eveningStart && minute < eveningDim) {
    return rampBetween(now, minute - eveningStart, eveningDim - eveningStart, schedule.peak, schedule.minimum);
  }
  return { target: targetAt(schedule, now) };
}

export function sleepTransitionAt(schedule: Schedule, plan: SleepPlan, now: Date): LightTransition {
  const minute = localMinute(now);
  const wake = minutes(plan.currentWakeTime);
  const bedtime = minutes(plan.currentBedtime);
  const fromWake = wrap(minute - wake);
  const awakeMinutes = wrap(bedtime - wake);
  const dawnDuration = Math.min(dawnMinutes, dayMinutes - awakeMinutes - 1);
  const fromEvening = wrap(minute - minutes(schedule.eveningStart));
  const eveningDimMinutes = minutes(schedule.eveningDim) - minutes(schedule.eveningStart);
  const morningPeakMinutes = minutes(schedule.morningOff) - minutes(schedule.morningPeak);

  if (fromWake >= dayMinutes - dawnDuration) {
    return rampBetween(now, fromWake - (dayMinutes - dawnDuration), dawnDuration, schedule.minimum, schedule.peak);
  }
  if (fromWake >= awakeMinutes) {
    return { target: off };
  }
  if (fromWake < morningPeakMinutes) {
    return { target: { power: 'on', brightness: schedule.peak } };
  }
  if (fromEvening > fromWake) {
    return { target: off };
  }
  if (fromEvening < eveningDimMinutes) {
    return rampBetween(now, fromEvening, eveningDimMinutes, schedule.peak, schedule.minimum);
  }
  return { target: { power: 'on', brightness: schedule.minimum } };
}

export function sleepPulseNight(now: Date, plan: SleepPlan): string | undefined {
  const cueMinute = localMinute(now);
  const bedtime = minutes(plan.currentBedtime);
  const wake = minutes(plan.currentWakeTime);
  if (wrap(bedtime - cueMinute) !== pulseLeadMinutes || wrap(cueMinute - wake) >= wrap(bedtime - wake)) {
    return undefined;
  }
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(bedtime < cueMinute));
  return `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`;
}

export function pulseBrightness(brightness: number): number[] {
  const dim = Math.max(1, Math.round(brightness * 0.65));
  return dim === brightness ? [] : [dim, brightness, dim, brightness];
}
