import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorRetry } from '../../components/ui/ErrorRetry';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { SearchBar } from '../../components/ui/SearchBar';
import { ResultsFilter } from '../../components/ui/ResultsFilter';
import type { ResultsFilterValue } from '../../utils/resultsFilter';
import { spacing } from '../../theme/spacing';
import { fontSize, buttonLineHeight } from '../../theme/typography';
import { homeworkApi } from '../../services/api/homework.api';
import type { HomeworkStackParamList } from '../../types/navigation.types';
import {
  HomeworkSubmissionStatus,
  type HomeworkSubmissionListItem,
} from '../../types/homework.types';

import { appDateLocale } from '../../utils/dateLocale';
type Props = NativeStackScreenProps<HomeworkStackParamList, 'HomeworkSubmissions'>;

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 400;

export default function HomeworkSubmissionsScreen({ navigation, route }: Props) {
  const { homeworkId, homeworkName } = route.params;
  const { theme } = useTheme();
  const { t, isRTL } = useRTL();
  const [items, setItems] = useState<HomeworkSubmissionListItem[]>([]);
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
        const res = await homeworkApi.getSubmissionsForReview(homeworkId, {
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
        setError(err?.userMessage || t('homework.failedToLoad'));
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [homeworkId, filter, term, t]
  );

  useFocusEffect(
    useCallback(() => {
      load(1);
    }, [load])
  );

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

  const statusMeta = (status: HomeworkSubmissionStatus, grade?: number | null) => {
    switch (status) {
      case HomeworkSubmissionStatus.Graded:
        return { label: grade != null ? `${t('homework.graded')} · ${grade}` : t('homework.graded'), color: theme.colors.success };
      case HomeworkSubmissionStatus.Submitted:
        return { label: t('homework.submitted'), color: theme.colors.info };
      default:
        return { label: t('homework.draft'), color: theme.colors.warning };
    }
  };

  const renderCard = ({ item }: { item: HomeworkSubmissionListItem }) => {
    const sm = statusMeta(item.status, item.finalGrade);
    const initials = (item.studentName || '?').trim().slice(0, 1).toUpperCase();
    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: theme.colors.card }]}
        onPress={() => navigation.navigate('HomeworkReview', { submissionId: item.submissionId, studentName: item.studentName })}
        activeOpacity={0.7}
      >
        <View style={[styles.avatar, { backgroundColor: theme.colors.primary + '15' }]}>
          <Text style={[styles.avatarText, { color: theme.colors.primary }]}>{initials}</Text>
        </View>
        <View style={styles.info}>
          <Text style={[styles.name, { color: theme.colors.text }]} numberOfLines={1}>{item.studentName}</Text>
          <View style={styles.metaRow}>
            <Text style={[styles.metaText, { color: sm.color }]}>{sm.label}</Text>
            {item.submittedAt && (
              <>
                <Text style={[styles.dot, { color: theme.colors.textMuted }]}>·</Text>
                <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>
                  {new Date(item.submittedAt).toLocaleDateString(appDateLocale())}
                </Text>
              </>
            )}
            {item.hasAiSuggestion && (
              <>
                <Text style={[styles.dot, { color: theme.colors.textMuted }]}>·</Text>
                <View style={styles.aiChip}>
                  <Ionicons name="sparkles" size={14} color={theme.colors.primary} />
                  <Text style={[styles.aiChipText, { color: theme.colors.primary }]}>{t('homework.aiSuggested')}</Text>
                </View>
              </>
            )}
          </View>
        </View>
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={theme.colors.textMuted} />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['bottom', 'left', 'right']}>
      <ScreenHeader title={homeworkName || t('homework.submissions')} onBack={() => navigation.goBack()} />
      <View style={styles.toolbar}>
        <SearchBar value={search} onChangeText={onSearch} placeholder={t('resultsFilter.searchStudent')} />
        <ResultsFilter onChange={setFilter} />
        {error && items.length > 0 ? <ErrorBanner message={error} style={styles.banner} /> : null}
      </View>
      {loading && items.length === 0 ? (
        <Spinner />
      ) : error && items.length === 0 ? (
        <ErrorRetry message={error} onRetry={() => load(1)} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={item => String(item.submissionId)}
          renderItem={renderCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          ListFooterComponent={loadingMore ? <Spinner size="small" /> : null}
          ListEmptyComponent={
            <EmptyState
              icon={<Ionicons name="people-outline" size={48} color={theme.colors.textMuted} />}
              title={t('homework.noSubmissions')}
              description={term || filter.groupId || filter.subGroupId || filter.from || filter.to ? t('common.noResults') : t('homework.noSubmissionsMessage')}
            />
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(1, 'refresh'); }} tintColor={theme.colors.primary} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  toolbar: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  banner: { marginBottom: 0 },
  listContent: { padding: spacing.lg, gap: spacing.sm, paddingBottom: 40 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.sm,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { fontSize: fontSize.base, fontFamily: 'Cairo_700Bold', textAlign: 'left' },
  info: { flex: 1, gap: 3 },
  name: { fontSize: fontSize.sm, fontFamily: 'Cairo_600SemiBold', textAlign: 'left' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  metaText: { fontSize: 14, fontFamily: 'Cairo_500Medium', textAlign: 'left' },
  dot: { fontSize: 14, textAlign: 'left', lineHeight: buttonLineHeight(14), includeFontPadding: false },
  aiChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  aiChipText: { fontSize: 14, fontFamily: 'Cairo_600SemiBold', textAlign: 'left', lineHeight: buttonLineHeight(14), includeFontPadding: false },
});
