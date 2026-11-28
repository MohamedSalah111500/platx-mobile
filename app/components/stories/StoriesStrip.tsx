import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Image, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar } from '../ui/Avatar';
import { ActionSheet, type SheetAction } from '../ui/ActionSheet';
import { StoryViewer } from './StoryViewer';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { useAuth } from '../../hooks/useAuth';
import { spacing, borderRadius } from '../../theme/spacing';
import { fontFamily, fontSize } from '../../theme/typography';
import { STORY_LINKS_FRESH_MS, storiesOwner, useStoriesStore } from '../../store/stories.store';
import { getFullImageUrl } from '../../utils/imageUrl';
import { StoryMediaType, StoryPosters, type StoryAuthor } from '../../types/story.types';

const CARD_WIDTH = 104;
const CARD_HEIGHT = 156;
const MAX_TIMER_MS = 2_147_000_000;
const EXPIRY_GRACE_MS = 500;

const POSTER_OPTIONS = [
  { value: StoryPosters.Owner, label: 'stories.postersOwner' },
  { value: StoryPosters.OwnerAndStaff, label: 'stories.postersStaff' },
  { value: StoryPosters.Everyone, label: 'stories.postersEveryone' },
] as const;

interface StoriesStripProps {
  refreshKey: number;
  onCreate: () => void;
}

const coverOf = (author: StoryAuthor) => author.stories.find((story) => !story.seen) ?? author.stories[author.stories.length - 1];

