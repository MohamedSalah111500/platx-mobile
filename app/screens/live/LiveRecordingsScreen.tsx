import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { WebView } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { SearchBar } from '../../components/ui/SearchBar';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorRetry } from '../../components/ui/ErrorRetry';
import { Button } from '../../components/ui/Button';
import { PlayCircle } from '../../components/ui/PlayCircle';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuth } from '../../hooks/useAuth';
import { useRTL } from '../../i18n/RTLProvider';
import { spacing, borderRadius } from '../../theme/spacing';
import { fontFamily, fontSize } from '../../theme/typography';
import { appDateLocale, parseServerDate } from '../../utils/dateLocale';
import { liveRecordingsApi } from '../../services/api/liveRecordings.api';
import type { LiveRecording, LiveRecordingSummary } from '../../types/live.types';
import type { ProfileStackParamList } from '../../types/navigation.types';

type Props = NativeStackScreenProps<ProfileStackParamList, 'LiveRecordings'>;

const PAGE_SIZE = 12;
const SEARCH_DELAY_MS = 400;
const EXPIRY_WARNING_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

interface RecordingCard extends LiveRecording {
  durationLabel: string;
  dateLabel: string;
  sizeLabel: string;
  daysLeft: number;
  expiresSoon: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

const formatDuration = (seconds: number) => {
  const hours = Math.floor(seconds / 3600);
  const rest = `${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  return hours ? `${hours}:${rest}` : rest;
};

const playerHtml = (url: string) =>
  `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><style>*{margin:0;padding:0}html,body{width:100%;height:100%;background:#000}video{position:absolute;inset:0;width:100%;height:100%}</style></head><body><video src="${url.replace(/"/g, '&quot;')}" controls autoplay playsinline onerror="window.ReactNativeWebView.postMessage('error')"></video></body></html>`;

const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'live';

export default function LiveRecordingsScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { canModule } = useAuth();
  const { t } = useRTL();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const columns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const canDelete = canModule('Live', 'delete');

  const [items, setItems] = useState<RecordingCard[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState<LiveRecordingSummary | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ id: number; progress?: number } | null>(null);
  const [playing, setPlaying] = useState<{ name: string; url: string } | null>(null);
  const searchRef = useRef('');
  const loadedOnce = useRef(false);
  const requestRef = useRef(0);
  const mountedRef = useRef(true);
  const downloadRef = useRef<FileSystem.DownloadResumable | null>(null);
  const fileRef = useRef<string | null>(null);

  const discardFile = useCallback(() => {
    const file = fileRef.current;
    fileRef.current = null;
    if (file) void FileSystem.deleteAsync(file, { idempotent: true }).catch(() => undefined);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void downloadRef.current?.cancelAsync().catch(() => undefined);
      downloadRef.current = null;
      discardFile();
    };
  }, [discardFile]);

  const formatSize = useCallback(
    (bytes: number) => {
      const mb = bytes / (1024 * 1024);
      return mb >= 1024
        ? t('liveRecordings.sizeGb', { value: (mb / 1024).toFixed(2) })
        : t('liveRecordings.sizeMb', { value: mb.toFixed(mb >= 10 ? 0 : 1) });
    },
    [t],
  );

  const toCard = useCallback(
    (item: LiveRecording, now: number): RecordingCard => {
      const daysLeft = Math.max(0, Math.ceil((parseServerDate(item.expiresAt).getTime() - now) / DAY_MS));
      return {
        ...item,
        durationLabel: formatDuration(item.durationSeconds),
        dateLabel: parseServerDate(item.creationTime).toLocaleDateString(appDateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }),
        sizeLabel: formatSize(item.sizeBytes),
        daysLeft,
        expiresSoon: daysLeft <= EXPIRY_WARNING_DAYS,
      };
    },
    [formatSize],
  );

