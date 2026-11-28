import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../ui/Avatar';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { spacing, borderRadius } from '../../theme/spacing';
import { fontFamily, fontSize } from '../../theme/typography';
import { storiesApi } from '../../services/api/stories.api';
import { getFullImageUrl } from '../../utils/imageUrl';
import { getTimeAgo } from '../../utils/timeAgo';
import { StoryReaction, type StoryViewer } from '../../types/story.types';

const PAGE_SIZE = 50;

interface StoryViewersSheetProps {
  storyId: number;
  initialCount: number;
  onClose: () => void;
}

export function StoryViewersSheet({ storyId, initialCount, onClose }: StoryViewersSheetProps) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const insets = useSafeAreaInsets();
  const [viewers, setViewers] = useState<StoryViewer[]>([]);
  const [total, setTotal] = useState(initialCount);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    storiesApi
      .getViewers(storyId, page, PAGE_SIZE)
      .then((result) => {
        if (!active) return;
        setViewers((current) => (page === 1 ? result.items : [...current, ...result.items]));
        setTotal(result.totalCount);
      })
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [storyId, page]);

  const loadMore = () => {
    if (!loading && !failed && viewers.length < total) setPage((current) => current + 1);
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        sheet: {
          position: 'absolute',
          start: 0,
          end: 0,
          bottom: 0,
          height: '60%',
          backgroundColor: theme.colors.card,
          borderTopLeftRadius: borderRadius['2xl'],
          borderTopRightRadius: borderRadius['2xl'],
          paddingBottom: insets.bottom,
        },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.md,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.divider,
        },
        title: { flex: 1, fontFamily: fontFamily.semibold, fontSize: fontSize.base, color: theme.colors.text, textAlign: 'left' },
        row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.sm },
        badge: {
          position: 'absolute',
          bottom: -2,
          end: -2,
          width: 20,
          height: 20,
          borderRadius: 10,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 2,
          borderColor: theme.colors.card,
        },
        text: { flex: 1 },
        name: { fontFamily: fontFamily.semibold, fontSize: fontSize.sm, color: theme.colors.text, textAlign: 'left' },
        time: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: theme.colors.textMuted, textAlign: 'left' },
        footer: { padding: spacing.xl },
        message: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: theme.colors.textMuted, textAlign: 'center', padding: spacing['2xl'] },
      }),
    [theme, insets.bottom],
  );

  const renderViewer = ({ item }: { item: StoryViewer }) => {
    const photo = getFullImageUrl(item.photo);
    return (
      <View style={styles.row}>
        <View>
          <Avatar source={photo ? { uri: photo } : undefined} name={item.name} dimension={44} />
          {item.reaction ? (
            <View style={[styles.badge, { backgroundColor: item.reaction === StoryReaction.Love ? theme.colors.danger : theme.colors.primary }]}>
              <Ionicons name={item.reaction === StoryReaction.Love ? 'heart' : 'thumbs-up'} size={10} color="#fff" />
            </View>
          ) : null}
        </View>
        <View style={styles.text}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.time}>{getTimeAgo(new Date(item.viewedAt), t)}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Ionicons name="eye-outline" size={20} color={theme.colors.text} />
        <Text style={styles.title}>{t('stories.views', { count: total })}</Text>
        <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('stories.close')}>
          <Ionicons name="close" size={24} color={theme.colors.text} />
        </TouchableOpacity>
      </View>
      <FlatList
        data={viewers}
        keyExtractor={(item) => item.userId}
        renderItem={renderViewer}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          loading ? null : <Text style={styles.message}>{failed ? t('stories.viewersFailed') : t('stories.noViews')}</Text>
        }
        ListFooterComponent={loading ? <ActivityIndicator style={styles.footer} color={theme.colors.primary} /> : null}
      />
    </View>
  );
}
