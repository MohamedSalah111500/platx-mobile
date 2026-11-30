import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/spacing';
import { fontSize, typography } from '../../theme/typography';
import { sheetFrame } from '../../utils/responsive';
import { Button } from './Button';

interface WorkRemovalSheetProps {
  visible: boolean;
  title: string;
  message: string;
  acknowledgeLabel: string;
  confirmLabel: string;
  cancelLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function WorkRemovalSheet({
  visible,
  title,
  message,
  acknowledgeLabel,
  confirmLabel,
  cancelLabel,
  busy = false,
  onConfirm,
  onClose,
}: WorkRemovalSheetProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    if (visible) setAcknowledged(false);
  }, [visible]);

  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable
          style={[styles.sheet, { backgroundColor: theme.colors.card, paddingBottom: insets.bottom + spacing.lg }]}
        >
          <View style={[styles.icon, { backgroundColor: theme.colors.danger + '1A' }]}>
            <Ionicons name="warning-outline" size={24} color={theme.colors.danger} />
          </View>
          <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
          <Text style={[styles.message, { color: theme.colors.textMuted }]}>{message}</Text>

          <Pressable
            style={[styles.acknowledge, { backgroundColor: theme.colors.background }]}
            onPress={() => setAcknowledged((value) => !value)}
            disabled={busy}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acknowledged }}
          >
            <Ionicons
              name={acknowledged ? 'checkbox' : 'square-outline'}
              size={24}
              color={acknowledged ? theme.colors.danger : theme.colors.textMuted}
            />
            <Text style={[styles.acknowledgeLabel, { color: theme.colors.text }]}>{acknowledgeLabel}</Text>
          </Pressable>

          <View style={styles.actions}>
            <Button title={cancelLabel} variant="secondary" onPress={close} disabled={busy} style={styles.action} />
            <Button
              title={confirmLabel}
              variant="danger"
              onPress={onConfirm}
              disabled={!acknowledged || busy}
              loading={busy}
              style={styles.action}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    ...sheetFrame,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { ...typography.h3, textAlign: 'center' },
  message: { fontSize: fontSize.base, fontFamily: 'Cairo_400Regular', textAlign: 'center', lineHeight: fontSize.base * 1.7 },
  acknowledge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: 16,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  acknowledgeLabel: { flex: 1, fontSize: fontSize.base, fontFamily: 'Cairo_600SemiBold', textAlign: 'left', lineHeight: fontSize.base * 1.6 },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  action: { flex: 1 },
});

export default WorkRemovalSheet;