export function StoriesStrip({ refreshKey, onCreate }: StoriesStripProps) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const { user, domain, isAdmin } = useAuth();
  const owner = user ? storiesOwner(user.userId, domain) : null;
  const feed = useStoriesStore((state) => (state.owner === owner ? state.feed : null));
  const [viewer, setViewer] = useState<{ authors: StoryAuthor[]; index: number } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const refresh = useCallback(() => {
    if (owner) useStoriesStore.getState().load(owner);
  }, [owner]);

  useFocusEffect(refresh);

  useEffect(() => {
    if (refreshKey > 0) refresh();
  }, [refreshKey, refresh]);

  useEffect(() => {
    if (!feed || viewer) return;
    const soonest = Math.min(...feed.authors.flatMap((a) => a.stories.map((s) => new Date(s.expiresAt).getTime())));
    if (!Number.isFinite(soonest)) return;
    const delay = Math.min(Math.max(soonest - Date.now(), 0) + EXPIRY_GRACE_MS, MAX_TIMER_MS);
    const timer = setTimeout(() => useStoriesStore.getState().prune(), delay);
    return () => clearTimeout(timer);
  }, [feed, viewer]);

  const open = async (userId: string) => {
    if (!owner) return;
    const store = useStoriesStore.getState();
    if (Date.now() - store.loadedAt > STORY_LINKS_FRESH_MS) await store.load(owner);
    else store.prune();
    const authors = useStoriesStore.getState().feed?.authors ?? [];
    const index = authors.findIndex((author) => author.userId === userId);
    if (index >= 0) setViewer({ authors, index });
  };

  const closeViewer = useCallback(() => {
    setViewer(null);
    useStoriesStore.getState().sort();
  }, []);

  const choosePosters = async (posters: StoryPosters) => {
    try {
      await useStoriesStore.getState().setPosters(posters);
    } catch (error: any) {
      Alert.alert(t('common.error'), error?.userMessage || t('stories.settingsFailed'));
    }
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        row: { paddingHorizontal: spacing.xl, gap: spacing.sm, paddingTop: spacing.lg },
        card: {
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          borderRadius: borderRadius.lg,
          overflow: 'hidden',
          backgroundColor: theme.colors.card,
        },
        createButton: { flex: 1 },
        createFoot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: spacing.xs, paddingBottom: spacing.sm },
        plus: {
          position: 'absolute',
          top: -16,
          alignSelf: 'center',
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: theme.colors.primary,
          borderWidth: 3,
          borderColor: theme.colors.card,
          alignItems: 'center',
          justifyContent: 'center',
        },
        createLabel: { fontFamily: fontFamily.semibold, fontSize: fontSize.sm, lineHeight: 20, color: theme.colors.text, textAlign: 'center' },
        settings: {
          position: 'absolute',
          top: spacing.xs,
          end: spacing.xs,
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: theme.colors.card,
          alignItems: 'center',
          justifyContent: 'center',
        },
        authorCard: { backgroundColor: '#111' },
        cover: { ...StyleSheet.absoluteFill },
        videoCover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
        shade: { ...StyleSheet.absoluteFill },
        ring: { position: 'absolute', top: spacing.sm, start: spacing.sm },
        name: {
          position: 'absolute',
          start: spacing.sm,
          end: spacing.sm,
          bottom: spacing.sm,
          fontFamily: fontFamily.semibold,
          fontSize: fontSize.sm,
          lineHeight: 20,
          color: '#fff',
          textAlign: 'left',
        },
      }),
    [theme],
  );

  if (!feed || (!feed.canPost && feed.authors.length === 0)) return null;

  const settingsActions: SheetAction[] = POSTER_OPTIONS.map((option) => ({
    key: String(option.value),
    label: t(option.label),
    icon: feed.posters === option.value ? 'radio-button-on' : 'radio-button-off',
    onPress: () => choosePosters(option.value),
  }));

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {feed.canPost ? (
          <View style={styles.card}>
            <TouchableOpacity style={styles.createButton} activeOpacity={0.85} onPress={onCreate} accessibilityRole="button" accessibilityLabel={t('stories.create')}>
              <Avatar self dimension={CARD_WIDTH} radius={0} name={`${user?.firstName ?? ''} ${user?.lastName ?? ''}`} />
              <View style={styles.createFoot}>
                <View style={styles.plus}>
                  <Ionicons name="add" size={20} color={theme.colors.onPrimary} />
                </View>
                <Text style={styles.createLabel} numberOfLines={2}>{t('stories.create')}</Text>
              </View>
            </TouchableOpacity>
            {isAdmin ? (
              <TouchableOpacity
                style={styles.settings}
                onPress={() => setSettingsOpen(true)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('stories.settings')}
              >
                <Ionicons name="settings-outline" size={18} color={theme.colors.text} />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {feed.authors.map((author) => {
          const cover = coverOf(author);
          const photo = getFullImageUrl(author.photo);
          return (
            <TouchableOpacity
              key={author.userId}
              style={[styles.card, styles.authorCard]}
              activeOpacity={0.85}
              onPress={() => open(author.userId)}
              accessibilityRole="button"
              accessibilityLabel={author.isMe ? t('stories.yourStory') : author.name}
            >
              {cover.mediaType === StoryMediaType.Image ? (
                <Image
                  source={{ uri: cover.mediaUrl }}
                  style={styles.cover}
                  resizeMode="cover"
                  resizeMethod={Platform.OS === 'android' ? 'resize' : undefined}
                />
              ) : (
                <View style={styles.videoCover}>
                  <Ionicons name="play-circle" size={40} color="rgba(255,255,255,0.85)" />
                </View>
              )}
              <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent', 'rgba(0,0,0,0.7)']} style={styles.shade} />
              <View style={styles.ring}>
                <Avatar
                  source={photo ? { uri: photo } : undefined}
                  name={author.name}
                  dimension={32}
                  ring={author.allSeen && !author.isMe ? 'seen' : 'new'}
                />
              </View>
              <Text style={styles.name} numberOfLines={2}>{author.isMe ? t('stories.yourStory') : author.name}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {isAdmin ? (
        <ActionSheet visible={settingsOpen} title={t('stories.whoCanPost')} actions={settingsActions} onClose={() => setSettingsOpen(false)} />
      ) : null}

      {viewer ? (
        <StoryViewer authors={viewer.authors} startIndex={viewer.index} canModerate={isAdmin} onClose={closeViewer} />
      ) : null}
    </>
  );
}
