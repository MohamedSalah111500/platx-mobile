import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { useDisplayFormat } from '../../hooks/useDisplayFormat';
import { useStudentReportAccess } from '../../hooks/useStudentReportAccess';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { ErrorRetry } from '../ui/ErrorRetry';
import { RowCard } from '../ui/RowCard';
import { Spinner } from '../ui/Spinner';
import { StudentReportCreateSheet } from './StudentReportCreateSheet';
import { spacing } from '../../theme/spacing';
import { fontSize } from '../../theme/typography';
import { parseServerDate } from '../../utils/date';
import { studentReportsApi } from '../../services/api/studentReports.api';
import {
  MAX_REPORTS_PER_STUDENT,
  REPORT_MAX_POLLS,
  REPORT_POLL_INTERVAL_MS,
  STUDENT_REPORT_AI_STATUS,
  STUDENT_REPORT_KIND,
  type StudentReport,
  type StudentReportListItem,
} from '../../types/studentReport.types';

interface Props {
  studentId: number;
  studentName: string;
  onOpen: (reportId: number) => void;
}

export function StudentReportPanel({ studentId, studentName, onOpen }: Props) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const { date } = useDisplayFormat();
  const access = useStudentReportAccess();
  const [items, setItems] = useState<StudentReportListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const polls = useRef(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await studentReportsApi.list(studentId, MAX_REPORTS_PER_STUDENT));
    } catch (err: any) {
      setError(err?.userMessage || t('studentReport.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [studentId, t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const pendingIds = items.filter((i) => i.aiStatus === STUDENT_REPORT_AI_STATUS.Pending).map((i) => i.id).join(',');

  useEffect(() => {
    if (!pendingIds) return;
    polls.current = 0;
    const timer = setInterval(async () => {
      if (++polls.current > REPORT_MAX_POLLS) return clearInterval(timer);
      const results = await Promise.all(pendingIds.split(',').map((id) => studentReportsApi.poll(Number(id)).catch(() => null)));
      const done = results.filter((r): r is StudentReport => !!r && r.aiStatus !== STUDENT_REPORT_AI_STATUS.Pending);
      if (done.length) setItems((current) => current.map((i) => done.find((r) => r.id === i.id) ?? i));
    }, REPORT_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [pendingIds]);

  const onCreated = (report: StudentReport) => {
    setItems((current) => [report, ...current].slice(0, MAX_REPORTS_PER_STUDENT));
    onOpen(report.id);
  };

  const period = (item: StudentReportListItem) =>
    t('studentReport.period', { from: date(parseServerDate(item.from)), to: date(parseServerDate(item.to)) });

  return (
    <View style={styles.container}>
      <Card>
        <View style={styles.header}>
          <Ionicons name="document-text-outline" size={24} color={theme.colors.primary} />
          <View style={styles.flex}>
            <Text style={[styles.title, { color: theme.colors.text }]}>{t('studentReport.heading')}</Text>
            <Text style={[styles.hint, { color: theme.colors.textMuted }]}>{t('studentReport.headingHint', { max: MAX_REPORTS_PER_STUDENT })}</Text>
          </View>
        </View>
        {access.canCreate ? (
          <Button
            title={t('studentReport.createFull')}
            onPress={() => setCreating(true)}
            icon={<Ionicons name="add" size={18} color={theme.colors.onPrimary} />}
            fullWidth
            style={styles.create}
          />
        ) : null}
      </Card>

      {loading ? (
        <Spinner size="small" />
      ) : error ? (
        <ErrorRetry message={error} onRetry={load} />
      ) : !items.length ? (
        <EmptyState title={t('studentReport.empty')} />
      ) : (
        items.map((item) => (
          <RowCard
            key={item.id}
            icon={item.kind === STUDENT_REPORT_KIND.Weekly ? 'calendar-outline' : 'document-text-outline'}
            title={period(item)}
            titleLines={2}
            subtitle={[
              t(item.kind === STUDENT_REPORT_KIND.Weekly ? 'studentReport.kindWeekly' : 'studentReport.kindManual'),
              item.aiStatus === STUDENT_REPORT_AI_STATUS.Done ? t('studentReport.aiReady') : null,
              item.aiStatus === STUDENT_REPORT_AI_STATUS.Pending ? t('studentReport.aiPendingShort') : null,
            ]
              .filter(Boolean)
              .join('  ·  ')}
            meta={t('studentReport.createdAt', { date: date(parseServerDate(item.createdAt)) })}
            trailing="chevron"
            onPress={() => onOpen(item.id)}
          />
        ))
      )}

      <StudentReportCreateSheet
        visible={creating}
        studentId={studentId}
        studentName={studentName}
        onClose={() => setCreating(false)}
        onCreated={onCreated}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  flex: { flex: 1 },
  header: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  title: { fontSize: fontSize.base, fontFamily: 'Cairo_700Bold', textAlign: 'left' },
  hint: { fontSize: 14, fontFamily: 'Cairo_400Regular', textAlign: 'left' },
  create: { marginTop: spacing.md },
});

export default StudentReportPanel;
