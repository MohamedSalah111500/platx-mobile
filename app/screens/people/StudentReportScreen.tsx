import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { useDisplayFormat, isolate } from '../../hooks/useDisplayFormat';
import { useStudentReportAccess } from '../../hooks/useStudentReportAccess';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorRetry } from '../../components/ui/ErrorRetry';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { Spinner } from '../../components/ui/Spinner';
import { HighlightedText } from '../../components/studentReport/HighlightedText';
import { spacing, borderRadius } from '../../theme/spacing';
import { fontSize } from '../../theme/typography';
import { parseServerDate } from '../../utils/date';
import { studentReportsApi } from '../../services/api/studentReports.api';
import {
  MAX_REPORT_MISTAKES,
  REPORT_ATTENDANCE_STATUS,
  REPORT_EXAM_RESULT,
  REPORT_HOMEWORK_STATUS,
  REPORT_MAX_POLLS,
  REPORT_POLL_INTERVAL_MS,
  REPORT_TREND,
  STUDENT_REPORT_AI_STATUS,
  STUDENT_REPORT_KIND,
  type ReportHomeworkStatus,
  type StudentReport,
} from '../../types/studentReport.types';
import type { ProfileStackParamList } from '../../types/navigation.types';

type Props = NativeStackScreenProps<ProfileStackParamList, 'StudentReport'>;
type Busy = 'whatsapp' | 'chat' | 'analyze' | 'delete' | null;

const HOMEWORK_STATUS_KEY: Record<ReportHomeworkStatus, string> = {
  [REPORT_HOMEWORK_STATUS.Graded]: 'studentReport.homeworkStatus.graded',
  [REPORT_HOMEWORK_STATUS.Submitted]: 'studentReport.homeworkStatus.submitted',
  [REPORT_HOMEWORK_STATUS.Missing]: 'studentReport.homeworkStatus.missing',
  [REPORT_HOMEWORK_STATUS.Open]: 'studentReport.homeworkStatus.open',
};

const TREND_KEY: Record<string, string> = {
  [REPORT_TREND.Up]: 'studentReport.trend.up',
  [REPORT_TREND.Down]: 'studentReport.trend.down',
  [REPORT_TREND.Stable]: 'studentReport.trend.stable',
};

const change = (current: number | null, before: number | null) =>
  current === null || before === null ? null : Math.round((current - before) * 10) / 10;

