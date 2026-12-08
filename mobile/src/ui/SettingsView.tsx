import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { scheduleTimes } from '../domain/schedule.ts';
import type { Schedule } from '../domain/schedule.ts';
import { colors } from './theme.ts';

type Props = { initial: Schedule; onSave: (schedule: Schedule) => void; onCancel: () => void };

export function SettingsView({ initial, onSave, onCancel }: Props) {
  const [schedule, setSchedule] = useState(initial);
  const [minimum, setMinimum] = useState(String(initial.minimum));
  const [peak, setPeak] = useState(String(initial.peak));
  const [error, setError] = useState<string | null>(null);

  function save() {
    try {
      onSave({ ...schedule, minimum: Number(minimum), peak: Number(peak) });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не вдалося зберегти налаштування');
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.row}>
        <Text style={styles.title}>Розклад</Text>
        <Pressable onPress={onCancel} accessibilityRole="button">
          <Text style={styles.accent}>Скасувати</Text>
        </Pressable>
      </View>
      {scheduleTimes.map(([key, label]) => (
        <View key={key} style={styles.row}>
          <Text style={styles.body}>{label}</Text>
          <TextInput accessibilityLabel={label} value={schedule[key]}
            onChangeText={value => setSchedule(previous => ({ ...previous, [key]: value }))}
            maxLength={5} placeholder="ГГ:ХХ" placeholderTextColor={colors.muted}
            style={[styles.input, styles.narrow]} />
        </View>
      ))}
      <View style={styles.row}>
        <Text style={styles.body}>Мінімальна яскравість, %</Text>
        <TextInput accessibilityLabel="Мінімальна яскравість" value={minimum}
          onChangeText={setMinimum} keyboardType="number-pad" maxLength={3}
          style={[styles.input, styles.narrow]} />
      </View>
      <View style={styles.row}>
        <Text style={styles.body}>Пікова яскравість, %</Text>
        <TextInput accessibilityLabel="Пікова яскравість" value={peak}
          onChangeText={setPeak} keyboardType="number-pad" maxLength={3}
          style={[styles.input, styles.narrow]} />
      </View>
      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      <Pressable accessibilityRole="button" onPress={save} style={styles.save}>
        <Text style={styles.saveText}>Зберегти</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 28, paddingBottom: 40, gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 15, flexShrink: 1 },
  accent: { color: colors.accent },
  input: { color: colors.text, backgroundColor: colors.surface, paddingHorizontal: 12,
    height: 45, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  narrow: { width: 80, textAlign: 'center' },
  error: { color: colors.error },
  save: { backgroundColor: colors.accent, alignItems: 'center', borderRadius: 12, padding: 13 },
  saveText: { color: colors.accentText, fontWeight: '700', fontSize: 16 },
});
