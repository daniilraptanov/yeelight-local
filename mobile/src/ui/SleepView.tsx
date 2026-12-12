import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import type { SleepState } from '../application/sleepStore.ts';
import { requestReminderPermission, useReminderStatus } from '../application/useWellnessReminders.ts';
import { formatLocalDateTime, parseLocalDateTime, sleepDuration, summarizeSleep } from '../domain/sleep.ts';
import type { MorningEnergy, SleepEntry, SleepPlan } from '../domain/sleep.ts';
import { colors } from './theme.ts';

type Props = Pick<SleepState, 'plan' | 'entries' | 'savePlan' | 'saveEntry' | 'deleteEntry'>;
type Editor = { kind: 'entry'; entry?: SleepEntry } | { kind: 'plan' };

const energyChoices = [1, 2, 3, 4, 5] as const;
const planTimes = [
  ['currentBedtime', 'Поточне засинання'],
  ['currentWakeTime', 'Поточне пробудження'],
  ['targetBedtime', 'Цільове засинання'],
  ['targetWakeTime', 'Цільове пробудження'],
] as const;

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} год ${minutes % 60} хв` : `${minutes} хв`;
}

function Button({ label, onPress, primary = false }: {
  label: string; onPress: () => void; primary?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={[styles.button, primary && styles.primary]}>
      <Text style={primary ? styles.primaryText : styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

function SleepEntryEditor({ entry, plan, save, cancel }: {
  entry?: SleepEntry; plan: SleepPlan; save: Props['saveEntry']; cancel(): void;
}) {
  const [wakeAt, setWakeAt] = useState(() => formatLocalDateTime(entry?.wakeAt ?? Date.now()));
  const [asleepAt, setAsleepAt] = useState(() => {
    if (entry) return formatLocalDateTime(entry.asleepAt);
    const wake = parseLocalDateTime(wakeAt);
    const bedtime = new Date(wake);
    const [hour, minute] = plan.currentBedtime.split(':').map(Number);
    bedtime.setHours(hour, minute, 0, 0);
    if (bedtime.getTime() >= wake) bedtime.setDate(bedtime.getDate() - 1);
    return formatLocalDateTime(bedtime.getTime());
  });
  const [energy, setEnergy] = useState<MorningEnergy | undefined>(entry?.energy);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    try {
      const parse = (value: string, previous: number | undefined) =>
        previous !== undefined && value === formatLocalDateTime(previous)
          ? previous : parseLocalDateTime(value);
      save({
        asleepAt: parse(asleepAt, entry?.asleepAt),
        wakeAt: parse(wakeAt, entry?.wakeAt),
        energy,
      }, entry?.wakeAt);
      cancel();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не вдалося зберегти запис');
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>{entry ? 'Редагування сну' : 'Запис сну'}</Text>
      <Text style={styles.muted}>Дата й час у форматі РРРР-ММ-ДД ГГ:ХХ</Text>
      <Text style={styles.body}>Засинання</Text>
      <TextInput accessibilityLabel="Засинання" style={styles.input}
        value={asleepAt} onChangeText={setAsleepAt} autoCorrect={false} />
      <Text style={styles.body}>Пробудження</Text>
      <TextInput accessibilityLabel="Пробудження" style={styles.input}
        value={wakeAt} onChangeText={setWakeAt} autoCorrect={false} />
      <Text style={styles.body}>Ранкова енергія</Text>
      <View style={styles.actions}>
        {energyChoices.map(value => (
          <Pressable accessibilityRole="button" accessibilityLabel={`Ранкова енергія ${value} із 5`}
            accessibilityState={{ selected: value === energy }} key={value}
            style={[styles.button, value === energy && styles.primary]}
            onPress={() => setEnergy(value === energy ? undefined : value)}>
            <Text style={value === energy ? styles.primaryText : styles.buttonText}>{value}</Text>
          </Pressable>
        ))}
      </View>
      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      <View style={styles.actions}>
        <Button label="Скасувати" onPress={cancel} />
        <Button label="Зберегти" onPress={submit} primary />
      </View>
    </View>
  );
}

function SleepPlanEditor({ initial, save, cancel }: {
  initial: SleepPlan; save: Props['savePlan']; cancel(): void;
}) {
  const [plan, setPlan] = useState(initial);
  const [lead, setLead] = useState(String(initial.eveningReminderMinutesBefore));
  const [error, setError] = useState<string | null>(null);

  function submit() {
    try {
      const next = { ...plan, eveningReminderMinutesBefore: lead.trim() ? Number(lead) : NaN };
      save(next);
      if ((next.eveningReminderEnabled && !initial.eveningReminderEnabled) ||
          (next.morningReminderEnabled && !initial.morningReminderEnabled)) {
        void requestReminderPermission();
      }
      cancel();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не вдалося зберегти план');
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>План сну</Text>
      {planTimes.map(([name, label]) => (
        <View key={name} style={styles.row}>
          <Text style={styles.body}>{label}</Text>
          <TextInput accessibilityLabel={label} placeholder="ГГ:ХХ" placeholderTextColor={colors.muted}
            maxLength={5} style={[styles.input, styles.shortInput]}
            value={plan[name]} onChangeText={value => setPlan(previous => ({ ...previous, [name]: value }))} />
        </View>
      ))}
      <View style={styles.row}>
        <Text style={styles.body}>Вечірнє нагадування</Text>
        <Switch accessibilityLabel="Вечірнє нагадування" value={plan.eveningReminderEnabled}
          onValueChange={eveningReminderEnabled => setPlan(previous => ({ ...previous, eveningReminderEnabled }))} />
      </View>
      {plan.eveningReminderEnabled && (
        <View style={styles.row}>
          <Text style={styles.body}>Хвилин до засинання</Text>
          <TextInput accessibilityLabel="Хвилин до засинання" value={lead} onChangeText={setLead}
            keyboardType="number-pad" maxLength={4} style={[styles.input, styles.shortInput]} />
        </View>
      )}
      <View style={styles.row}>
        <Text style={styles.body}>Ранкове нагадування</Text>
        <Switch accessibilityLabel="Ранкове нагадування" value={plan.morningReminderEnabled}
          onValueChange={morningReminderEnabled => setPlan(previous => ({ ...previous, morningReminderEnabled }))} />
      </View>
      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      <View style={styles.actions}>
        <Button label="Скасувати" onPress={cancel} />
        <Button label="Зберегти" onPress={submit} primary />
      </View>
    </View>
  );
}

export function SleepView({ plan, entries, savePlan, saveEntry, deleteEntry }: Props) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const summary = summarizeSleep(entries, Date.now());
  const maximumDuration = Math.max(60, ...summary.days.map(day => day.entry ? sleepDuration(day.entry) : 0));
  const reminderStatus = useReminderStatus(plan.eveningReminderEnabled || plan.morningReminderEnabled);
  const closeEditor = () => setEditor(null);

  function confirmDelete(entry: SleepEntry) {
    Alert.alert('Видалити запис сну?', formatLocalDateTime(entry.wakeAt), [
      { text: 'Скасувати', style: 'cancel' },
      { text: 'Видалити', style: 'destructive', onPress: () => deleteEntry(entry.wakeAt) },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Сон</Text>
      {editor?.kind === 'entry' ? (
        <SleepEntryEditor entry={editor.entry} plan={plan} save={saveEntry} cancel={closeEditor} />
      ) : editor?.kind === 'plan' ? (
        <SleepPlanEditor initial={plan} save={savePlan} cancel={closeEditor} />
      ) : (
        <>
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.heading}>План сну</Text>
              <Button label="Змінити план" onPress={() => setEditor({ kind: 'plan' })} />
            </View>
            <Text style={styles.body}>Поточний {plan.currentBedtime}–{plan.currentWakeTime}</Text>
            <Text style={styles.muted}>Цільовий {plan.targetBedtime}–{plan.targetWakeTime}</Text>
            {reminderStatus && <Text style={styles.error}>{reminderStatus}</Text>}
          </View>
          <View style={styles.card}>
            <Text style={styles.heading}>Останні 7 днів</Text>
            <View style={styles.chart}>
              {summary.days.map(({ date, entry }) => {
                const duration = entry && sleepDuration(entry);
                return (
                  <View key={date} style={styles.chartColumn} accessible
                    accessibilityLabel={`${date}, ${duration === undefined ? 'без запису' : formatDuration(duration)}`}>
                    <View style={styles.chartTrack}>
                      {duration !== undefined &&
                        <View style={[styles.chartBar, { height: Math.max(2, 76 * duration / maximumDuration) }]} />}
                    </View>
                    <Text style={styles.chartDay}>{date.slice(-2)}</Text>
                  </View>
                );
              })}
            </View>
            <Text style={styles.muted}>Записів {summary.nights} із 7</Text>
            <Text style={styles.body}>
              Середня тривалість {summary.averageDuration === null ? '—' : formatDuration(summary.averageDuration)}
            </Text>
            <Text style={styles.body}>
              Середня енергія {summary.averageEnergy === null ? '—' : `${summary.averageEnergy.toFixed(1)} із 5`}
            </Text>
          </View>
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.heading}>Історія</Text>
              <Button label="Записати сон" onPress={() => setEditor({ kind: 'entry' })} primary />
            </View>
            {entries.length === 0 && <Text style={styles.muted}>Записів сну ще немає.</Text>}
            {entries.map(entry => (
              <View key={entry.wakeAt} style={styles.entry}>
                <Text style={styles.body}>{formatLocalDateTime(entry.asleepAt)} → {formatLocalDateTime(entry.wakeAt)}</Text>
                <Text style={styles.muted}>
                  {formatDuration(sleepDuration(entry))}{entry.energy ? ` · енергія ${entry.energy}/5` : ''}
                </Text>
                <View style={styles.actions}>
                  <Button label="Редагувати" onPress={() => setEditor({ kind: 'entry', entry })} />
                  <Button label="Видалити" onPress={() => confirmDelete(entry)} />
                </View>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 28, paddingBottom: 40, gap: 16 },
  title: { color: colors.text, fontSize: 34, fontWeight: '700' },
  heading: { color: colors.text, fontSize: 18, fontWeight: '600' },
  card: { padding: 16, gap: 12, borderRadius: 22, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  body: { color: colors.text, fontSize: 15, flexShrink: 1 },
  muted: { color: colors.muted, fontSize: 14 },
  error: { color: colors.error, fontSize: 14 },
  input: { color: colors.text, backgroundColor: colors.background, paddingHorizontal: 12,
    minHeight: 42, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  shortInput: { width: 82, textAlign: 'center' },
  button: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12,
    borderColor: colors.border, borderWidth: 1 },
  buttonText: { color: colors.text, fontWeight: '600' },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  primaryText: { color: colors.accentText, fontWeight: '600' },
  entry: { borderTopWidth: 1, borderTopColor: colors.border, gap: 5, paddingTop: 10 },
  chart: { flexDirection: 'row', gap: 7 },
  chartColumn: { flex: 1, gap: 5, alignItems: 'center' },
  chartTrack: { width: '100%', height: 76, borderRadius: 5,
    justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: colors.background },
  chartBar: { backgroundColor: colors.accent, borderRadius: 5 },
  chartDay: { color: colors.muted, fontSize: 11 },
});
