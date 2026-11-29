import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Avatar } from '../../components/ui/Avatar';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorRetry } from '../../components/ui/ErrorRetry';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { SearchBar } from '../../components/ui/SearchBar';
import { ResultsFilter } from '../../components/ui/ResultsFilter';
import { spacing, borderRadius } from '../../theme/spacing';
import { fontSize, buttonLineHeight } from '../../theme/typography';
import { examApi } from '../../services/api/exam.api';
import { appDateLocale } from '../../utils/dateLocale';
import type { ResultsFilterValue } from '../../utils/resultsFilter';
import type { ExamsStackParamList } from '../../types/navigation.types';
import type { ExamStudentResult } from '../../types/exam.types';

type Props = NativeStackScreenProps<ExamsStackParamList, 'ExamStudentsResults'>;

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 400;

export default function ExamStudentsResultsScreen({ navigation, route }: Props) {
  const { examId, examName, passMark } = route.params;
  const { theme } = useTheme();
  const { t, isRTL } = useRTL();
  const [items, setItems] = useState<ExamStudentResult[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState<ResultsFilterValue>({});
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef(0);
  const shownQuery = useRef<string | null>(null);

  const load = useCallback(
    async (pageNum: number, mode: 'initial' | 'more' | 'refresh' = 'initial') => {
      const id = ++requestId.current;
      const query = JSON.stringify({ filter, term });
      setError(null);
      if (mode === 'initial') {
        setLoading(true);
        if (query !== shownQuery.current) setItems([]);
      }
      if (mode === 'more') setLoadingMore(true);
      try {
        const res = await examApi.getAllStudentsResults(examId, {
          ...filter,
          search: term,
          page: pageNum,
          size: PAGE_SIZE,
        });
        if (id !== requestId.current) return;
        shownQuery.current = query;
        setItems(prev => (pageNum === 1 ? res.items : [...prev, ...res.items]));
        setTotalCount(res.totalCount);
        setPage(pageNum);
      } catch (err: any) {
        if (id !== requestId.current) return;
        setError(err?.userMessage || t('exams.failedToLoadResults'));
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [examId, filter, term, t]
  );

  useEffect(() => {
    load(1);
  }, [load]);

  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);

  const onSearch = (text: string) => {
    setSearch(text);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setTerm(text.trim()), SEARCH_DEBOUNCE_MS);
  };

  const onEndReached = () => {
    if (loading || loadingMore || refreshing || items.length >= totalCount) return;
    load(page + 1, 'more');
  };

  const statusMeta = (item: ExamStudentResult) => {
    if (item.hasPendingReview) return { label: t('examResults.pending'), color: theme.colors.info };
    const passed =
      passMark != null && passMark > 0 && passMark <= item.maxPossibleScore
        ? item.totalScore >= passMark
        : item.percentage >= 50;
    return passed
      ? { label: t('examResults.passed'), color: theme.colors.success }
      : { label: t('examResults.failed'), color: theme.colors.danger };
  };

  const renderCard = ({ item }: { item: ExamStudentResult }) => {
    const status = statusMeta(item);
    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: theme.colors.card }]}
        onPress={() => navigation.navigate('ExamResult', { examId, studentId: item.studentId })}
        activeOpacity={0.7}
      >
        <Avatar name={item.studentName} size="medium" />
        <View style={styles.info}>
          <View style={styles.topRow}>
            <Text style={[styles.name, { color: theme.colors.text }]} numberOfLines={1}>{item.studentName}</Text>
            <View style={[styles.pill, { backgroundColor: status.color + '1A' }]}>
              <Text style={[styles.pillText, { color: status.color }]}>{status.label}</Text>
            </View>
          </View>
          <View style={styles.metaRow}>
            <Text style={[styles.metaText, { color: theme.colors.text }]}>
              {`${item.totalScore} / ${item.maxPossibleScore}`}
            </Text>
            <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>·</Text>
            <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>{`${Math.round(item.percentage)}%`}</Text>
            {item.submissionDate ? (
              <>
                <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>·</Text>
                <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>
                  {new Date(item.submissionDate).toLocaleDateString(appDateLocale())}
                </Text>
              </>
            ) : null}
          </View>
        </View>
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={theme.colors.textMuted} />
      </TouchableOpacity>
    );
  };

  const filtered = !!term || !!filter.groupId || !!filter.subGroupId || !!filter.from || !!filter.to;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['bottom', 'left', 'right']}>
      <ScreenHeader title={examName || t('examResults.title')} onBack={() => navigation.goBack()} />
      <View style={styles.toolbar}>
        <SearchBar value={search} onChangeText={onSearch} placeholder={t('resultsFilter.searchStudent')} />
        <ResultsFilter onChange={setFilter} />
        {!loading && totalCount > 0 ? (
          <Text style={[styles.summary, { color: theme.colors.textMuted }]}>
            {t('examResults.count', { count: totalCount })}
          </Text>
        ) : null}
        {error && items.length > 0 ? <ErrorBanner message={error} style={styles.banner} /> : null}
      </View>
      {loading && items.length === 0 ? (
        <Spinner />
      ) : error && items.length === 0 ? (
        <ErrorRetry message={error} onRetry={() => load(1)} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={item => String(item.studentId)}
          renderItem={renderCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          ListFooterComponent={loadingMore ? <Spinner size="small" /> : null}
          ListEmptyComponent={
            <EmptyState
              icon={<Ionicons name="ribbon-outline" size={48} color={theme.colors.textMuted} />}
              title={t('examResults.empty')}
              description={filtered ? t('common.noResults') : t('examResults.emptyHint')}
            />
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load(1, 'refresh');
              }}
              tintColor={theme.colors.primary}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  toolbar: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  banner: { marginBottom: 0 },
  summary: { fontSize: fontSize.sm, fontFamily: 'Cairo_500Medium', textAlign: 'left' },
  listContent: { padding: spacing.lg, gap: spacing.sm, paddingBottom: 40 },
  card: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, padding: spacing.md, gap: spacing.sm },
  info: { flex: 1, gap: 3 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1, fontSize: fontSize.sm, fontFamily: 'Cairo_600SemiBold', textAlign: 'left' },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: borderRadius.full },
  pillText: { fontSize: 14, fontFamily: 'Cairo_600SemiBold', textAlign: 'left', lineHeight: buttonLineHeight(14), includeFontPadding: false },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  metaText: { fontSize: 14, fontFamily: 'Cairo_500Medium', textAlign: 'left' },
});
