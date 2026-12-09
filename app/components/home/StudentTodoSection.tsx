import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { useAuth } from '../../hooks/useAuth';
import { useDisplayFormat } from '../../hooks/useDisplayFormat';
import { spacing } from '../../theme/spacing';
import { typography, fontFamily, fontSize } from '../../theme/typography';
import { examApi } from '../../services/api/exam.api';
import { homeworkApi } from '../../services/api/homework.api';
import { HomeworkSubmissionStatus, type StudentHomeworkListItem } from '../../types/homework.types';
import type { ExamHistoryItem, OnlineExamListItem } from '../../types/exam.types';
import { parseServerDate } from '../../utils/date';
import { usePlatformAccess } from '../../store/platformAccess.store';
import { useNotificationsStore } from '../../store/notifications.store';
import SectionHeader from '../ui/SectionHeader';
import { RowCard } from '../ui/RowCard';

const FETCH_SIZE = 20;
const MAX_TASKS = 5;
const MAX_RESULTS = 3;

type IconName = keyof typeof Ionicons.glyphMap;

type Task = {
  key: string;
  kind: 'exam' | 'homework';
  id: number;
  title: string;
  deadline: Date | null;
  startsAt: Date | null;
  isDraft: boolean;
};

type Result = {
  key: string;
  kind: 'exam' | 'homework';
  id: number;
  title: string;
  score: string;
  color: string;
  label: string;
  openable: boolean;
  at: number;
};

interface StudentTodoSectionProps {
  refreshKey: number;
  onOpenExam: (examId: number) => void;
  onOpenExamResult: (examId: number) => void;
  onOpenHomework: (homeworkId: number) => void;
  onSeeExams: () => void;
  onSeeHomework: () => void;
  onSeeResults: () => void;
  onSeeNotifications: () => void;
}

const validDate = (value?: string | null) => {
  if (!value) return null;
  const date = parseServerDate(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const dayDiff = (date: Date) => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - start.getTime()) / 86400000);
};

