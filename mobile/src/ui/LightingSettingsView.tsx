import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { lightingModes } from '../domain/lighting.ts';
import type { LightingSettings } from '../domain/lighting.ts';
import type { SolarEvent } from '../domain/solar.ts';
import { colors } from './theme.ts';

type Props = {
  initial: LightingSettings;
  onSave: (lighting: LightingSettings) => void;
  onCancel: () => void;
};

const events = [
  [null, 'Без події'],
  ['sunrise', 'Схід'],
  ['sunset', 'Захід'],
] as const;

function Choice<Value extends string | null>({ options, value, select }: {
  options: readonly (readonly [Value, string])[];
  value: Value;
  select: (value: Value) => void;
}) {
  return (
    <View style={styles.choices}>
      {options.map(([id, label]) => (
        <Pressable key={id ?? 'none'} accessibilityRole="radio" accessibilityState={{ selected: id === value }}
          style={[styles.choice, id === value && styles.selected]} onPress={() => select(id)}>
          <Text style={[styles.choiceText, id === value && styles.selectedText]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function SolarActionFields({ label, event, setEvent, offset, setOffset }: {
  label: string;
  event: SolarEvent | null;
  setEvent: (event: SolarEvent | null) => void;
  offset: string;
  setOffset: (offset: string) => void;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <Choice options={events} value={event} select={setEvent} />
      {event !== null && <TextInput accessibilityLabel={`Зсув у хвилинах для «${label}»`}
        value={offset} onChangeText={setOffset} keyboardType="numbers-and-punctuation"
        maxLength={5} placeholder="+ / − хв" placeholderTextColor={colors.muted} style={styles.input} />}
    </View>
  );
}

const coordinate = (input: string) => input.trim() ? Number(input.trim().replace(',', '.')) : null;

export function LightingSettingsView({ initial, onSave, onCancel }: Props) {
  const [mode, setMode] = useState(initial.mode);
  const [latitude, setLatitude] = useState(initial.solar.latitude?.toString() ?? '');
  const [longitude, setLongitude] = useState(initial.solar.longitude?.toString() ?? '');
  const [onEvent, setOnEvent] = useState(initial.solar.onEvent);
  const [offEvent, setOffEvent] = useState(initial.solar.offEvent);
  const [onOffset, setOnOffset] = useState(String(initial.solar.onOffset));
  const [offOffset, setOffOffset] = useState(String(initial.solar.offOffset));
  const [error, setError] = useState<string | null>(null);

  function save() {
    try {
      onSave({
        mode,
        solar: mode === 'solar' ? {
          latitude: coordinate(latitude), longitude: coordinate(longitude), onEvent, offEvent,
          onOffset: onEvent === null ? initial.solar.onOffset : Number(onOffset),
          offOffset: offEvent === null ? initial.solar.offOffset : Number(offOffset),
        } : initial.solar,
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не вдалося зберегти налаштування');
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.row}>
        <Text style={styles.title}>Режим освітлення</Text>
        <Pressable onPress={onCancel} accessibilityRole="button">
          <Text style={styles.accent}>Скасувати</Text>
        </Pressable>
      </View>
      <Choice options={lightingModes} value={mode} select={setMode} />
      {mode === 'sleep' && <Text style={styles.body}>
        Світанок починається за 30 хв до підйому. За 30 хв до відбою увімкнена лампа
        двічі плавно пригасає, а за планом сну вимикається.
      </Text>}
      {mode === 'solar' && <>
        <Text style={styles.label}>Координати лампи</Text>
        <TextInput accessibilityLabel="Широта" value={latitude} onChangeText={setLatitude}
          keyboardType="numbers-and-punctuation" maxLength={16}
          placeholder="Широта" placeholderTextColor={colors.muted} style={styles.input} />
        <TextInput accessibilityLabel="Довгота" value={longitude} onChangeText={setLongitude}
          keyboardType="numbers-and-punctuation" maxLength={16}
          placeholder="Довгота" placeholderTextColor={colors.muted} style={styles.input} />
        <Text style={styles.body}>Зсув зі знаком «−» запускає дію раніше, зі знаком «+» — пізніше.</Text>
        <SolarActionFields label="Увімкнути" event={onEvent} setEvent={setOnEvent}
          offset={onOffset} setOffset={setOnOffset} />
        <SolarActionFields label="Вимкнути" event={offEvent} setEvent={setOffEvent}
          offset={offOffset} setOffset={setOffOffset} />
      </>}
      {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      <Pressable accessibilityRole="button" onPress={save} style={styles.save}>
        <Text style={styles.saveText}>Зберегти</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 28, paddingBottom: 40, gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', flexShrink: 1 },
  label: { color: colors.text, fontSize: 16, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 15 },
  accent: { color: colors.accent },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { padding: 10, borderRadius: 10, borderColor: colors.border, borderWidth: 1 },
  choiceText: { color: colors.text },
  selected: { backgroundColor: colors.accent, borderColor: colors.accent },
  selectedText: { color: colors.accentText, fontWeight: '600' },
  group: { gap: 8 },
  input: { color: colors.text, backgroundColor: colors.surface, padding: 12,
    borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  error: { color: colors.error, fontSize: 14 },
  save: { backgroundColor: colors.accent, borderRadius: 12, alignItems: 'center', padding: 13 },
  saveText: { color: colors.accentText, fontWeight: '700', fontSize: 16 },
});
