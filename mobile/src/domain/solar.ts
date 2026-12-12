export type SolarEvent = 'sunrise' | 'sunset';
export type SolarSettings = Readonly<{
  latitude: number | null;
  longitude: number | null;
  onEvent: SolarEvent | null;
  offEvent: SolarEvent | null;
  onOffset: number;
  offOffset: number;
}>;

type SolarAction = Readonly<{ at: number; on: boolean }>;

const dayMs = 86_400_000;
const minuteMs = 60_000;
const radians = Math.PI / 180;

// NOAA general solar position equations, using a zenith of 90.833°.
function eventOnUtcDay(day: number, latitude: number, longitude: number, event: SolarEvent): number | null {
  const date = new Date(day);
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 1);
  const yearDays = (Date.UTC(date.getUTCFullYear() + 1, 0, 1) - startOfYear) / dayMs;
  const gamma = 2 * Math.PI / yearDays * ((day - startOfYear) / dayMs);
  const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const lat = latitude * radians;
  const hourAngleCosine = (Math.cos(90.833 * radians) - Math.sin(lat) * Math.sin(declination))
    / (Math.cos(lat) * Math.cos(declination));
  if (Math.abs(hourAngleCosine) > 1) {
    return null;
  }
  const hourAngle = Math.acos(hourAngleCosine) / radians;
  const minutes = 720 - 4 * longitude - equation + (event === 'sunrise' ? -4 : 4) * hourAngle;
  return day + Math.round(minutes) * minuteMs;
}

export function solarTime(localDay: Date, latitude: number, longitude: number, event: SolarEvent): number | null {
  const year = localDay.getFullYear();
  const month = localDay.getMonth();
  const day = localDay.getDate();
  const nominalDay = Date.UTC(year, month, day);
  for (const offset of [-1, 0, 1]) {
    const at = eventOnUtcDay(nominalDay + offset * dayMs, latitude, longitude, event);
    if (at === null) {
      continue;
    }
    const date = new Date(at);
    if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) {
      return at;
    }
  }
  return null;
}

export function solarActionBetween(settings: SolarSettings, since: number, now: Date): SolarAction | null {
  const { latitude, longitude, onEvent, offEvent, onOffset, offOffset } = settings;
  if (latitude === null || longitude === null) {
    return null;
  }

  const actions: SolarAction[] = [];
  // Offsets can move today's events across either midnight. Only the latest due
  // action matters when the scheduler resumes after a long pause.
  for (const dayOffset of [-2, -1, 0, 1]) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, 12);
    for (const [event, offset, on] of [[onEvent, onOffset, true], [offEvent, offOffset, false]] as const) {
      if (event === null) {
        continue;
      }
      const eventTime = solarTime(day, latitude, longitude, event);
      if (eventTime !== null) {
        const at = eventTime + offset * minuteMs;
        if (at > since && at <= now.getTime()) {
          actions.push({ at, on });
        }
      }
    }
  }
  return actions.sort((a, b) => b.at - a.at || Number(a.on) - Number(b.on))[0] ?? null;
}