  const load = useCallback(
    async (pageNum: number, mode: 'initial' | 'more' | 'refresh' | 'silent') => {
      const requestId = ++requestRef.current;
      if (mode === 'initial') setLoading(true);
      if (mode === 'more') setLoadingMore(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        setError(null);
        const [result, totals] = await Promise.all([
          liveRecordingsApi.list(pageNum, PAGE_SIZE, searchRef.current),
          pageNum === 1 ? liveRecordingsApi.summary().catch(() => null) : Promise.resolve(undefined),
        ]);
        if (requestId !== requestRef.current) return;
        const now = Date.now();
        const cards = result.items.map((item) => toCard(item, now));
        setItems((prev) => (pageNum === 1 ? cards : [...prev, ...cards]));
        setTotalCount(result.totalCount);
        setPage(pageNum);
        if (totals !== undefined) setSummary(totals);
        loadedOnce.current = true;
      } catch (err: any) {
        if (requestId === requestRef.current && pageNum === 1) setError(err?.userMessage || t('liveRecordings.loadFailed'));
      } finally {
        if (requestId === requestRef.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [t, toCard],
  );

  useFocusEffect(
    useCallback(() => {
      void load(1, loadedOnce.current ? 'silent' : 'initial');
    }, [load]),
  );

  useEffect(() => {
    if (!loadedOnce.current) return;
    const timer = setTimeout(() => {
      searchRef.current = search;
      void load(1, 'initial');
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search, load]);

  const play = async (item: RecordingCard) => {
    if (busy) return;
    setBusy({ id: item.id });
    try {
      const { url } = await liveRecordingsApi.access(item.id, false);
      setPlaying({ name: item.liveName, url });
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.userMessage || t('liveRecordings.openFailed'));
    } finally {
      setBusy(null);
    }
  };

  const download = async (item: RecordingCard) => {
    if (busy) return;
    setBusy({ id: item.id, progress: 0 });
    discardFile();
    try {
      const { url } = await liveRecordingsApi.access(item.id, true);
      if (!mountedRef.current) return;
      const extension = /\.webm(\?|$)/i.test(url) ? 'webm' : 'mp4';
      const target = `${FileSystem.cacheDirectory}${safeFileName(`${item.liveName} ${item.dateLabel}`)}.${extension}`;
      await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => undefined);
      fileRef.current = target;
      const task = FileSystem.createDownloadResumable(url, target, {}, ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
        if (totalBytesExpectedToWrite > 0 && mountedRef.current) setBusy({ id: item.id, progress: totalBytesWritten / totalBytesExpectedToWrite });
      });
      downloadRef.current = task;
      const result = await task.downloadAsync();
      downloadRef.current = null;
      if (!mountedRef.current) return;
      if (!result || result.status < 200 || result.status >= 300) throw new Error(`HTTP ${result?.status}`);
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(t('common.error'), t('liveRecordings.shareUnavailable'));
        return;
      }
      if (!mountedRef.current) return;
      await Sharing.shareAsync(result.uri, { mimeType: `video/${extension}`, dialogTitle: item.liveName });
    } catch (err: any) {
      downloadRef.current = null;
      if (mountedRef.current) Alert.alert(t('common.error'), err?.userMessage || t('liveRecordings.downloadFailed'));
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  };

  const playerFailed = () => {
    setPlaying(null);
    Alert.alert(t('common.error'), t('liveRecordings.openFailed'));
  };

  const remove = (item: RecordingCard) => {
    Alert.alert(t('liveRecordings.deleteTitle'), t('liveRecordings.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          setBusy({ id: item.id });
          try {
            await liveRecordingsApi.remove(item.id);
            await load(1, 'silent');
          } catch (err: any) {
            Alert.alert(t('common.error'), err?.userMessage || t('liveRecordings.deleteFailed'));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  };

  const styles = useMemo(() => createStyles(theme), [theme]);
  const covers = [theme.colors.info, theme.colors.success, theme.colors.warning];

  const header = (
    <View style={styles.intro}>
      {(['ruleRetention', 'ruleDownload', 'ruleStorage'] as const).map((key, index) => (
        <View key={key} style={styles.rule}>
          <Ionicons name={(['time-outline', 'download-outline', 'server-outline'] as const)[index]} size={18} color={theme.colors.primary} />
          <Text style={styles.ruleText}>{t(`liveRecordings.${key}`)}</Text>
        </View>
      ))}
      {summary ? (
        <View style={styles.summary}>
          <View style={styles.summaryIcon}>
            <Ionicons name="server-outline" size={20} color={theme.colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.muted}>{t('liveRecordings.totalSize')}</Text>
            <Text style={styles.summaryValue}>
              {formatSize(summary.totalBytes)} · {t('liveRecordings.count', { count: summary.count })}
            </Text>
          </View>
        </View>
      ) : null}
      <SearchBar value={search} onChangeText={setSearch} placeholder={t('liveRecordings.search')} />
    </View>
  );

  const renderItem = ({ item }: { item: RecordingCard }) => {
    const isBusy = busy?.id === item.id;
    const progress = isBusy && busy?.progress !== undefined ? Math.round(busy.progress * 100) : null;
    return (
      <View style={[styles.cell, { width: `${100 / columns}%` }]}>
        <View style={styles.card}>
          <TouchableOpacity
            style={[styles.thumb, { backgroundColor: covers[item.id % covers.length] + '26' }]}
            activeOpacity={0.85}
            onPress={() => play(item)}
            accessibilityRole="button"
            accessibilityLabel={t('liveRecordings.play')}
          >
            <PlayCircle tone="light" size={28} style={styles.playBadge} />
            <Ionicons name="radio-outline" size={22} color={covers[item.id % covers.length]} />
            <Text style={styles.coverTitle} numberOfLines={2}>{item.liveName}</Text>
            <Text style={styles.coverDate} numberOfLines={1}>{item.dateLabel}</Text>
            <View style={styles.duration}>
              <Text style={styles.durationText}>{item.durationLabel}</Text>
            </View>
          </TouchableOpacity>
          <View style={styles.body}>
            <View style={styles.metaRow}>
              <Text style={styles.muted} numberOfLines={1}>{item.sizeLabel}</Text>
              <Text style={[styles.muted, item.expiresSoon && { color: theme.colors.danger }]} numberOfLines={1}>
                {t('liveRecordings.daysLeft', { days: item.daysLeft })}
              </Text>
            </View>
            <View style={styles.actions}>
              <Button
                title={progress !== null ? `${progress}%` : t('liveRecordings.download')}
                onPress={() => download(item)}
                loading={isBusy && progress === null}
                disabled={!!busy && !isBusy}
                size="small"
                variant="primary"
                icon={<Ionicons name="download-outline" size={16} color="#fff" />}
                style={styles.flex}
              />
              {canDelete ? (
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => remove(item)}
                  disabled={!!busy}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.delete')}
                >
                  <Ionicons name="trash-outline" size={18} color={theme.colors.danger} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={t('liveRecordings.title')} onBack={() => navigation.goBack()} />
      {!loadedOnce.current && loading ? (
        <Spinner fullScreen />
      ) : !loadedOnce.current && error ? (
        <ErrorRetry message={error} onRetry={() => load(1, 'initial')} />
      ) : (
        <FlatList
          key={`grid-${columns}`}
          data={loading || error ? [] : items}
          numColumns={columns}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListHeaderComponent={header}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing['3xl'] }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(1, 'refresh')} tintColor={theme.colors.primary} />}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (!loading && !loadingMore && items.length < totalCount) void load(page + 1, 'more');
          }}
          ListFooterComponent={loadingMore ? <Spinner size="small" /> : null}
          ListEmptyComponent={
            loading ? (
              <Spinner />
            ) : error ? (
              <ErrorRetry message={error} onRetry={() => load(1, 'initial')} />
            ) : (
              <EmptyState
                icon="videocam-outline"
                title={search.trim() ? t('common.noResults') : t('liveRecordings.emptyTitle')}
                description={search.trim() ? undefined : t('liveRecordings.empty')}
              />
            )
          }
          removeClippedSubviews
          initialNumToRender={PAGE_SIZE}
          windowSize={7}
        />
      )}

      <Modal visible={!!playing} animationType="slide" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setPlaying(null)}>
        <View style={[styles.player, { paddingTop: insets.top }]}>
          <View style={styles.playerBar}>
            <Text style={styles.playerTitle} numberOfLines={1}>{playing?.name}</Text>
            <TouchableOpacity onPress={() => setPlaying(null)} accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={12}>
              <Ionicons name="close" size={26} color="#fff" />
            </TouchableOpacity>
          </View>
          {playing ? (
            <WebView
              source={{ html: playerHtml(playing.url) }}
              style={styles.flex}
              originWhitelist={['*']}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              javaScriptEnabled
              onMessage={(event) => {
                if (event.nativeEvent.data === 'error') playerFailed();
              }}
              onError={playerFailed}
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (theme: ReturnType<typeof useTheme>['theme']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    flex: { flex: 1 },
    list: { paddingHorizontal: spacing.md },
    intro: { paddingHorizontal: spacing.sm, paddingBottom: spacing.lg, gap: spacing.md },
    rule: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    ruleText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: theme.colors.textSecondary, textAlign: 'left' },
    summary: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    summaryIcon: {
      width: 40,
      height: 40,
      borderRadius: borderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.primaryLight,
    },
    summaryValue: { fontFamily: fontFamily.bold, fontSize: fontSize.base, color: theme.colors.text, textAlign: 'left' },
    muted: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: theme.colors.textSecondary, textAlign: 'left' },
    cell: { padding: spacing.sm },
    card: {
      flex: 1,
      borderRadius: borderRadius.lg,
      overflow: 'hidden',
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    thumb: { aspectRatio: 16 / 10, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: spacing.md },
    playBadge: { position: 'absolute', top: spacing.sm, start: spacing.sm },
    coverTitle: { fontFamily: fontFamily.bold, fontSize: fontSize.sm, color: theme.colors.text, textAlign: 'center' },
    coverDate: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: theme.colors.textSecondary },
    metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    duration: {
      position: 'absolute',
      bottom: spacing.sm,
      end: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: borderRadius.sm,
      backgroundColor: 'rgba(0,0,0,0.75)',
    },
    durationText: { fontFamily: fontFamily.semibold, fontSize: fontSize.sm, color: '#fff' },
    body: { flex: 1, padding: spacing.md, gap: spacing.sm },
    actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 'auto' },
    deleteButton: {
      width: 40,
      height: 40,
      borderRadius: borderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.background,
    },
    player: { flex: 1, backgroundColor: '#000' },
    playerBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
    playerTitle: { flex: 1, fontFamily: fontFamily.bold, fontSize: fontSize.base, color: '#fff', textAlign: 'left' },
  });
