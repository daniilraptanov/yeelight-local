export type Schedule = Readonly<{
  morningStart: string;
  morningPeak: string;
  morningOff: string;
  eveningStart: string;
  eveningDim: string;
  eveningOff: string;
  minimum: number;
  peak: number;
}>;

export type LightTarget = { readonly power: 'off' } | {
  readonly power: 'on';
  readonly brightness: number;
};

export const defaultSchedule: Schedule = {
  morningStart: '07:30',
  morningPeak: '08:00',
  morningOff: '10:00',
  eveningStart: '18:00',
  eveningDim: '20:00',
  eveningOff: '23:30',
  minimum: 5,
  peak: 100,
};

export const scheduleTimes = [
  ['morningStart', 'Початок світанку'],
  ['morningPeak', 'Ранковий пік'],
  ['morningOff', 'Вимкнення вдень'],
  ['eveningStart', 'Вечірній пік'],
  ['eveningDim', 'Вечірній мінімум'],
  ['eveningOff', 'Вимкнення на ніч'],
] as const;

export function minutes(time: string): number {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error('Введи час у форматі ГГ:ХХ');
  }
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

export function isBrightness(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100;
}

export function validateSchedule(schedule: Schedule): Schedule {
  const times = scheduleTimes.map(([key]) => minutes(schedule[key]));
  if (times.slice(1).some((time, index) => time <= times[index])) {
    throw new Error('Час переходів має зростати від світанку до нічного вимкнення');
  }
  if (!isBrightness(schedule.minimum) || !isBrightness(schedule.peak) ||
      schedule.minimum > schedule.peak) {
    throw new Error('Яскравість має бути від 1 до 100%, а мінімум не може перевищувати пік');
  }
  return schedule;
}

export function targetAt(schedule: Schedule, time: Date): LightTarget {
  const minute = time.getHours() * 60 + time.getMinutes();
  const [morningStart, morningPeak, morningOff, eveningStart, eveningDim, eveningOff] =
    scheduleTimes.map(([key]) => minutes(schedule[key]));
  const { minimum, peak } = schedule;
  if (minute < morningStart || minute >= eveningOff ||
      (minute >= morningOff && minute < eveningStart)) {
    return { power: 'off' };
  }
  if (minute < morningPeak) {
    const fraction = (minute - morningStart) / (morningPeak - morningStart);
    return { power: 'on', brightness: Math.round(minimum + fraction * (peak - minimum)) };
  }
  if (minute < morningOff) {
    return { power: 'on', brightness: peak };
  }
  if (minute < eveningDim) {
    const fraction = (minute - eveningStart) / (eveningDim - eveningStart);
    return { power: 'on', brightness: Math.round(peak - fraction * (peak - minimum)) };
  }
  return { power: 'on', brightness: minimum };
}

export function untilNextMinute(now: number): number {
  return 60_000 - now % 60_000;
}
