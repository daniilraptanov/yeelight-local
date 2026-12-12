export type MorningEnergy = 1 | 2 | 3 | 4 | 5;

export type SleepEntry = Readonly<{
  asleepAt: number;
  wakeAt: number;
  energy?: MorningEnergy;
}>;

export type SleepPlan = Readonly<{
  currentBedtime: string;
  currentWakeTime: string;
  targetBedtime: string;
  targetWakeTime: string;
  eveningReminderEnabled: boolean;
  morningReminderEnabled: boolean;
  eveningReminderMinutesBefore: number;
}>;

export type SleepData = Readonly<{
  plan: SleepPlan;
  entries: readonly SleepEntry[];
  lastProcessedDay: number | null;
  stableNights: number;
}>;

const minutesPerDay = 24 * 60;
const minuteMs = 60_000;
const dayMs = minutesPerDay * minuteMs;
const stableNightsPerStep = 3;
const toleranceMinutes = 30;
const stepMinutes = 15;

export const defaultSleepPlan: SleepPlan = {
  currentBedtime: '23:30',
  currentWakeTime: '07:30',
  targetBedtime: '23:30',
  targetWakeTime: '07:30',
  eveningReminderEnabled: false,
  morningReminderEnabled: false,
  eveningReminderMinutesBefore: 30,
};

export const defaultSleepData: SleepData = {
  plan: defaultSleepPlan,
  entries: [],
  lastProcessedDay: null,
  stableNights: 0,
};

const pad = (value: number) => String(value).padStart(2, '0');

export function formatLocalDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function parseLocalDateTime(value: string): number {
  const input = value.trim().replace('T', ' ');
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(input)) {
    throw new Error('Введи дату й час у форматі РРРР-ММ-ДД ГГ:ХХ');
  }
  const [year, month, day, hour, minute] = input.split(/[- :]/).map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(hour, minute, 0, 0);
  if (formatLocalDateTime(date.getTime()) !== input) {
    throw new Error('Введи дійсні місцеві дату й час');
  }
  return date.getTime();
}

function clockMinutes(time: string): number {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error('Введи час у форматі ГГ:ХХ');
  }
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function timeOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  return date.getHours() * 60 + date.getMinutes();
}

function localDay(timestamp: number): number {
  const date = new Date(timestamp);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayMs;
}

function clockDifference(from: number, to: number): number {
  return (to - from + minutesPerDay * 1.5) % minutesPerDay - minutesPerDay / 2;
}

function moveTime(start: number, difference: number): string {
  const step = Math.max(-stepMinutes, Math.min(stepMinutes, difference));
  const next = (start + step + minutesPerDay) % minutesPerDay;
  return `${pad(Math.floor(next / 60))}:${pad(next % 60)}`;
}

function advanceSleepPlan(plan: SleepPlan): SleepPlan {
  const bedtime = clockMinutes(plan.currentBedtime);
  const wake = clockMinutes(plan.currentWakeTime);
  const targetBedtime = clockMinutes(plan.targetBedtime);
  const duration = (wake - bedtime + minutesPerDay) % minutesPerDay;
  const targetDuration = (clockMinutes(plan.targetWakeTime) - targetBedtime + minutesPerDay) % minutesPerDay;
  // Align the two intervals by their midpoints so independent steps cannot
  // cross the other endpoint and accidentally wrap the duration by a day.
  const midpointShift = clockDifference(bedtime + duration / 2, targetBedtime + targetDuration / 2);
  const halfDurationChange = (targetDuration - duration) / 2;
  return {
    ...plan,
    currentBedtime: moveTime(bedtime, midpointShift - halfDurationChange),
    currentWakeTime: moveTime(wake, midpointShift + halfDurationChange),
  };
}

export function updateSleepPlan(data: SleepData, plan: SleepPlan): SleepData {
  const times = [
    plan.currentBedtime, plan.currentWakeTime, plan.targetBedtime, plan.targetWakeTime,
  ];
  times.forEach(clockMinutes);
  if (plan.currentBedtime === plan.currentWakeTime || plan.targetBedtime === plan.targetWakeTime) {
    throw new Error('Час засинання й пробудження має відрізнятися');
  }
  if (!Number.isInteger(plan.eveningReminderMinutesBefore) ||
      plan.eveningReminderMinutesBefore < 0 || plan.eveningReminderMinutesBefore >= minutesPerDay) {
    throw new Error('Вкажи від 0 до 1439 хвилин для вечірнього нагадування');
  }
  const previous = [
    data.plan.currentBedtime, data.plan.currentWakeTime, data.plan.targetBedtime, data.plan.targetWakeTime,
  ];
  const scheduleChanged = times.some((time, index) => time !== previous[index]);
  return { ...data, plan, stableNights: scheduleChanged ? 0 : data.stableNights };
}