export function StudentTodoSection({
  refreshKey,
  onOpenExam,
  onOpenExamResult,
  onOpenHomework,
  onSeeExams,
  onSeeHomework,
  onSeeResults,
  onSeeNotifications,
}: StudentTodoSectionProps) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const { user } = useAuth();
  const format = useDisplayFormat();
  const isOn = usePlatformAccess();
  const unreadCount = useNotificationsStore((s) => s.unreadCount);
  const showExams = isOn('Exams');
  const showHomework = isOn('Homework');

  const [exams, setExams] = useState<OnlineExamListItem[]>([]);
  const [homework, setHomework] = useState<StudentHomeworkListItem[]>([]);
  const [history, setHistory] = useState<ExamHistoryItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    const studentId = user?.studentId;
    const [examsRes, homeworkRes, historyRes] = await Promise.allSettled([
      showExams ? examApi.getMyExamsPaged(1, FETCH_SIZE) : Promise.resolve({ items: [] as OnlineExamListItem[] }),
      showHomework ? homeworkApi.getMyHomeworkPaged(1, FETCH_SIZE) : Promise.resolve({ items: [] as StudentHomeworkListItem[] }),
      showExams && studentId ? examApi.getExamHistory(studentId, 1, MAX_RESULTS) : Promise.resolve({ items: [] as ExamHistoryItem[] }),
    ]);
    setExams(examsRes.status === 'fulfilled' ? examsRes.value.items : []);
    setHomework(homeworkRes.status === 'fulfilled' ? homeworkRes.value.items : []);
    setHistory(historyRes.status === 'fulfilled' ? historyRes.value.items : []);
    setFailed(examsRes.status === 'rejected' && homeworkRes.status === 'rejected');
    setNow(Date.now());
    setLoaded(true);
  }, [user?.studentId, showExams, showHomework]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const examTasks = useMemo<Task[]>(
    () =>
      exams
        .filter((e) => !e.isAnswered && !e.isDraft)
        .map((e) => ({
          key: `e${e.id}`,
          kind: 'exam' as const,
          id: e.id,
          title: e.name,
          deadline: validDate(e.endDate),
          startsAt: validDate(e.startDate),
          isDraft: false,
        }))
        .filter((task) => !task.deadline || task.deadline.getTime() > now),
    [exams, now],
  );

  const homeworkTasks = useMemo<Task[]>(
    () =>
      homework
        .filter((h) => h.submissionStatus == null || h.submissionStatus === HomeworkSubmissionStatus.Draft)
        .map((h) => ({
          key: `h${h.id}`,
          kind: 'homework' as const,
          id: h.id,
          title: h.name,
          deadline: h.isAlwaysOpen ? null : validDate(h.dueDate),
          startsAt: null,
          isDraft: h.submissionStatus === HomeworkSubmissionStatus.Draft,
        }))
        .filter((task) => !task.deadline || task.deadline.getTime() > now),
    [homework, now],
  );

  const tasks = useMemo(
    () =>
      [...examTasks, ...homeworkTasks]
        .sort((a, b) => (a.deadline?.getTime() ?? Infinity) - (b.deadline?.getTime() ?? Infinity))
        .slice(0, MAX_TASKS),
    [examTasks, homeworkTasks],
  );

  const results = useMemo<Result[]>(() => {
    const examResults = history.map((item) => {
      const pending = item.hasPendingReview || (item.resultStatus !== 'Pass' && item.resultStatus !== 'Fail');
      const passed = item.resultStatus === 'Pass';
      return {
        key: `r${item.studentExamId}`,
        kind: 'exam' as const,
        id: item.examId,
        title: item.examName,
        score: pending ? '' : `${item.studentScore}/${item.totalMarks}`,
        color: pending ? theme.colors.warning : passed ? theme.colors.success : theme.colors.danger,
        label: pending ? t('myExams.pending') : passed ? t('myExams.passed') : t('myExams.failed'),
        openable: !pending,
        at: validDate(item.examDate)?.getTime() ?? 0,
      };
    });
    const homeworkResults = homework
      .filter((h) => h.submissionStatus === HomeworkSubmissionStatus.Graded)
      .map((h) => ({
        key: `g${h.id}`,
        kind: 'homework' as const,
        id: h.id,
        title: h.name,
        score: h.finalGrade != null ? `${h.finalGrade}/${h.totalScore}` : '',
        color: theme.colors.success,
        label: t('homework.graded'),
        openable: true,
        at: validDate(h.dueDate)?.getTime() ?? 0,
      }));
    return [...examResults, ...homeworkResults].sort((a, b) => b.at - a.at).slice(0, MAX_RESULTS);
  }, [history, homework, theme, t]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        section: { marginTop: spacing.xl },
        tiles: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.xl },
        tile: {
          flex: 1,
          borderRadius: 20,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.sm,
          alignItems: 'center',
          gap: 2,
          backgroundColor: theme.colors.card,
        },
        tileIcon: {
          width: 40,
          height: 40,
          borderRadius: 20,
          justifyContent: 'center',
          alignItems: 'center',
          marginBottom: 4,
        },
        tileValue: { fontFamily: fontFamily.bold, fontSize: fontSize.xl, lineHeight: 28, color: theme.colors.text },
        tileLabel: { ...typography.bodySmall, lineHeight: 20, color: theme.colors.textSecondary, textAlign: 'center' },
        list: { paddingHorizontal: spacing.xl, gap: spacing.sm, marginTop: spacing.md },
        badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, marginTop: 6 },
        badgeText: { fontFamily: fontFamily.semibold, fontSize: fontSize.sm, lineHeight: 20 },
        done: {
          marginHorizontal: spacing.xl,
          marginTop: spacing.md,
          borderRadius: 20,
          padding: spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          backgroundColor: theme.colors.success + '1A',
        },
        doneText: { ...typography.body, flex: 1, color: theme.colors.text, textAlign: 'left' },
        score: { fontFamily: fontFamily.bold, fontSize: fontSize.base, color: theme.colors.text },
        message: { ...typography.bodySmall, color: theme.colors.textMuted, textAlign: 'center', marginTop: spacing.md, marginHorizontal: spacing.xl },
      }),
    [theme],
  );

  if (!showExams && !showHomework) return null;

  const dateText = (date: Date) => `${format.date(date, { day: 'numeric', month: 'long' })} ${format.time(date)}`;

  const dueBadge = (task: Task): { text: string; color: string } => {
    if (task.startsAt && task.startsAt.getTime() > now) {
      return { text: t('studentTodo.startsAt', { date: dateText(task.startsAt) }), color: theme.colors.info };
    }
    if (!task.deadline) {
      return task.kind === 'exam'
        ? { text: t('studentTodo.openNow'), color: theme.colors.success }
        : { text: t('studentTodo.noDeadline'), color: theme.colors.textSecondary };
    }
    const days = dayDiff(task.deadline);
    if (days <= 0) return { text: t('studentTodo.dueToday', { time: format.time(task.deadline) }), color: theme.colors.danger };
    if (days === 1) return { text: t('studentTodo.dueTomorrow', { time: format.time(task.deadline) }), color: theme.colors.warning };
    return { text: t('studentTodo.dueOn', { date: dateText(task.deadline) }), color: theme.colors.primary };
  };

  const tiles: { key: string; icon: IconName; color: string; value: number; label: string; onPress: () => void }[] = [
    ...(showExams
      ? [{ key: 'exams', icon: 'clipboard-outline' as IconName, color: theme.colors.primary, value: examTasks.length, label: t('studentTodo.exams'), onPress: onSeeExams }]
      : []),
    ...(showHomework
      ? [{ key: 'homework', icon: 'document-text-outline' as IconName, color: theme.colors.warning, value: homeworkTasks.length, label: t('studentTodo.homework'), onPress: onSeeHomework }]
      : []),
    { key: 'alerts', icon: 'notifications-outline', color: theme.colors.danger, value: unreadCount, label: t('studentTodo.newAlerts'), onPress: onSeeNotifications },
  ];

  return (
    <View>
      <View style={styles.section}>
        <SectionHeader title={t('studentTodo.title')} />
        <View style={styles.tiles}>
          {tiles.map((tile) => (
            <TouchableOpacity
              key={tile.key}
              style={styles.tile}
              activeOpacity={0.8}
              onPress={tile.onPress}
              accessibilityRole="button"
              accessibilityLabel={`${tile.label} ${tile.value}`}
            >
              <View style={[styles.tileIcon, { backgroundColor: tile.color + '1A' }]}>
                <Ionicons name={tile.icon} size={22} color={tile.color} />
              </View>
              <Text style={styles.tileValue}>{loaded || tile.key === 'alerts' ? tile.value : '–'}</Text>
              <Text style={styles.tileLabel} numberOfLines={1}>{tile.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {failed ? (
          <Text style={styles.message}>{t('studentTodo.loadFailed')}</Text>
        ) : loaded && tasks.length === 0 ? (
          <View style={styles.done}>
            <Ionicons name="checkmark-done-circle" size={32} color={theme.colors.success} />
            <Text style={styles.doneText}>{t('studentTodo.allDone')}</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {tasks.map((task) => {
              const badge = dueBadge(task);
              const isExam = task.kind === 'exam';
              return (
                <RowCard
                  key={task.key}
                  title={task.title}
                  titleLines={1}
                  subtitle={isExam ? t('studentTodo.examLabel') : task.isDraft ? t('studentTodo.draftSaved') : t('studentTodo.homeworkLabel')}
                  icon={isExam ? 'clipboard-outline' : 'document-text-outline'}
                  trailing="chevron"
                  onPress={() => (isExam ? onOpenExam(task.id) : onOpenHomework(task.id))}
                  footer={
                    <View style={[styles.badge, { backgroundColor: badge.color + '1A' }]}>
                      <Text style={[styles.badgeText, { color: badge.color }]}>{badge.text}</Text>
                    </View>
                  }
                />
              );
            })}
          </View>
        )}
      </View>

      {results.length > 0 && (
        <View style={styles.section}>
          <SectionHeader title={t('studentTodo.latestResults')} onSeeAll={showExams ? onSeeResults : undefined} />
          <View style={styles.list}>
            {results.map((result) => (
              <RowCard
                key={result.key}
                title={result.title}
                titleLines={1}
                subtitle={result.kind === 'exam' ? t('studentTodo.examLabel') : t('studentTodo.homeworkLabel')}
                icon="ribbon-outline"
                trailing={result.score ? <Text style={styles.score}>{result.score}</Text> : 'chevron'}
                onPress={
                  result.openable
                    ? () => (result.kind === 'exam' ? onOpenExamResult(result.id) : onOpenHomework(result.id))
                    : undefined
                }
                footer={
                  <View style={[styles.badge, { backgroundColor: result.color + '1A' }]}>
                    <Text style={[styles.badgeText, { color: result.color }]}>{result.label}</Text>
                  </View>
                }
              />
            ))}
          </View>
        </View>
      )}
    </View>
  );
}
