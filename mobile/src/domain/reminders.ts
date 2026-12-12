import { caffeineWindow } from './caffeine.ts';
import type { CaffeineOffsets } from './caffeine.ts';
import { minutes } from './schedule.ts';
import type { SleepPlan } from './sleep.ts';

type ReminderDetails = Readonly<{ id: string; title: string; body: string }>;
export type LocalReminder = ReminderDetails & (
  Readonly<{ at: number; expiresAt?: number }> | Readonly<{ dailyTime: string; maxDelayMinutes?: number }>
);

type SleepReminderPlan = Pick<SleepPlan,
  'currentBedtime' | 'currentWakeTime' | 'eveningReminderEnabled' |
  'eveningReminderMinutesBefore' | 'morningReminderEnabled'>;

function subtractMinutes(time: string, lead: number): string {
  const result = ((minutes(time) - lead) % 1_440 + 1_440) % 1_440;
  return [Math.floor(result / 60), result % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
}

export function sleepReminders(plan: SleepReminderPlan): LocalReminder[] {
  const reminders: LocalReminder[] = [];
  if (plan.eveningReminderEnabled) {
    reminders.push({
      id: 'sleep-evening',
      title: 'Час готуватися до сну',
      body: `Запланований час сну — ${plan.currentBedtime}.`,
      dailyTime: subtractMinutes(plan.currentBedtime, plan.eveningReminderMinutesBefore),
      ...(plan.eveningReminderMinutesBefore > 0 && { maxDelayMinutes: plan.eveningReminderMinutesBefore }),
    });
  }
  if (plan.morningReminderEnabled) {
    reminders.push({
      id: 'sleep-morning',
      title: 'Ранковий запис',
      body: 'Запиши час пробудження й оціни ранкову енергію.',
      dailyTime: plan.currentWakeTime,
    });
  }
  return reminders;
}

export function caffeineReminders(wakeAt: number | null, offsets: CaffeineOffsets): LocalReminder[] {
  const window = caffeineWindow(wakeAt, offsets);
  if (!window) return [];

  return [
    {
      id: 'caffeine-start',
      title: 'Початок кофеїнового вікна',
      body: 'Почалося твоє заплановане вікно для кави.',
      at: window.startsAt,
      expiresAt: window.endsAt,
    },
    {
      id: 'caffeine-end',
      title: 'Кофеїновий дедлайн',
      body: 'Твоє заплановане вікно для кави завершилося.',
      at: window.endsAt,
    },
  ];
}
