import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { brightnessCommand } from '../src/domain/lamp.ts';
import {
  defaultLighting, fixedTransitionAt, pulseBrightness, sleepPulseNight, sleepTransitionAt,
} from '../src/domain/lighting.ts';
import { defaultSchedule } from '../src/domain/schedule.ts';
import { solarActionBetween, solarTime } from '../src/domain/solar.ts';

const at = (hours: number, minute: number, day = 20) => new Date(2026, 2, day, hours, minute);

test('maps ramps to smooth commands and preserves immediate manual commands', () => {
  const morning = fixedTransitionAt(defaultSchedule, at(7, 30));
  assert.deepEqual(morning.target, { power: 'on', brightness: 5 });
  assert.deepEqual(morning.fade, { brightness: 8, duration: 60_000 });
  const evening = fixedTransitionAt(defaultSchedule, at(18, 0));
  assert.deepEqual(evening.target, { power: 'on', brightness: 100 });
  assert.deepEqual(evening.fade, { brightness: 99, duration: 60_000 });
  assert.deepEqual(fixedTransitionAt(defaultSchedule, at(20, 0)), { target: { power: 'on', brightness: 5 } });
  assert.deepEqual(brightnessCommand(8, 60_000).params, [8, 'smooth', 60_000]);
  assert.deepEqual(brightnessCommand(8).params, [8, 'sudden', 0]);
});

test('keeps midnight pulse markers and powers off at planned bedtime', () => {
  const plan = { currentBedtime: '00:15', currentWakeTime: '07:30' };
  assert.equal(sleepPulseNight(at(23, 44), plan), undefined);
  assert.equal(sleepPulseNight(at(23, 45), plan), '2026-3-21');
  assert.equal(sleepPulseNight(at(23, 46), plan), undefined);
  assert.deepEqual(sleepTransitionAt(defaultSchedule, plan, at(0, 15, 21)).target, { power: 'off' });
  assert.deepEqual(sleepTransitionAt(defaultSchedule, plan, at(7, 0, 21)).target, { power: 'on', brightness: 5 });
  assert.deepEqual(pulseBrightness(20), [13, 20, 13, 20]);
  assert.deepEqual(pulseBrightness(1), []);
});

test('prioritizes bedtime when a short sleep period overlaps dawn', () => {
  const plan = { currentBedtime: '07:15', currentWakeTime: '07:30' };
  assert.deepEqual(sleepTransitionAt(defaultSchedule, plan, at(7, 15)).target, { power: 'off' });
  assert.deepEqual(sleepTransitionAt(defaultSchedule, plan, at(7, 16)).target, { power: 'on', brightness: 5 });
  assert.deepEqual(sleepTransitionAt(defaultSchedule, plan, at(7, 30)).target, { power: 'on', brightness: 100 });
  assert.equal(sleepPulseNight(at(7, 10), { currentBedtime: '07:40', currentWakeTime: '07:30' }), undefined);
});

test('calculates solar events offline and handles locations without an event', () => {
  const day = at(12, 0);
  const sunrise = solarTime(day, 0, 0, 'sunrise');
  const sunset = solarTime(day, 0, 0, 'sunset');
  assert.notEqual(sunrise, null);
  assert.notEqual(sunset, null);
  assert.ok(Math.abs(new Date(sunrise!).getUTCHours() - 6) <= 1);
  const daylight = ((sunset! - sunrise!) / 60_000 + 1440) % 1440;
  assert.ok(Math.abs(daylight - 720) < 15);
  assert.equal(solarTime(new Date(2026, 5, 21, 12), 85, 25, 'sunset'), null);
});

test('applies only the selected one-sided solar action and its own offset', () => {
  const day = at(12, 0);
  const sunrise = solarTime(day, 0, 0, 'sunrise')!;
  const sunset = solarTime(day, 0, 0, 'sunset')!;
  const offAt = sunset + 20 * 60_000;
  const onAt = sunrise - 10 * 60_000;
  const base = { ...defaultLighting.solar, latitude: 0, longitude: 0, onOffset: -10, offOffset: 20 };
  const offOnly = { ...base, onEvent: null };
  const onOnly = { ...base, offEvent: null };
  assert.equal(solarActionBetween(offOnly, onAt - 1, new Date(onAt)), null);
  assert.equal(solarActionBetween(onOnly, offAt - 1, new Date(offAt)), null);
  assert.deepEqual(solarActionBetween(offOnly, offAt - 1, new Date(offAt)), { at: offAt, on: false });
  assert.deepEqual(solarActionBetween(onOnly, onAt - 1, new Date(onAt)), { at: onAt, on: true });
  assert.equal(solarActionBetween(onOnly, onAt, new Date(onAt + 60_000)), null);
});
