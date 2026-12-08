import { Platform, StatusBar, StyleSheet, View } from 'react-native';

import { useLampScreen } from './application/useLampScreen.ts';
import { AddressModal } from './ui/AddressModal.tsx';
import { LampView } from './ui/LampView.tsx';
import { SettingsView } from './ui/SettingsView.tsx';
import { colors } from './ui/theme.ts';

export default function App() {
  const state = useLampScreen();
  const closeEditor = () => state.setEditor(null);
  return (
    <View style={styles.window}>
      <StatusBar barStyle="light-content" />
      {state.editor === 'schedule'
        ? <SettingsView initial={state.settings.schedule}
            onSave={state.saveSchedule} onCancel={closeEditor} />
        : <LampView
            address={state.settings.address} schedule={state.settings.schedule}
            status={state.status} busy={state.busy} error={state.error} running={state.running}
            report={state.report} unrestricted={state.unrestricted}
            onEditAddress={() => state.setEditor('address')}
            onSettings={() => state.setEditor('schedule')} onRefresh={state.refresh}
            onPower={state.power} onBrightness={state.brightness}
            onSchedule={state.toggleSchedule} onBatterySettings={state.openBatterySettings} />}
      {state.editor === 'address' &&
        <AddressModal initial={state.settings.address} onSave={state.saveAddress} onCancel={closeEditor} />}
    </View>
  );
}

const styles = StyleSheet.create({
  window: { flex: 1, backgroundColor: colors.background,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
});
