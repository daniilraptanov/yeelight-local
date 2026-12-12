import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useStore } from 'zustand';

import { caffeineStore } from '../application/caffeineStore.ts';
import { requestReminderPermission, useReminderStatus } from '../application/useWellnessReminders.ts';
import { caffeineWindow, validateCaffeineOffsets } from '../domain/caffeine.ts';
import { colors } from './theme.ts';

type Props = { wakeAt: number | null };

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('uk-UA', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

export function CaffeineView({ wakeAt }: Props) {
  const { offsets, reminders } = useStore(caffeineStore);
  const notice = useReminderStatus(reminders);
  const [start, setStart] = useState(String(offsets.startMinutes));
  const [end, setEnd] = useState(String(offsets.endMinutes));
  const [error, setError] = useState<string | null>(null);
  const window = caffeineWindow(wakeAt, offsets);

  function saveOffsets() {
    try {
      caffeineStore.setState({ offsets: validateCaffeineOffsets({
        startMinutes: start.trim() ? Number(start) : NaN,
        endMinutes: end.trim() ? Number(end) : NaN,
      }) });
      setError(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не вдалося зберегти налаштування');
    }
  }

  function toggleReminders(enabled: boolean) {
    caffeineStore.setState({ reminders: enabled });
    if (enabled) void requestReminderPermission();
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Кофеїн</Text>
      <View style={styles.card}>
        {wakeAt !== null && window ? (
          <>
            <Text style={styles.body}>Пробудження {formatTime(wakeAt)}</Text>
            <View style={styles.row}>
              <Text style={styles.body}>Перша кава</Text>
              <Text style={styles.value}>{formatTime(window.startsAt)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.body}>Кофеїновий дедлайн</Text>
              <Text style={styles.value}>{formatTime(window.endsAt)}</Text>
            </View>
          </>
        ) : (
          <Text style={styles.body}>Запиши час пробудження в розділі «Сон».</Text>
        )}
      </View>
      <View style={styles.card}>
        <Text style={styles.heading}>Хвилини після пробудження</Text>
        <View style={styles.row}>
          <Text style={styles.body}>Перша кава</Text>
          <TextInput style={styles.input} value={start} onChangeText={setStart}
            accessibilityLabel="Хвилини до першої кави" keyboardType="number-pad" maxLength={4} />
        </View>
        <View style={styles.row}>
          <Text style={styles.body}>Дедлайн</Text>
          <TextInput style={styles.input} value={end} onChangeText={setEnd}
            accessibilityLabel="Хвилини до кофеїнового дедлайну" keyboardType="number-pad" maxLength={4} />
        </View>
        {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
        <Pressable accessibilityRole="button" onPress={saveOffsets} style={styles.save}>
          <Text style={styles.saveText}>Зберегти інтервали</Text>
        </Pressable>
      </View>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.body}>Нагадати про початок і кінець вікна</Text>
          <Switch accessibilityLabel="Нагадування про кофеїнове вікно" value={reminders}
            onValueChange={toggleReminders} trackColor={{ true: colors.accent }} />
        </View>
        {notice && <Text style={styles.error} accessibilityLiveRegion="polite">{notice}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 14 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  heading: { color: colors.text, fontSize: 17, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 15, flexShrink: 1 },
  value: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  card: { padding: 16, backgroundColor: colors.surface, borderRadius: 14, gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  input: { color: colors.text, backgroundColor: colors.background, borderColor: colors.border,
    borderWidth: 1, borderRadius: 10, textAlign: 'center', minWidth: 70, minHeight: 44 },
  error: { color: colors.error, fontSize: 14 },
  save: { backgroundColor: colors.accent, alignItems: 'center', borderRadius: 12, padding: 13 },
  saveText: { color: colors.accentText, fontWeight: '700' },
});
