import {
  defaultLighting, fixedTransitionAt, pulseBrightness, sleepPulseNight, sleepTransitionAt,
} from '../domain/lighting.ts';
import { untilNextMinute } from '../domain/schedule.ts';
import { solarActionBetween } from '../domain/solar.ts';
import type { LightingSettings, SleepPlan } from '../domain/lighting.ts';
import type { LampStatus } from '../domain/lamp.ts';
import { readRunId, writeReport } from '../platform/androidSchedule.ts';
import { applyTarget, readManualChanges, withLamp } from './lampController.ts';
import { settingsStore } from './lampSettings.ts';
import { sleepStore } from './sleepStore.ts';

export const scheduleTaskName = 'YeelightDailySchedule';

const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const pulseStepMs = 6_000;

async function playPulse(
  address: string, night: string, scheduleActive: () => boolean,
): Promise<LampStatus | undefined> {
  const manualChanges = readManualChanges();
  const stillActive = () => scheduleActive() && readManualChanges() === manualChanges;
  const status = await withLamp(address, lamp => stillActive() ? lamp.readStatus() : Promise.resolve(undefined));
  if (!status || !stillActive()) {
    return undefined;
  }
  settingsStore.setState({ lastPulseNight: night });
  if (status.power !== 'on' || status.brightness === null) {
    return status;
  }

  for (const brightness of pulseBrightness(status.brightness)) {
    if (!stillActive()) {
      return undefined;
    }
    const applied = await withLamp(address, async lamp => {
      if (!stillActive() || (await lamp.readStatus()).power !== 'on' || !stillActive()) {
        return false;
      }
      await lamp.setBrightness(brightness, pulseStepMs);
      return true;
    });
    if (!applied) {
      return undefined;
    }
    await pause(pulseStepMs);
  }
  return stillActive() ? status : undefined;
}

type SolarCursor = { address: string; lighting: LightingSettings; checkedAt: number };

export async function runSchedule({ runId }: { runId: string }): Promise<void> {
  const solar: { cursor?: SolarCursor } = {};
  while (readRunId() === runId) {
    const { address, schedule, lighting = defaultLighting, lastPulseNight } = settingsStore.getState();
    const now = new Date();
    const deadline = now.getTime() + untilNextMinute(now.getTime());
    try {
      if (!address) {
        throw new Error('Вкажи IP-адресу лампи');
      }
      const plan: SleepPlan = sleepStore.getState().plan;
      const stillActive = () => {
        const state = settingsStore.getState();
        return readRunId() === runId && state.address === address && state.schedule === schedule &&
          (state.lighting ?? defaultLighting) === lighting &&
          (lighting.mode !== 'sleep' || sleepStore.getState().plan === plan);
      };

      if (lighting.mode === 'solar') {
        if (solar.cursor?.lighting !== lighting || solar.cursor.address !== address ||
            now.getTime() < solar.cursor.checkedAt) {
          const minuteStart = deadline - 60_000;
          solar.cursor = { address, lighting, checkedAt: minuteStart - 1 };
        }
      } else {
        solar.cursor = undefined;
      }
      const solarCursor = solar.cursor;
      const pulseNight = lighting.mode === 'sleep' ? sleepPulseNight(now, plan) : undefined;
      const status = pulseNight && pulseNight !== lastPulseNight
        ? await playPulse(address, pulseNight, stillActive)
        : await withLamp(address, async lamp => {
          if (!stillActive()) {
            return undefined;
          }
          if (solarCursor) {
            const action = solarActionBetween(lighting.solar, solarCursor.checkedAt, now);
            const current = await lamp.readStatus();
            if (!stillActive()) {
              return undefined;
            }
            if (action && current.power !== (action.on ? 'on' : 'off')) {
              await lamp.setPower(action.on);
            }
            solarCursor.checkedAt = now.getTime();
            return action ? { ...current, power: action.on ? 'on' as const : 'off' as const } : current;
          }
          const transition = lighting.mode === 'sleep'
            ? sleepTransitionAt(schedule, plan, now)
            : fixedTransitionAt(schedule, now);
          return applyTarget(lamp, transition.target, transition.fade, () => stillActive() && Date.now() < deadline);
        });
      if (status && stillActive()) {
        writeReport(runId, { checkedAt: Date.now(), status });
      }
    } catch (error) {
      writeReport(runId, {
        checkedAt: Date.now(),
        error: error instanceof Error ? error.message : 'Помилка розкладу',
      });
    }
    if (readRunId() === runId) {
      await pause(Math.max(0, deadline - Date.now()));
    }
  }
}
