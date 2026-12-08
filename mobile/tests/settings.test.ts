import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { createSettingsStore } from '../src/application/settingsStore.ts';
import { defaultSchedule } from '../src/domain/schedule.ts';

test('restores existing Android settings and keeps edits after the store is recreated', () => {
  const saved = { value: '{"address":"192.168.1.50","schedule":{"minimum":8}}' };
  const storage = {
    read: () => saved.value,
    write: (value: string) => { saved.value = value; },
  };
  const store = createSettingsStore(storage);
  assert.deepEqual(store.getState(), {
    address: '192.168.1.50',
    schedule: { ...defaultSchedule, minimum: 8 },
  });

  const updated = { address: '192.168.1.51', schedule: { ...defaultSchedule, peak: 80 } };
  store.setState(updated);
  assert.deepEqual(JSON.parse(saved.value), updated);
  assert.deepEqual(createSettingsStore(storage).getState(), updated);
});

test('falls back to defaults when stored settings are missing or invalid', () => {
  for (const saved of [null, 'invalid JSON', '{"schedule":{"minimum":0}}']) {
    const store = createSettingsStore({ read: () => saved, write: assert.fail });
    assert.deepEqual(store.getState(), { address: '', schedule: defaultSchedule });
  }
});

test('clears an invalid saved address while retaining the schedule', () => {
  const store = createSettingsStore({
    read: () => '{"address":"example.org","schedule":{"minimum":8}}',
    write: assert.fail,
  });
  assert.deepEqual(store.getState(), { address: '', schedule: { ...defaultSchedule, minimum: 8 } });
});
