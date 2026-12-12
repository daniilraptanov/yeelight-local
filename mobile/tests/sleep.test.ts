import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import {
  defaultSleepData, formatLocalDateTime, parseLocalDateTime, recordSleep, removeSleep, sleepDuration,
  summarizeSleep, updateSleepPlan,
} from '../src/domain/sleep.ts';
import type { SleepEntry } from '../src/domain/sleep.ts';

const now = new Date(2026, 11, 20, 10).getTime();
const night = (day: number, asleep = '23:30', wake = '07:30'): SleepEntry => ({
  asleepAt: parseLocalDateTime(`2026-12-${String(day - 1).padStart(2, '0')} ${asleep}`),
  wakeAt: parseLocalDateTime(`2026-12-${String(day).padStart(2, '0')} ${wake}`),
});

test('records an overnight sleep on its wake date and permits editing and deletion', () => {
  const entry = night(12);
  const initial = recordSleep(defaultSleepData, entry, undefined, now);
  assert.equal(formatLocalDateTime(entry.wakeAt), '2026-12-12 07:30');
  assert.equal(sleepDuration(entry), 480);
  assert.throws(() => recordSleep(initial, night(12, '23:30', '08:00'), undefined, now));
  assert.throws(() => recordSleep(initial, { ...entry, asleepAt: entry.wakeAt }, entry.wakeAt, now));
  assert.throws(() => parseLocalDateTime('2026-02-31 07:00'));
  const edited = recordSleep(initial, { ...entry, energy: 4 }, entry.wakeAt, now);
  assert.equal(edited.entries[0].energy, 4);
  assert.equal(edited.stableNights, 1);
  assert.equal(removeSleep(edited, entry.wakeAt).entries.length, 0);
});

test('moves each planned time by at most 15 minutes toward its target after three stable nights', () => {
  const planned = updateSleepPlan(defaultSleepData, {
    ...defaultSleepData.plan,
    currentBedtime: '23:55',
    targetBedtime: '00:20',
    targetWakeTime: '07:20',
  });
  const stable = [12, 13, 14].map(day => night(day, '23:55'));
  const twoNights = stable.slice(0, 2).reduce(
    (data, entry) => recordSleep(data, entry, undefined, now), planned,
  );
  assert.equal(twoNights.plan.currentBedtime, '23:55');
  const moved = recordSleep(twoNights, stable[2], undefined, now);
  assert.equal(moved.plan.currentBedtime, '00:10');
  assert.equal(moved.plan.currentWakeTime, '07:20');
  const reached = [15, 16, 17].map(day => night(day, '23:55', '07:20')).reduce(
    (data, entry) => recordSleep(data, entry, undefined, now), moved,
  );
  assert.equal(reached.plan.currentBedtime, '00:20');
  assert.equal(reached.plan.currentWakeTime, '07:20');
});

test('breaks a streak on a skipped day or an unstable wake, without replaying old entries', () => {
  const planned = updateSleepPlan(defaultSleepData, { ...defaultSleepData.plan, targetBedtime: '22:30' });
  const initial = recordSleep(planned, night(12), undefined, now);
  const missing = recordSleep(initial, night(14), undefined, now);
  const filled = recordSleep(missing, night(13), undefined, now);
  assert.equal(filled.stableNights, 1);
  const unstable = recordSleep(filled, night(15, '23:30', '08:01'), undefined, now);
  assert.equal(unstable.stableNights, 0);
  const edited = recordSleep(unstable, night(15), night(15, '23:30', '08:01').wakeAt, now);
  assert.equal(edited.stableNights, 0);
  const restored = JSON.parse(JSON.stringify(edited)) as typeof edited;
  const readded = recordSleep(removeSleep(restored, night(15).wakeAt), night(15), undefined, now);
  assert.equal(readded.stableNights, 0);
  assert.equal(readded.plan.currentBedtime, '23:30');
});

test('keeps bedtime and wake in order when adapting across the clock boundary', () => {
  const planned = updateSleepPlan(defaultSleepData, {
    ...defaultSleepData.plan,
    currentBedtime: '07:00', currentWakeTime: '07:10',
    targetBedtime: '08:00', targetWakeTime: '06:00',
  });
  const moved = [12, 13, 14].reduce((data, day) => recordSleep(data, {
    asleepAt: new Date(2026, 11, day, 7, 0).getTime(),
    wakeAt: new Date(2026, 11, day, 7, 10).getTime(),
  }, undefined, now), planned);
  assert.equal(moved.plan.currentBedtime, '07:15');
  assert.equal(moved.plan.currentWakeTime, '07:25');
});

test('reports seven local wake dates and averages only logged values', () => {
  const summary = summarizeSleep([night(13), { ...night(14), energy: 4 }, night(20, '22:30')], now);
  assert.equal(summary.days[0].date, '2026-12-14');
  assert.equal(summary.days[6].date, '2026-12-20');
  assert.equal(summary.days[1].entry, undefined);
  assert.equal(summary.nights, 2);
  assert.equal(summary.averageDuration, 510);
  assert.equal(summary.averageEnergy, 4);
  assert.equal(summarizeSleep([], now).averageDuration, null);
});