export default function StudentReportScreen({ navigation, route }: Props) {
  const { reportId } = route.params;
  const { theme } = useTheme();
  const { t } = useRTL();
  const { date } = useDisplayFormat();
  const insets = useSafeAreaInsets();
  const access = useStudentReportAccess();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [report, setReport] = useState<StudentReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setReport(await studentReportsApi.get(reportId));
    } catch (err: any) {
      setError(err?.userMessage || t('studentReport.loadFailed'));
    }
  }, [reportId, t]);

  useEffect(() => {
    load();
  }, [load]);

  const pending = report?.aiStatus === STUDENT_REPORT_AI_STATUS.Pending;

  useEffect(() => {
    if (!pending) return;
    let polls = 0;
    const timer = setInterval(async () => {
      if (++polls > REPORT_MAX_POLLS) return clearInterval(timer);
      const next = await studentReportsApi.poll(reportId).catch(() => null);
      if (next && next.aiStatus !== STUDENT_REPORT_AI_STATUS.Pending) setReport(next);
    }, REPORT_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [pending, reportId]);

  if (!report) {
    return (
      <View style={styles.container}>
        <ScreenHeader title={t('studentReport.title')} onBack={() => navigation.goBack()} />
        {error ? <ErrorRetry message={error} onRetry={load} /> : <Spinner />}
      </View>
    );
  }

  const { data, ai, previous } = report;
  const pct = (value: number | null) => (value === null ? '—' : isolate(`${value}%`));
  const day = (value: string) => date(parseServerDate(value));
  const periodText = t('studentReport.period', { from: day(report.from), to: day(report.to) });
  const canAnalyze = access.canAnalyze && (report.aiStatus === STUDENT_REPORT_AI_STATUS.None || report.aiStatus === STUDENT_REPORT_AI_STATUS.Failed);

  const run = async (kind: Exclude<Busy, null>, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await action();
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.userMessage || t('studentReport.actionFailed'));
    } finally {
      setBusy(null);
    }
  };

  const sendToWhatsApp = () =>
    run('whatsapp', async () => {
      await studentReportsApi.sendToWhatsApp(report.id);
      Alert.alert(t('common.success'), t('studentReport.sentWhatsApp'));
    });

  const sendToChat = () =>
    run('chat', async () => {
      await studentReportsApi.sendToChat(report.id);
      Alert.alert(t('common.success'), t('studentReport.sentChat'));
    });

  const analyze = () => run('analyze', async () => setReport(await studentReportsApi.analyze(report.id)));

  const confirmDelete = () =>
    Alert.alert(t('studentReport.deleteTitle'), t('studentReport.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          run('delete', async () => {
            await studentReportsApi.remove(report.id);
            navigation.goBack();
          }),
      },
    ]);

  const share = () => {
    const lines = [
      `${data.studentName} - ${periodText}`,
      '',
      `${t('studentReport.stats.examAverage')}: ${pct(data.exams.average)}`,
      `${t('studentReport.stats.homework')}: ${data.homework.submitted} / ${data.homework.assigned}`,
      `${t('studentReport.stats.attendance')}: ${pct(data.attendance.rate)}`,
    ];
    if (data.exams.weakest.length)
      lines.push('', `${t('studentReport.weakest')}: ${data.exams.weakest.map((e) => `${e.title} (${e.percent}%)`).join('، ')}`);
    if (data.exams.strongest.length)
      lines.push(`${t('studentReport.strongest')}: ${data.exams.strongest.map((e) => `${e.title} (${e.percent}%)`).join('، ')}`);
    if (ai?.guardianMessage) lines.push('', ai.guardianMessage);
    Share.share({ message: lines.join('\n') });
  };

  const tile = (label: string, value: string, notes: { text: string; color: string }[]) => (
    <View style={[styles.tile, { borderColor: theme.colors.divider }]}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
      {notes.map((note) => (
        <Text key={note.text} style={[styles.small, { color: note.color }]}>
          {note.text}
        </Text>
      ))}
    </View>
  );

  const previousNote = (current: number | null, before: number | null | undefined) => {
    if (before === null || before === undefined) return [];
    const diff = change(current, before);
    const color = !diff ? theme.colors.textMuted : diff > 0 ? theme.colors.success : theme.colors.danger;
    const prefix = diff ? `${diff > 0 ? '+' : ''}${diff} · ` : '';
    return [{ text: prefix + t('studentReport.previousWeek', { value: isolate(`${before}%`) }), color }];
  };

  const highlight = (text: string) => <HighlightedText text={text} style={styles.body} figureStyle={styles.figure} />;

  const aiSections = ai
    ? [
        { key: 'studentReport.ai.strengths', icon: 'checkmark-circle-outline' as const, color: theme.colors.success, items: ai.strengths },
        { key: 'studentReport.ai.weaknesses', icon: 'alert-circle-outline' as const, color: theme.colors.danger, items: ai.weaknesses },
        { key: 'studentReport.ai.recommendations', icon: 'bulb-outline' as const, color: theme.colors.warning, items: ai.recommendations },
      ].filter((section) => section.items.length)
    : [];

  const gradedExams = data.exams.items.filter((e) => e.status !== REPORT_EXAM_RESULT.Pending);

  return (
    <View style={styles.container}>
      <ScreenHeader title={t('studentReport.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing['3xl'] }]} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: theme.colors.heroBackground }]}>
          <Text style={styles.heroName}>{data.studentName}</Text>
          <Text style={styles.heroText}>{periodText}</Text>
          <Text style={styles.heroText}>
            {`${t(report.kind === STUDENT_REPORT_KIND.Weekly ? 'studentReport.kindWeekly' : 'studentReport.kindManual')} · ${t('studentReport.createdAt', { date: day(report.createdAt) })}`}
          </Text>
        </View>

        <View style={styles.tiles}>
          {tile(t('studentReport.stats.examAverage'), pct(data.exams.average), [
            ...(data.exams.trend ? [{ text: t(TREND_KEY[data.exams.trend]), color: data.exams.trend === REPORT_TREND.Down ? theme.colors.danger : data.exams.trend === REPORT_TREND.Up ? theme.colors.success : theme.colors.textMuted }] : []),
            ...previousNote(data.exams.average, previous?.examAverage),
          ])}
          {tile(t('studentReport.stats.exams'), String(data.exams.taken), data.exams.missed ? [{ text: t('studentReport.stats.missed', { count: data.exams.missed }), color: theme.colors.danger }] : [])}
          {tile(t('studentReport.stats.homework'), isolate(`${data.homework.submitted} / ${data.homework.assigned}`), [
            ...(data.homework.missing ? [{ text: t('studentReport.stats.notSubmitted', { count: data.homework.missing }), color: theme.colors.danger }] : []),
            ...(previous ? [{ text: t('studentReport.previousWeek', { value: isolate(`${previous.homeworkSubmitted} / ${previous.homeworkAssigned}`) }), color: theme.colors.textMuted }] : []),
          ])}
          {tile(t('studentReport.stats.attendance'), pct(data.attendance.rate), [
            ...(data.attendance.absent ? [{ text: t('studentReport.stats.absent', { count: data.attendance.absent }), color: theme.colors.danger }] : []),
            ...previousNote(data.attendance.rate, previous?.attendanceRate),
          ])}
        </View>

        {pending ? (
          <Card>
            <View style={styles.row}>
              <ActivityIndicator color={theme.colors.primary} />
              <Text style={[styles.body, styles.flex]}>{t('studentReport.aiPending')}</Text>
            </View>
          </Card>
        ) : report.aiStatus === STUDENT_REPORT_AI_STATUS.Failed ? (
          <Card>
            <Text style={styles.body}>{t('studentReport.aiFailed')}</Text>
            {canAnalyze ? <Button title={t('studentReport.retryAnalyze')} variant="secondary" onPress={analyze} loading={busy === 'analyze'} fullWidth style={styles.gapTop} /> : null}
          </Card>
        ) : report.aiStatus === STUDENT_REPORT_AI_STATUS.None && canAnalyze ? (
          <Card>
            <Text style={styles.sectionTitle}>{t('studentReport.analyze')}</Text>
            <Text style={styles.muted}>{t('studentReport.analyzeHint')}</Text>
            <Button title={t('studentReport.analyze')} onPress={analyze} loading={busy === 'analyze'} fullWidth style={styles.gapTop} />
          </Card>
        ) : ai ? (
          <>
            <Card>
              <Text style={styles.sectionTitle}>{t('studentReport.ai.summary')}</Text>
              {highlight(ai.summary)}
            </Card>
            {aiSections.map((section) => (
              <Card key={section.key}>
                <View style={styles.row}>
                  <Ionicons name={section.icon} size={20} color={section.color} />
                  <Text style={styles.sectionTitle}>{t(section.key)}</Text>
                </View>
                {section.items.map((point, index) => (
                  <View key={index} style={styles.bullet}>
                    {highlight(point)}
                  </View>
                ))}
              </Card>
            ))}
            {ai.guardianMessage ? (
              <View style={[styles.note, { backgroundColor: theme.colors.background, borderColor: theme.colors.divider }]}>
                <Text style={styles.sectionTitle}>{t('studentReport.ai.guardianMessage')}</Text>
                {highlight(ai.guardianMessage)}
              </View>
            ) : null}
          </>
        ) : null}

        {gradedExams.length ? (
          <Card>
            <Text style={styles.sectionTitle}>{t('studentReport.chartTitle')}</Text>
            {gradedExams.map((exam) => (
              <View key={exam.examId} style={styles.bar}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.body, styles.flex]} numberOfLines={1}>
                    {exam.title}
                  </Text>
                  <Text style={[styles.figure, { color: exam.percent < 60 ? theme.colors.danger : theme.colors.success }]}>{pct(exam.percent)}</Text>
                </View>
                <ProgressBar value={exam.percent} />
                {exam.classAverage !== null ? (
                  <Text style={styles.small}>{t('studentReport.classAverage', { value: pct(exam.classAverage) })}</Text>
                ) : null}
              </View>
            ))}
          </Card>
        ) : null}

        {data.exams.mistakes?.length ? (
          <Card>
            <Text style={styles.sectionTitle}>{t('studentReport.mistakes')}</Text>
            <Text style={styles.muted}>{t('studentReport.mistakesHint', { max: MAX_REPORT_MISTAKES })}</Text>
            {data.exams.mistakes.map((mistake, index) => (
              <View key={index} style={[styles.line, { borderColor: theme.colors.divider }]}>
                <Text style={styles.small}>{mistake.examTitle}</Text>
                <Text style={[styles.body, styles.question]}>{mistake.question}</Text>
                <Text style={[styles.small, { color: theme.colors.danger }]}>
                  {t('studentReport.mistakeAnswer', {
                    value: mistake.studentAnswer.length ? mistake.studentAnswer.join(t('studentReport.listSeparator')) : t('studentReport.mistakeNoAnswer'),
                  })}
                </Text>
                <Text style={[styles.small, { color: theme.colors.success }]}>
                  {t('studentReport.mistakeCorrect', { value: mistake.correctAnswer.join(t('studentReport.listSeparator')) })}
                </Text>
              </View>
            ))}
          </Card>
        ) : null}

        <Card>
          <Text style={styles.sectionTitle}>{t('studentReport.sections.homework')}</Text>
          {data.homework.items.length ? (
            data.homework.items.map((item) => (
              <View key={item.homeworkId} style={[styles.rowBetween, styles.line, { borderColor: theme.colors.divider }]}>
                <Text style={[styles.body, styles.flex]} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={[styles.small, { color: item.status === REPORT_HOMEWORK_STATUS.Missing ? theme.colors.danger : theme.colors.textMuted }]}>
                  {item.percent !== null ? pct(item.percent) : t(HOMEWORK_STATUS_KEY[item.status])}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.muted}>{t('studentReport.emptySection')}</Text>
          )}
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>{t('studentReport.sections.absences')}</Text>
          {data.attendance.absences.length ? (
            data.attendance.absences.map((row, index) => (
              <View key={index} style={[styles.rowBetween, styles.line, { borderColor: theme.colors.divider }]}>
                <Text style={[styles.body, styles.flex]} numberOfLines={2}>
                  {`${row.title} · ${day(row.date)}`}
                </Text>
                <Text style={[styles.small, { color: row.status === REPORT_ATTENDANCE_STATUS.Absent ? theme.colors.danger : theme.colors.warning }]}>
                  {t(row.status === REPORT_ATTENDANCE_STATUS.Absent ? 'studentReport.absent' : 'studentReport.late')}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.muted}>{t('studentReport.noAbsences')}</Text>
          )}
        </Card>

        {data.courses.length ? (
          <Card>
            <Text style={styles.sectionTitle}>{t('studentReport.sections.courses')}</Text>
            {data.courses.map((course) => (
              <View key={course.courseId} style={styles.bar}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.body, styles.flex]} numberOfLines={1}>
                    {course.course}
                  </Text>
                  <Text style={styles.small}>{isolate(`${course.completed} / ${course.total}`)}</Text>
                </View>
                <ProgressBar value={course.total ? (course.completed / course.total) * 100 : 0} />
              </View>
            ))}
          </Card>
        ) : null}

        <Card>
          <Text style={styles.sectionTitle}>{t('studentReport.exportTitle')}</Text>
          <View style={styles.actions}>
            {access.canSendWhatsApp ? (
              <Button
                title={t('studentReport.sendWhatsApp')}
                onPress={sendToWhatsApp}
                loading={busy === 'whatsapp'}
                disabled={pending}
                icon={<Ionicons name="logo-whatsapp" size={18} color={theme.colors.onPrimary} />}
                fullWidth
              />
            ) : null}
            {access.canSendChat ? (
              <Button
                title={t('studentReport.sendChat')}
                variant="secondary"
                onPress={sendToChat}
                loading={busy === 'chat'}
                disabled={pending}
                icon={<Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.colors.text} />}
                fullWidth
              />
            ) : null}
            <Button
              title={t('common.share')}
              variant="secondary"
              onPress={share}
              icon={<Ionicons name="share-social-outline" size={18} color={theme.colors.text} />}
              fullWidth
            />
            {access.canDelete ? (
              <Button title={t('common.delete')} variant="ghost" onPress={confirmDelete} loading={busy === 'delete'} textStyle={{ color: theme.colors.danger }} fullWidth />
            ) : null}
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}