function affectsStreak(data: SleepData, day: number): boolean {
  return data.lastProcessedDay !== null && day <= data.lastProcessedDay &&
    day > data.lastProcessedDay - data.stableNights;
}

export function recordSleep(
  data: SleepData, entry: SleepEntry, existingWakeAt?: number, now = Date.now(),
): SleepData {
  const day = localDay(entry.wakeAt);
  if (!Number.isFinite(day) || !Number.isFinite(entry.asleepAt) ||
      !Number.isFinite(new Date(entry.asleepAt).getTime()) || entry.asleepAt >= entry.wakeAt ||
      entry.wakeAt > now) {
    throw new Error('Час засинання має передувати пробудженню, а запис має бути в минулому');
  }
  if (entry.energy !== undefined &&
      (!Number.isInteger(entry.energy) || entry.energy < 1 || entry.energy > 5)) {
    throw new Error('Вкажи оцінку енергії від 1 до 5');
  }
  const existing = data.entries.find(previous => previous.wakeAt === existingWakeAt);
  if (existingWakeAt !== undefined && !existing) {
    throw new Error('Запис сну не знайдено');
  }
  const remaining = data.entries.filter(previous => previous !== existing);
  if (remaining.some(previous => localDay(previous.wakeAt) === day)) {
    throw new Error('Запис за цей день пробудження вже є. Його можна відредагувати в історії');
  }
  const entries = [...remaining, entry].sort((left, right) => right.wakeAt - left.wakeAt);
  if (existing) {
    const timingChanged = existing.asleepAt !== entry.asleepAt || existing.wakeAt !== entry.wakeAt;
    const editAfterStreak = data.lastProcessedDay === null || day > data.lastProcessedDay;
    return {
      ...data,
      entries,
      lastProcessedDay: editAfterStreak ? day : data.lastProcessedDay,
      stableNights: timingChanged && (editAfterStreak || affectsStreak(data, localDay(existing.wakeAt)))
        ? 0 : data.stableNights,
    };
  }
  if (data.lastProcessedDay !== null && day <= data.lastProcessedDay) {
    return { ...data, entries };
  }

  const { plan } = data;
  const closeToBedtime =
    Math.abs(clockDifference(clockMinutes(plan.currentBedtime), timeOfDay(entry.asleepAt))) <= toleranceMinutes;
  const closeToWakeTime =
    Math.abs(clockDifference(clockMinutes(plan.currentWakeTime), timeOfDay(entry.wakeAt))) <= toleranceMinutes;
  const consecutive = data.lastProcessedDay !== null && day === data.lastProcessedDay + 1;
  const stableNights = closeToBedtime && closeToWakeTime
    ? (consecutive ? data.stableNights : 0) + 1 : 0;
  if (stableNights < stableNightsPerStep) {
    return { ...data, entries, lastProcessedDay: day, stableNights };
  }
  return {
    ...data,
    entries,
    lastProcessedDay: day,
    stableNights: 0,
    plan: advanceSleepPlan(plan),
  };
}

export function removeSleep(data: SleepData, wakeAt: number): SleepData {
  if (!data.entries.some(entry => entry.wakeAt === wakeAt)) {
    return data;
  }
  return {
    ...data,
    entries: data.entries.filter(entry => entry.wakeAt !== wakeAt),
    stableNights: affectsStreak(data, localDay(wakeAt)) ? 0 : data.stableNights,
  };
}

export function sleepDuration(entry: SleepEntry): number {
  return Math.round((entry.wakeAt - entry.asleepAt) / minuteMs);
}

export function summarizeSleep(entries: readonly SleepEntry[], now: number) {
  const today = localDay(now);
  const byDay = new Map(entries.map(entry => [localDay(entry.wakeAt), entry]));
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = today - 6 + index;
    return { date: new Date(day * dayMs).toISOString().slice(0, 10), entry: byDay.get(day) };
  });
  const logged = days.flatMap(day => day.entry ? [day.entry] : []);
  const energy = logged.flatMap(entry => entry.energy === undefined ? [] : [entry.energy]);
  return {
    days,
    nights: logged.length,
    averageDuration: logged.length
      ? Math.round(logged.reduce((sum, entry) => sum + sleepDuration(entry), 0) / logged.length) : null,
    averageEnergy: energy.length ? energy.reduce((sum, value) => sum + value, 0) / energy.length : null,
  };
}
