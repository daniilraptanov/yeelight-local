import { useState } from 'react';
import { Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useStore } from 'zustand';

import { sleepStore } from './application/sleepStore.ts';
import { useLampScreen } from './application/useLampScreen.ts';
import { useWellnessReminders } from './application/useWellnessReminders.ts';
import { AddressModal } from './ui/AddressModal.tsx';
import { CaffeineView } from './ui/CaffeineView.tsx';
import { LampView } from './ui/LampView.tsx';
import { LightingSettingsView } from './ui/LightingSettingsView.tsx';
import { SettingsView } from './ui/SettingsView.tsx';
import { SleepView } from './ui/SleepView.tsx';
import { colors } from './ui/theme.ts';

const tabs = [
  ['lamp', 'Світло'],
  ['sleep', 'Сон'],
  ['caffeine', 'Кофеїн'],
] as const;
type Tab = typeof tabs[number][0];

export default function App() {
  const [tab, setTab] = useState<Tab>('lamp');
  const state = useLampScreen();
  const sleep = useStore(sleepStore);
  useWellnessReminders();
  const closeEditor = () => state.setEditor(null);
  const latestWake = sleep.entries[0]?.wakeAt ?? null;

  function selectTab(next: Tab) {
    if (tab !== next) {
      closeEditor();
      setTab(next);
    }
  }

  function renderLamp() {
    if (state.editor === 'schedule') {
      return <SettingsView initial={state.settings.schedule}
        onSave={state.saveSchedule} onCancel={closeEditor} />;
    }
    if (state.editor === 'lighting') {
      return <LightingSettingsView initial={state.lighting}
        onSave={state.saveLighting} onCancel={closeEditor} />;
    }
    return (
      <LampView
        address={state.settings.address} schedule={state.settings.schedule} lightingMode={state.lighting.mode}
        status={state.status} busy={state.busy} error={state.error} running={state.running}
        report={state.report} unrestricted={state.unrestricted}
        onEditAddress={() => state.setEditor('address')}
        onSettings={() => state.setEditor('schedule')}
        onLightingSettings={() => state.setEditor('lighting')} onRefresh={state.refresh}
        onPower={state.power} onBrightness={state.brightness}
        onSchedule={state.toggleSchedule} onBatterySettings={state.openBatterySettings} />
    );
  }

  return (
    <View style={styles.window}>
      <StatusBar barStyle="light-content" />
      <View accessibilityRole="tablist" style={styles.tabs}>
        {tabs.map(([id, label]) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }}
            style={[styles.tab, tab === id && styles.selectedTab]} onPress={() => selectTab(id)}>
            <Text style={[styles.tabLabel, tab === id && styles.selectedLabel]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {tab === 'lamp' && renderLamp()}
      {tab === 'sleep' && <SleepView {...sleep} />}
      {tab === 'caffeine' && <CaffeineView wakeAt={latestWake} />}
      {tab === 'lamp' && state.editor === 'address' &&
        <AddressModal initial={state.settings.address} onSave={state.saveAddress} onCancel={closeEditor} />}
    </View>
  );
}

const styles = StyleSheet.create({
  window: { flex: 1, backgroundColor: colors.background,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  tabs: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 12 },
  selectedTab: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  tabLabel: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  selectedLabel: { color: colors.accent },
});
