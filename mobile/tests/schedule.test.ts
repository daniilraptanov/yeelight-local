import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { defaultSchedule, targetAt, untilNextMinute, validateSchedule } from '../src/domain/schedule.ts';

const at = (hours: number, minutes: number) => new Date(2026, 11, 8, hours, minutes);

test('applies the two daily peaks and switches power off between them and overnight', () => {
  const target = (hours: number, minutes: number) => targetAt(defaultSchedule, at(hours, minutes));
  assert.deepEqual(target(7, 29), { power: 'off' });
  assert.deepEqual(target(7, 30), { power: 'on', brightness: 5 });
  assert.deepEqual(target(7, 45), { power: 'on', brightness: 53 });
  assert.deepEqual(target(8, 0), { power: 'on', brightness: 100 });
  assert.deepEqual(target(10, 0), { power: 'off' });
  assert.deepEqual(target(18, 0), { power: 'on', brightness: 100 });
  assert.deepEqual(target(19, 0), { power: 'on', brightness: 53 });
  assert.deepEqual(target(20, 0), { power: 'on', brightness: 5 });
  assert.deepEqual(target(23, 30), { power: 'off' });
});

test('realigns after a late tick and rejects unordered transitions', () => {
  assert.equal(untilNextMinute(120_000), 60_000);
  assert.equal(untilNextMinute(123_000), 57_000);
  assert.throws(() => validateSchedule({ ...defaultSchedule, morningOff: '07:45' }));
  assert.throws(() => validateSchedule({ ...defaultSchedule, peak: 0 }));
});
