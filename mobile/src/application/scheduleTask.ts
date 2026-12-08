import { targetAt, untilNextMinute } from '../domain/schedule.ts';
import { readRunId, writeReport } from '../platform/androidSchedule.ts';
import { applyTarget, withLamp } from './lampController.ts';
import { settingsStore } from './lampSettings.ts';

export const scheduleTaskName = 'YeelightDailySchedule';

export async function runSchedule({ runId }: { runId: string }): Promise<void> {
  while (readRunId() === runId) {
    const { address } = settingsStore.getState();
    try {
      if (!address) {
        throw new Error('Вкажи IP-адресу лампи');
      }
      const status = await withLamp(address, async lamp => {
        const currentSettings = settingsStore.getState();
        if (readRunId() !== runId || currentSettings.address !== address) {
          return undefined;
        }
        return applyTarget(lamp, targetAt(currentSettings.schedule, new Date()));
      });
      if (status) {
        writeReport(runId, { checkedAt: Date.now(), status });
      }
    } catch (error) {
      writeReport(runId, {
        checkedAt: Date.now(),
        error: error instanceof Error ? error.message : 'Помилка розкладу',
      });
    }
    if (readRunId() === runId) {
      await new Promise(resolve => setTimeout(resolve, untilNextMinute(Date.now())));
    }
  }
}
