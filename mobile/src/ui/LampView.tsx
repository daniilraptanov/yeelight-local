import Slider from '@react-native-community/slider';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import type { LampStatus } from '../domain/lamp.ts';
import { lightingModes } from '../domain/lighting.ts';
import type { LightingMode } from '../domain/lighting.ts';
import type { Schedule } from '../domain/schedule.ts';
import type { ScheduleReport } from '../platform/androidSchedule.ts';
import { colors } from './theme.ts';

type Props = {
  address: string;
  schedule: Schedule;
  status: LampStatus | null;
  busy: boolean;
  error: string | null;
  running: boolean;
  report: ScheduleReport | null;
  unrestricted: boolean;
  onEditAddress: () => void;
  onSettings: () => void;
  lightingMode?: LightingMode;
  onLightingSettings?: () => void;
  onRefresh: () => void;
  onPower: (on: boolean) => void;
  onBrightness: (value: number) => void;
  onSchedule: () => void;
  onBatterySettings: () => void;
};

export function LampView(props: Props) {
  const { address, schedule, status, busy, error, running, report, unrestricted } = props;
  const on = status?.power === 'on';
  const powerText = on ? 'Увімкнено' : status?.power === 'off' ? 'Вимкнено' : 'Стан невідомий';

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.row}>
        <View>
          <Text style={styles.title}>Yeelight</Text>
          <Pressable accessibilityRole="button"
            accessibilityLabel={address ? `Змінити IP лампи, зараз ${address}` : 'Вказати IP лампи'}
            disabled={busy} onPress={props.onEditAddress} hitSlop={8}>
            <Text style={styles.link}>{address || 'Вказати IP-адресу'}</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" disabled={busy}
          onPress={props.onSettings} style={styles.secondary}>
          <Text style={styles.buttonText}>Розклад</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.muted}>{powerText}</Text>
          <Pressable accessibilityRole="button" disabled={busy || !address}
            onPress={props.onRefresh} style={styles.secondary}>
            <Text style={styles.buttonText}>Оновити</Text>
          </Pressable>
        </View>
        <Text style={styles.label}>Яскравість</Text>
        <Text style={styles.value}>
          {status?.brightness == null ? '—' : `${status.brightness}%`}
        </Text>
        <Slider accessibilityLabel="Яскравість лампи" minimumValue={1} maximumValue={100}
          step={1} value={status?.brightness ?? schedule.minimum} disabled={!on || busy || !address}
          minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.border}
          thumbTintColor={colors.accent} onSlidingComplete={props.onBrightness} />
        <Pressable accessibilityRole="button" disabled={busy || !address}
          onPress={() => props.onPower(!on)}
          style={[styles.primary, (busy || !address) && styles.disabled]}>
          <Text style={styles.primaryText}>{on ? 'Вимкнути лампу' : 'Увімкнути лампу'}</Text>
        </Pressable>
        {busy && <Text style={styles.muted} accessibilityLiveRegion="polite">Зачекай…</Text>}
        {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <View>
            <Text style={styles.label}>Щоденний розклад</Text>
            <Text style={styles.muted}>{running ? 'Активний на телефоні' : 'Вимкнений'}</Text>
          </View>
          <Switch accessibilityLabel="Щоденний розклад" value={running} disabled={busy}
            onValueChange={props.onSchedule}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor={running ? colors.accentText : colors.muted} />
        </View>
        {(!props.lightingMode || props.lightingMode === 'fixed') && <Text style={styles.muted}>
          Світло {schedule.morningStart}–{schedule.morningOff} і {schedule.eveningStart}–{schedule.eveningOff}
        </Text>}
        {props.onLightingSettings && (
          <Pressable accessibilityRole="button" disabled={busy} onPress={props.onLightingSettings}>
            <Text style={styles.link}>
              Режим · {lightingModes.find(([mode]) => mode === props.lightingMode)?.[1] ?? 'Фіксований'}
            </Text>
          </Pressable>
        )}
        {running && <Text style={report?.error ? styles.error : styles.muted}>
          {report?.error ?? (report ? `Остання перевірка о ${new Date(report.checkedAt).toLocaleTimeString('uk-UA', {
            hour: '2-digit', minute: '2-digit',
          })}` : 'Очікуємо першу перевірку')}
        </Text>}
        {running && !unrestricted &&
          <Pressable accessibilityRole="button" onPress={props.onBatterySettings}>
            <Text style={styles.link}>Налаштування батареї для роботи у фоні</Text>
          </Pressable>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 28, paddingBottom: 40, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { color: colors.text, fontSize: 34, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14 },
  label: { color: colors.text, fontSize: 18, fontWeight: '600' },
  value: { color: colors.accent, fontSize: 58, fontWeight: '600', fontVariant: ['tabular-nums'] },
  card: { padding: 18, gap: 12, borderRadius: 22, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border },
  secondary: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12,
    borderColor: colors.border, borderWidth: 1 },
  buttonText: { color: colors.text, fontWeight: '600' },
  primary: { backgroundColor: colors.accent, borderRadius: 13, padding: 13, alignItems: 'center' },
  primaryText: { color: colors.accentText, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  error: { color: colors.error, fontSize: 14 },
  link: { color: colors.accent, fontSize: 14, textDecorationLine: 'underline' },
});
