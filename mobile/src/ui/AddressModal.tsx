import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from './theme.ts';

type Props = { initial: string; onSave: (address: string) => void; onCancel: () => void };

export function AddressModal({ initial, onSave, onCancel }: Props) {
  const [address, setAddress] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  function save() {
    try {
      onSave(address);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не вдалося зберегти IP-адресу');
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={styles.title}>IP-адреса лампи</Text>
          <TextInput accessibilityLabel="IP-адреса лампи" value={address}
            onChangeText={value => { setAddress(value); setError(null); }}
            keyboardType="decimal-pad" autoCapitalize="none" autoCorrect={false}
            autoComplete="off" importantForAutofill="no" maxLength={64}
            placeholder="192.168.1.50" placeholderTextColor={colors.muted}
            returnKeyType="done" onSubmitEditing={save} style={styles.input} />
          {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onCancel} style={styles.button}>
              <Text style={styles.cancelText}>Скасувати</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={save} style={[styles.button, styles.save]}>
              <Text style={styles.saveText}>Зберегти</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.65)' },
  dialog: { width: '100%', maxWidth: 420, padding: 20, borderRadius: 22, gap: 14,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  title: { color: colors.text, fontWeight: '700', fontSize: 21 },
  input: { color: colors.text, backgroundColor: colors.background, minHeight: 46,
    paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  error: { color: colors.error },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  button: { padding: 12, borderRadius: 10 },
  cancelText: { color: colors.accent, fontWeight: '600' },
  save: { backgroundColor: colors.accent },
  saveText: { color: colors.accentText, fontWeight: '700' },
});
