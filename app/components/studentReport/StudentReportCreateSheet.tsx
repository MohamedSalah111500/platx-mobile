import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { useStudentReportAccess } from '../../hooks/useStudentReportAccess';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { DateField } from '../ui/DateField';
import { SwitchField } from '../ui/SwitchField';
import { spacing } from '../../theme/spacing';
import { fontSize, typography } from '../../theme/typography';
import { sheetFrame } from '../../utils/responsive';
import { toLocalDateString } from '../../utils/date';
import { studentReportsApi } from '../../services/api/studentReports.api';
import { REPORT_PERIOD_PRESETS, type StudentReport } from '../../types/studentReport.types';

const DEFAULT_PERIOD_DAYS = 30;

interface Props {
  visible: boolean;
  studentId: number | null;
  studentName?: string;
  onClose: () => void;
  onCreated: (report: StudentReport) => void;
}

const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return toLocalDateString(date);
};

const startOf = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d).toISOString();
};

const endOf = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59).toISOString();
};

export function StudentReportCreateSheet({ visible, studentId, studentName, onClose, onCreated }: Props) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const insets = useSafeAreaInsets();
  const access = useStudentReportAccess();
  const [from, setFrom] = useState<string | null>(daysAgo(DEFAULT_PERIOD_DAYS));
  const [to, setTo] = useState<string | null>(daysAgo(0));
  const [withAi, setWithAi] = useState(access.canUseAi);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setFrom(daysAgo(DEFAULT_PERIOD_DAYS));
    setTo(daysAgo(0));
    setWithAi(access.canUseAi);
  }, [visible, access.canUseAi]);

  const validPeriod = !!from && !!to && from <= to;
  const isPreset = (days: number) => from === daysAgo(days) && to === daysAgo(0);

  const create = async () => {
    if (studentId === null || !from || !to || !validPeriod || creating) return;
    setCreating(true);
    try {
      const report = await studentReportsApi.create(studentId, { from: startOf(from), to: endOf(to), withAi: withAi && access.canUseAi });
      onClose();
      onCreated(report);
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.userMessage || t('studentReport.createFailed'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: theme.colors.card, paddingBottom: insets.bottom + spacing.lg }]}>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Text style={[styles.title, { color: theme.colors.text }]}>{t('studentReport.createFull')}</Text>
            {studentName ? <Text style={[styles.name, { color: theme.colors.textSecondary }]}>{studentName}</Text> : null}
            <Text style={[styles.text, { color: theme.colors.textMuted }]}>{t('studentReport.createHint')}</Text>

            <Text style={[styles.label, { color: theme.colors.text }]}>{t('studentReport.periodLabel')}</Text>
            <View style={styles.presets}>
              {REPORT_PERIOD_PRESETS.map((preset) => (
                <Chip
                  key={preset.days}
                  label={t(preset.key)}
                  active={isPreset(preset.days)}
                  onPress={() => {
                    setFrom(daysAgo(preset.days));
                    setTo(daysAgo(0));
                  }}
                />
              ))}
            </View>
            <DateField label={t('studentReport.from')} value={from} onChange={setFrom} />
            <DateField label={t('studentReport.to')} value={to} onChange={setTo} error={from && to && !validPeriod ? t('studentReport.invalidPeriod') : undefined} />

            {access.canUseAi ? (
              <SwitchField label={t('studentReport.withAi')} hint={t('studentReport.analyzeHint')} value={withAi} onChange={setWithAi} />
            ) : null}

            <Button title={t('studentReport.create')} onPress={create} loading={creating} disabled={!validPeriod} fullWidth />
            <Button title={t('common.cancel')} variant="ghost" onPress={onClose} fullWidth />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { ...sheetFrame, maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: spacing.lg },
  content: { paddingHorizontal: spacing.xl, gap: spacing.md },
  title: { ...typography.h3, textAlign: 'center' },
  name: { fontSize: fontSize.base, fontFamily: 'Cairo_600SemiBold', textAlign: 'center' },
  text: { fontSize: 14, fontFamily: 'Cairo_400Regular', textAlign: 'left' },
  label: { fontSize: 14, fontFamily: 'Cairo_700Bold', textAlign: 'left' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

export default StudentReportCreateSheet;
