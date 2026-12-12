import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { caffeineWindow, defaultCaffeineOffsets, validateCaffeineOffsets } from '../src/domain/caffeine.ts';
import { caffeineReminders, sleepReminders } from '../src/domain/reminders.ts';

test('caffeine uses elapsed time from the recorded wake, including across midnight', () => {
  const wakeAt = Date.UTC(2026, 11, 1, 23, 30);
  assert.deepEqual(caffeineWindow(wakeAt, defaultCaffeineOffsets), {
    startsAt: Date.UTC(2026, 11, 2, 1),
    endsAt: Date.UTC(2026, 11, 2, 5, 30),
  });
  assert.equal(caffeineWindow(null, defaultCaffeineOffsets), null);
  assert.deepEqual(caffeineReminders(null, defaultCaffeineOffsets), []);
});

test('caffeine offset edits move both reminders and invalidate an inverted or fractional window', () => {
  const wakeAt = Date.UTC(2026, 11, 1, 7);
  assert.throws(() => validateCaffeineOffsets({ startMinutes: 90, endMinutes: 90 }));
  assert.throws(() => validateCaffeineOffsets({ startMinutes: 10.5, endMinutes: 20 }));
  const edited = validateCaffeineOffsets({ startMinutes: 0, endMinutes: 60 });
  const reminders = caffeineReminders(wakeAt, edited);
  assert.deepEqual(reminders.map(reminder => reminder.id), ['caffeine-start', 'caffeine-end']);
  assert.deepEqual(reminders.map(reminder => 'at' in reminder && reminder.at), [wakeAt, wakeAt + 3_600_000]);
  assert.equal('expiresAt' in reminders[0] && reminders[0].expiresAt, wakeAt + 3_600_000);
});

test('sleep reminders use local clock times with a bedtime lead across midnight', () => {
  const plan = {
    currentBedtime: '00:10',
    currentWakeTime: '08:30',
    eveningReminderEnabled: true,
    eveningReminderMinutesBefore: 30,
    morningReminderEnabled: true,
  };
  assert.deepEqual(sleepReminders(plan).map(reminder => [
    reminder.id, 'dailyTime' in reminder && reminder.dailyTime,
  ]), [['sleep-evening', '23:40'], ['sleep-morning', '08:30']]);
  const [evening] = sleepReminders(plan);
  assert.equal('maxDelayMinutes' in evening && evening.maxDelayMinutes, 30);
  assert.deepEqual(sleepReminders({ ...plan, morningReminderEnabled: false })
    .map(reminder => reminder.id), ['sleep-evening']);
});
