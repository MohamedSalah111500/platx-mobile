import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Share,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTabBarSpace } from '../../navigation/tabBar';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { useAuth } from '../../hooks/useAuth';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorRetry } from '../../components/ui/ErrorRetry';
import { Badge } from '../../components/ui/Badge';
import { WorkRemovalSheet } from '../../components/ui/WorkRemovalSheet';
import { spacing } from '../../theme/spacing';
import { fontSize, typography, buttonLineHeight } from '../../theme/typography';
import { examApi } from '../../services/api/exam.api';
import { API_CONFIG } from '../../config';
import type { ExamsStackParamList } from '../../types/navigation.types';
import type { OnlineExamListItem } from '../../types/exam.types';

type Props = NativeStackScreenProps<ExamsStackParamList, 'ExamsList'>;

const PAGE_SIZE = 20;

export default function ExamsListScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { t, isRTL } = useRTL();
  const { isStudent, user, can } = useAuth();
  const tabBarSpace = useTabBarSpace();
  const canCreateExam = can('EXAMS_CREATE');
  const [exams, setExams] = useState<OnlineExamListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const loadingMoreRef = useRef(false);
  const [examWithResults, setExamWithResults] = useState<{ exam: OnlineExamListItem; students: number } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadExams = useCallback(async (p = 1, refresh = false) => {
    try {
      setError(null);
      if (p === 1 && !refresh) setLoading(true);

      if (isStudent) {
        const result = await examApi.getMyExamsPaged(p, PAGE_SIZE);
        setExams(prev => (p === 1 ? result.items : [...prev, ...result.items]));
        setHasMore(result.items.length >= PAGE_SIZE);
        setPage(p);
        return;
      }

      const result = await examApi.getExamsPaged(p, PAGE_SIZE);
      setExams(prev => (p === 1 ? result.items : [...prev, ...result.items]));
      setHasMore(result.items.length >= PAGE_SIZE);
      setPage(p);
    } catch (err: any) {
      setError(err?.userMessage || t('exams.failedToLoad'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t, isStudent]);

  useFocusEffect(
    useCallback(() => {
      setPage(1);
      loadExams(1);
    }, [loadExams])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadExams(1, true);
  };

  const handleLoadMore = () => {
    if (loadingMoreRef.current || loading || !hasMore) return;
    loadingMoreRef.current = true;
    loadExams(page + 1).finally(() => {
      loadingMoreRef.current = false;
    });
  };

  const handleExamPress = (exam: OnlineExamListItem) => {
    if (isStudent) {
      // Student: take exam or view results
      if (exam.isAnswered && (exam.isAutoCorrect ?? exam.isShowCorrectAnswers)) {
        navigation.navigate('ExamResult', { examId: exam.id });
      } else {
        navigation.navigate('ExamTaking', { examId: exam.id });
      }
    } else {
      // Teacher/Admin: preview exam details
      navigation.navigate('ExamTaking', { examId: exam.id });
    }
  };

  const deleteExam = async (exam: OnlineExamListItem) => {
    try {
      await examApi.deleteExam(exam.id);
      setExams(prev => prev.filter(e => e.id !== exam.id));
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.userMessage || t('exams.deleteFailed'));
    }
  };

  const confirmPlainDelete = (exam: OnlineExamListItem) => {
    Alert.alert(
      t('exams.deleteExam'),
      t('exams.deleteExamConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.delete'), style: 'destructive', onPress: () => deleteExam(exam) },
      ],
    );
  };

  const handleDeleteExam = async (exam: OnlineExamListItem) => {
    let students: number;
    try {
      students = await examApi.getDeleteImpact(exam.id);
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.userMessage || t('exams.deleteFailed'));
      return;
    }
    if (students > 0) setExamWithResults({ exam, students });
    else confirmPlainDelete(exam);
  };

  const deleteExamWithResults = async () => {
    if (!examWithResults) return;
    setDeleting(true);
    await deleteExam(examWithResults.exam);
    setDeleting(false);
    setExamWithResults(null);
  };

  const handleShareExam = async (exam: OnlineExamListItem) => {
    const link = `${API_CONFIG.CLIENT_URL}/pages/exams/portal/${exam.id}`;
    try {
      await Share.share({ message: `${exam.name}\n${link}` });
    } catch {}
  };

  const getExamTypeLabel = (onlineType?: number) => {
    return onlineType === 1 ? t('exams.scheduled') : t('exams.dynamic');
  };

  const getExamTypeIcon = (onlineType?: number) => {
    return onlineType === 1 ? 'calendar-outline' : 'flash-outline';
  };

  const renderExamCard = ({ item }: { item: OnlineExamListItem }) => {
    const isAnswered = item.isAnswered;

    return (
      <TouchableOpacity
        style={[styles.examCard, { backgroundColor: theme.colors.card }]}
        onPress={() => handleExamPress(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.examIconWrap, { backgroundColor: theme.colors.primary + '15' }]}>
          <Ionicons name="clipboard-outline" size={18} color={theme.colors.primary} />
        </View>
        <View style={styles.cardInfo}>
          <View style={styles.nameRow}>
            <Text style={[styles.examName, styles.nameText, { color: theme.colors.text }]} numberOfLines={1}>
              {item.name}
            </Text>
            {!isStudent && item.isDraft ? <Badge text={t('exams.draft')} variant="warning" /> : null}
          </View>
          <View style={styles.metaRow}>
            <Ionicons name={getExamTypeIcon(item.onlineType) as any} size={14} color={theme.colors.textMuted} />
            <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>
              {getExamTypeLabel(item.onlineType)}
            </Text>
            {item.durationInMin != null && (
              <>
                <Text style={[styles.metaDot, { color: theme.colors.textMuted }]}>·</Text>
                <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>
                  {item.durationInMin} {t('exams.min')}
                </Text>
              </>
            )}
          </View>
        </View>
        {isStudent ? (
          isAnswered ? (
            <Ionicons name="checkmark-circle" size={20} color={theme.colors.success} />
          ) : (
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={theme.colors.textMuted} />
          )
        ) : (
          <View style={styles.actionsRow}>
            {!item.isDraft && item.isAutoCorrect !== false ? (
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: theme.colors.primary + '15' }]}
                onPress={() =>
                  navigation.navigate('ExamStudentsResults', { examId: item.id, examName: item.name, passMark: item.passMark })
                }
                activeOpacity={0.7}
                accessibilityLabel={t('examResults.title')}
              >
                <Ionicons name="stats-chart-outline" size={16} color={theme.colors.primary} />
              </TouchableOpacity>
            ) : null}
            {!item.isDraft ? (
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: theme.colors.primary + '15' }]}
                onPress={() => handleShareExam(item)}
                activeOpacity={0.7}
              >
                <Ionicons name="share-outline" size={16} color={theme.colors.primary} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: theme.colors.danger + '1A' }]}
              onPress={() => handleDeleteExam(item)}
              activeOpacity={0.7}
            >
              <Ionicons name="trash-outline" size={16} color={theme.colors.danger} />
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const listEmpty = exams.length === 0;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
          {t('exams.title')}
        </Text>
        {canCreateExam && (
          <TouchableOpacity
            style={[styles.createBtn, { backgroundColor: theme.colors.primary }]}
            onPress={() => navigation.navigate('CreateExam')}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={18} color="#fff" />
            <Text style={styles.createBtnText}>{t('createExam.new')}</Text>
          </TouchableOpacity>
        )}
      </View>

      {isStudent && (
        <TouchableOpacity
          style={[styles.myExamsLink, { backgroundColor: theme.colors.card }]}
          onPress={() => navigation.navigate('MyExams')}
          activeOpacity={0.7}
        >
          <View style={[styles.examIconWrap, { backgroundColor: theme.colors.primary + '15' }]}>
            <Ionicons name="ribbon-outline" size={18} color={theme.colors.primary} />
          </View>
          <View style={styles.cardInfo}>
            <Text style={[styles.examName, { color: theme.colors.text }]}>{t('myExams.title')}</Text>
            <Text style={[styles.myExamsHint, { color: theme.colors.textMuted }]}>{t('myExams.subtitle')}</Text>
          </View>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={theme.colors.textMuted} />
        </TouchableOpacity>
      )}

      {loading && listEmpty ? (
        <Spinner />
      ) : error && listEmpty ? (
        <ErrorRetry message={error} onRetry={() => loadExams()} />
      ) : listEmpty ? (
        <EmptyState
          icon={<Ionicons name="clipboard-outline" size={48} color={theme.colors.textMuted} />}
          title={isStudent ? t('exams.noExamsAssigned') : t('exams.noExams')}
          description={isStudent ? t('exams.noExamsAssignedMessage') : t('exams.noExamsMessage')}
        />
      ) : (
        <FlatList
          data={exams}
          keyExtractor={item => String(item.id)}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={9}
          renderItem={renderExamCard}
          contentContainerStyle={[styles.listContent, { paddingBottom: tabBarSpace }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.colors.primary} />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
        />
      )}
      <WorkRemovalSheet
        visible={!!examWithResults}
        title={t('exams.deleteWithResultsTitle')}
        message={t('exams.deleteWithResultsMessage', { count: examWithResults?.students ?? 0 })}
        acknowledgeLabel={t('exams.deleteWithResultsAcknowledge')}
        confirmLabel={t('exams.deletePermanently')}
        cancelLabel={t('common.cancel')}
        busy={deleting}
        onConfirm={deleteExamWithResults}
        onClose={() => setExamWithResults(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: 999,
  },
  createBtnText: {
    color: '#fff',
    fontSize: fontSize.xs,
    fontFamily: 'Cairo_700Bold',
    textAlign: 'left',
    lineHeight: buttonLineHeight(fontSize.xs),
    includeFontPadding: false,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  headerTitle: {
    ...typography.screenTitle,
  },
  myExamsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
  },
  myExamsHint: {
    fontSize: fontSize.sm,
    fontFamily: 'Cairo_500Medium',
    textAlign: 'left',
    lineHeight: buttonLineHeight(fontSize.sm),
    includeFontPadding: false,
  },
  listContent: {
    paddingHorizontal: spacing.xl,
    paddingBottom: 100,
    gap: spacing.sm,
  },
  examCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.sm,
    
  },
  examIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  examName: {
    fontSize: fontSize.sm,
    fontFamily: 'Cairo_600SemiBold',
    textAlign: 'left',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  nameText: {
    flexShrink: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 14,
    fontFamily: 'Cairo_500Medium',
    textAlign: 'left',
    lineHeight: buttonLineHeight(14),
    includeFontPadding: false,
  },
  metaDot: {
    fontSize: 14,
    textAlign: 'left',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