function createStyles(theme: any) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    content: { paddingHorizontal: spacing.xl, gap: spacing.md },
    flex: { flex: 1 },
    hero: { borderRadius: 24, padding: spacing.xl, gap: spacing.xs },
    heroName: { fontSize: fontSize.lg, fontFamily: 'Cairo_700Bold', color: '#FFFFFF', textAlign: 'left' },
    heroText: { fontSize: 14, fontFamily: 'Cairo_500Medium', color: 'rgba(255,255,255,0.85)', textAlign: 'left' },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    tile: { flexBasis: '48%', flexGrow: 1, borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md, backgroundColor: theme.colors.card, gap: 2 },
    tileValue: { fontSize: fontSize.xl, fontFamily: 'Cairo_700Bold', color: theme.colors.primary, textAlign: 'left' },
    sectionTitle: { fontSize: fontSize.base, fontFamily: 'Cairo_700Bold', color: theme.colors.text, textAlign: 'left', marginBottom: spacing.xs },
    body: { fontSize: 15, lineHeight: 26, fontFamily: 'Cairo_400Regular', color: theme.colors.text, textAlign: 'left' },
    figure: { fontFamily: 'Cairo_700Bold', color: theme.colors.primary },
    question: { fontFamily: 'Cairo_600SemiBold' },
    muted: { fontSize: 14, fontFamily: 'Cairo_400Regular', color: theme.colors.textMuted, textAlign: 'left' },
    small: { fontSize: 14, fontFamily: 'Cairo_500Medium', color: theme.colors.textMuted, textAlign: 'left' },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    bullet: { marginTop: spacing.xs },
    note: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.lg },
    bar: { gap: 4, marginTop: spacing.sm },
    line: { paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
    actions: { gap: spacing.sm, marginTop: spacing.xs },
    gapTop: { marginTop: spacing.md },
  });
}
