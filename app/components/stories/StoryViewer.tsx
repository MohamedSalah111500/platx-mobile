import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Easing,
  GestureResponderEvent,
  I18nManager,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../ui/Avatar';
import { StoryVideo, type StoryVideoEvent } from './StoryVideo';
import { StoryViewersSheet } from './StoryViewersSheet';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { spacing, borderRadius } from '../../theme/spacing';
import { fontFamily, fontSize } from '../../theme/typography';
import { storiesApi } from '../../services/api/stories.api';
import { isStoryExpired, useStoriesStore } from '../../store/stories.store';
import { getFullImageUrl } from '../../utils/imageUrl';
import { getTimeAgo } from '../../utils/timeAgo';
import {
  STORY_LIMITS,
  StoryAuthorRole,
  StoryMediaType,
  StoryReaction,
  type StoryAuthor,
} from '../../types/story.types';

const HOLD_MS = 180;
const MOVE_CANCELS_HOLD_PX = 10;
const SWIPE_CLOSE_PX = 90;
const VIDEO_LOAD_TIMEOUT_MS = 12_000;
const TAP_START_FRACTION = 0.3;

interface Cursor {
  authors: StoryAuthor[];
  author: number;
  story: number;
  round: number;
  done: boolean;
}

interface VideoClock {
  playing: boolean;
  time: number;
  duration: number;
}

interface StoryViewerProps {
  authors: StoryAuthor[];
  startIndex: number;
  canModerate: boolean;
  onClose: () => void;
}

const firstUnseen = (author: StoryAuthor) => Math.max(0, author.stories.findIndex((story) => !story.seen));

function openAt(cursor: Cursor, author: number, story?: number): Cursor {
  const target = cursor.authors[author];
  return { ...cursor, author, story: story ?? firstUnseen(target), round: cursor.round + 1 };
}

function advance(cursor: Cursor): Cursor {
  const author = cursor.authors[cursor.author];
  if (cursor.story < author.stories.length - 1) return { ...cursor, story: cursor.story + 1, round: cursor.round + 1 };
  if (cursor.author < cursor.authors.length - 1) return openAt(cursor, cursor.author + 1);
  return { ...cursor, done: true };
}

function goBack(cursor: Cursor): Cursor {
  if (cursor.story > 0) return { ...cursor, story: cursor.story - 1, round: cursor.round + 1 };
  if (cursor.author > 0) return openAt(cursor, cursor.author - 1, 0);
  return { ...cursor, round: cursor.round + 1 };
}

function withoutStory(cursor: Cursor, storyId: number): Cursor {
  const authors = cursor.authors
    .map((author) => {
      const stories = author.stories.filter((story) => story.id !== storyId);
      return stories.length === author.stories.length ? author : { ...author, stories, allSeen: stories.every((s) => s.seen) };
    });
  const current = authors[cursor.author];
  if (current && current.stories.length > 0) {
    return { ...cursor, authors, story: Math.min(cursor.story, current.stories.length - 1), round: cursor.round + 1 };
  }
  const remaining = authors.filter((author) => author.stories.length > 0);
  if (remaining.length === 0) return { ...cursor, authors: remaining, done: true };
  return openAt({ ...cursor, authors: remaining }, Math.min(cursor.author, remaining.length - 1));
}

function mapCurrentStory(cursor: Cursor, change: (story: StoryAuthor['stories'][number]) => StoryAuthor['stories'][number]): Cursor {
  const authors = cursor.authors.map((author, index) => {
    if (index !== cursor.author) return author;
    const stories = author.stories.map((story, i) => (i === cursor.story ? change(story) : story));
    return { ...author, stories, allSeen: stories.every((s) => s.seen) };
  });
  return { ...cursor, authors };
}

export function StoryViewer({ authors: initialAuthors, startIndex, canModerate, onClose }: StoryViewerProps) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [cursor, setCursor] = useState<Cursor>(() => {
    const index = Math.min(Math.max(startIndex, 0), Math.max(initialAuthors.length - 1, 0));
    const start: Cursor = { authors: initialAuthors, author: index, story: 0, round: 0, done: initialAuthors.length === 0 };
    return start.done ? start : openAt(start, index);
  });
  const [loading, setLoading] = useState(true);
  const [held, setHeld] = useState(false);
  const [pausedByUser, setPausedByUser] = useState(false);
  const [muted, setMuted] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [inBackground, setInBackground] = useState(false);
  const [videoClock, setVideoClock] = useState<VideoClock | null>(null);

  const progress = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const progressAt = useRef({ key: '', value: 0 });
  const touch = useRef<{ x: number; y: number; locationX: number } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heldRef = useRef(false);
  const frameWidth = Math.min(width, Math.round((height * 9) / 16));

  const author = cursor.done ? undefined : cursor.authors[cursor.author];
  const story = author?.stories[cursor.story];
  const storyKey = story ? `${story.id}:${cursor.round}` : '';
  const isVideo = story?.mediaType === StoryMediaType.Video;
  const halted = held || pausedByUser || viewersOpen || confirming || inBackground;

  const next = useCallback(() => setCursor(advance), []);
  const previous = useCallback(() => setCursor(goBack), []);

  useEffect(() => {
    if (cursor.done) onClose();
  }, [cursor.done, onClose]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setInBackground(state !== 'active'));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!story || !author) return;
    setLoading(true);
    setVideoClock(null);
    setViewersOpen(false);
    progress.setValue(0);
    if (isStoryExpired(story)) {
      useStoriesStore.getState().removeStory(story.id);
      setCursor((current) => withoutStory(current, story.id));
      return;
    }
    if (!author.isMe && !story.seen) {
      setCursor((current) => mapCurrentStory(current, (item) => ({ ...item, seen: true })));
      useStoriesStore.getState().markSeen(story.id);
      storiesApi.view(story.id).catch(() => undefined);
    }
  }, [storyKey]);

  useEffect(() => {
    if (!isVideo || !loading || halted) return;
    const timer = setTimeout(next, VIDEO_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isVideo, loading, halted, storyKey]);

  useEffect(() => {
    if (loading || !author) return;
    const upcoming = author.stories[cursor.story + 1] ?? cursor.authors[cursor.author + 1]?.stories[0];
    if (upcoming?.mediaType === StoryMediaType.Image) Image.prefetch(upcoming.mediaUrl).catch(() => undefined);
  }, [loading, storyKey]);

  useEffect(() => {
    if (!story) return;
    const running = !halted && (isVideo ? !!videoClock?.playing && videoClock.duration > 0 : !loading);
    if (!running) return;
    const imageMs = STORY_LIMITS.imageSeconds * 1000;
    const from = isVideo
      ? Math.min(videoClock!.time / videoClock!.duration, 1)
      : progressAt.current.key === storyKey ? progressAt.current.value : 0;
    const duration = isVideo ? (videoClock!.duration - videoClock!.time) * 1000 : (1 - from) * imageMs;
    progress.setValue(from);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: Math.max(0, duration),
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !isVideo) next();
    });
    const key = storyKey;
    const startedAt = Date.now();
    return () => {
      animation.stop();
      if (!isVideo) progressAt.current = { key, value: Math.min(1, from + (Date.now() - startedAt) / imageMs) };
    };
  }, [halted, loading, videoClock, storyKey]);

  const onVideoEvent = (event: StoryVideoEvent) => {
    switch (event.type) {
      case 'playing':
        setLoading(false);
        setVideoClock({ playing: true, time: event.time, duration: event.duration || story?.durationSeconds || STORY_LIMITS.videoSeconds });
        return;
      case 'pause':
      case 'waiting':
        setVideoClock((clock) => ({ playing: false, time: event.time, duration: event.duration || clock?.duration || 0 }));
        return;
      case 'muted':
        setMuted(true);
        return;
      case 'ended':
      case 'error':
        next();
    }
  };

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  const release = () => {
    heldRef.current = false;
    setHeld(false);
  };

  const onGrant = (event: GestureResponderEvent) => {
    const { pageX, pageY, locationX } = event.nativeEvent;
    touch.current = { x: pageX, y: pageY, locationX };
    clearHold();
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      heldRef.current = true;
      setHeld(true);
    }, HOLD_MS);
  };

  const onMove = (event: GestureResponderEvent) => {
    const start = touch.current;
    if (!start) return;
    const dx = event.nativeEvent.pageX - start.x;
    const dy = event.nativeEvent.pageY - start.y;
    if (Math.hypot(dx, dy) > MOVE_CANCELS_HOLD_PX) clearHold();
    dragY.setValue(Math.max(0, dy));
  };

  const onRelease = (event: GestureResponderEvent) => {
    const start = touch.current;
    touch.current = null;
    clearHold();
    const wasHeld = heldRef.current;
    release();
    if (!start) return;
    const dx = event.nativeEvent.pageX - start.x;
    const dy = event.nativeEvent.pageY - start.y;
    if (dy > SWIPE_CLOSE_PX) {
      onClose();
      return;
    }
    Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
    if (wasHeld || Math.abs(dx) > SWIPE_CLOSE_PX) return;
    const fromStart = I18nManager.isRTL ? frameWidth - start.locationX : start.locationX;
    if (fromStart < frameWidth * TAP_START_FRACTION) previous();
    else next();
  };

  const onTerminate = () => {
    touch.current = null;
    clearHold();
    release();
    Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
  };

  const react = (reaction: StoryReaction) => {
    if (!story) return;
    const previousReaction = story.myReaction;
    const value = previousReaction === reaction ? null : reaction;
    const storyId = story.id;
    setCursor((current) => mapCurrentStory(current, (item) => ({ ...item, myReaction: value })));
    useStoriesStore.getState().setReaction(storyId, value);
    storiesApi.react(storyId, value).catch(() => {
      useStoriesStore.getState().setReaction(storyId, previousReaction);
      setCursor((current) => ({
        ...current,
        authors: current.authors.map((a) => ({
          ...a,
          stories: a.stories.map((s) => (s.id === storyId ? { ...s, myReaction: previousReaction } : s)),
        })),
      }));
    });
  };

  const remove = async (storyId: number) => {
    try {
      await storiesApi.remove(storyId);
      useStoriesStore.getState().removeStory(storyId);
      setCursor((current) => withoutStory(current, storyId));
    } catch (error: any) {
      Alert.alert(t('common.error'), error?.userMessage || t('stories.deleteFailed'));
    } finally {
      setConfirming(false);
    }
  };

  const askDelete = () => {
    if (!story) return;
    const storyId = story.id;
    setConfirming(true);
    Alert.alert(
      t('stories.deleteTitle'),
      t('stories.deleteHint'),
      [
        { text: t('common.cancel'), style: 'cancel', onPress: () => setConfirming(false) },
        { text: t('stories.delete'), style: 'destructive', onPress: () => remove(storyId) },
      ],
      { cancelable: true, onDismiss: () => setConfirming(false) },
    );
  };

  const onRequestClose = () => {
    if (viewersOpen) setViewersOpen(false);
    else onClose();
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        backdrop: { flex: 1, backgroundColor: '#000', alignItems: 'center' },
        frame: { flex: 1, width: frameWidth, overflow: 'hidden', backgroundColor: '#000' },
        media: { ...StyleSheet.absoluteFill },
        center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
        stage: { ...StyleSheet.absoluteFill },
        top: { position: 'absolute', top: 0, start: 0, end: 0, paddingTop: insets.top + spacing.sm, paddingHorizontal: spacing.sm },
        bars: { flexDirection: 'row', gap: 4, marginBottom: spacing.sm },
        bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
        barFill: { ...StyleSheet.absoluteFill, backgroundColor: '#fff' },
        barLive: { transformOrigin: I18nManager.isRTL ? 'right' : 'left' },
        header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
        headerText: { flex: 1, alignItems: 'flex-start' },
        nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
        name: { flexShrink: 1, fontFamily: fontFamily.semibold, fontSize: fontSize.sm, color: '#fff', textAlign: 'left' },
        time: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: 'rgba(255,255,255,0.8)', textAlign: 'left' },
        iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
        bottom: { position: 'absolute', start: 0, end: 0, bottom: 0, padding: spacing.xl, paddingBottom: insets.bottom + spacing.xl, alignItems: 'center', gap: spacing.md },
        caption: {
          fontFamily: fontFamily.medium,
          fontSize: fontSize.base,
          lineHeight: 26,
          color: '#fff',
          textAlign: 'center',
          textShadowColor: 'rgba(0,0,0,0.6)',
          textShadowRadius: 6,
        },
        chip: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          borderRadius: borderRadius.full,
          backgroundColor: 'rgba(0,0,0,0.45)',
        },
        chipText: { fontFamily: fontFamily.semibold, fontSize: fontSize.sm, color: '#fff', textAlign: 'left' },
        reactions: { flexDirection: 'row', gap: spacing.lg },
        reaction: {
          width: 52,
          height: 52,
          borderRadius: 26,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(0,0,0,0.45)',
        },
        hidden: { opacity: 0 },
      }),
    [frameWidth, insets.top, insets.bottom],
  );

  if (!author || !story) return null;

  const photo = getFullImageUrl(author.photo);
  const verified = author.role === StoryAuthorRole.Owner || author.role === StoryAuthorRole.Staff;
  const canDelete = author.isMe || canModerate;
  const chrome = held ? styles.hidden : null;
  const liveFill = { transform: [{ scaleX: progress }] };

  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onRequestClose} supportedOrientations={['portrait', 'landscape']}>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.frame, { transform: [{ translateY: dragY }] }]}>
          {isVideo ? (
            <StoryVideo key={storyKey} uri={story.mediaUrl} playing={!halted} muted={muted} onEvent={onVideoEvent} />
          ) : (
            <Image
              key={storyKey}
              source={{ uri: story.mediaUrl }}
              style={styles.media}
              resizeMode="contain"
              onLoad={() => setLoading(false)}
              onError={next}
            />
          )}

          {loading ? (
            <View style={styles.center} pointerEvents="none">
              <ActivityIndicator color="#fff" size="large" />
            </View>
          ) : null}

          <View
            style={styles.stage}
            onStartShouldSetResponder={() => true}
            onResponderGrant={onGrant}
            onResponderMove={onMove}
            onResponderRelease={onRelease}
            onResponderTerminate={onTerminate}
          />

          <View style={[styles.top, chrome]} pointerEvents={held ? 'none' : 'box-none'}>
            <View style={styles.bars}>
              {author.stories.map((item, index) => (
                <View key={item.id} style={styles.bar}>
                  {index === cursor.story ? (
                    <Animated.View style={[styles.barFill, styles.barLive, liveFill]} />
                  ) : index < cursor.story ? (
                    <View style={styles.barFill} />
                  ) : null}
                </View>
              ))}
            </View>
            <View style={styles.header}>
              <Avatar source={photo ? { uri: photo } : undefined} name={author.name} dimension={36} />
              <View style={styles.headerText}>
                <View style={styles.nameRow}>
                  <Text style={styles.name} numberOfLines={1}>{author.isMe ? t('stories.yourStory') : author.name}</Text>
                  {verified ? <Ionicons name="checkmark-circle" size={16} color="#fff" /> : null}
                </View>
                <Text style={styles.time}>{getTimeAgo(new Date(story.createdAt), t)}</Text>
              </View>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => setPausedByUser((value) => !value)}
                accessibilityRole="button"
                accessibilityLabel={pausedByUser ? t('stories.play') : t('stories.pause')}
              >
                <Ionicons name={pausedByUser ? 'play' : 'pause'} size={24} color="#fff" />
              </TouchableOpacity>
              {isVideo ? (
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={() => setMuted((value) => !value)}
                  accessibilityRole="button"
                  accessibilityLabel={muted ? t('stories.unmute') : t('stories.mute')}
                >
                  <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={24} color="#fff" />
                </TouchableOpacity>
              ) : null}
              {canDelete ? (
                <TouchableOpacity style={styles.iconButton} onPress={askDelete} accessibilityRole="button" accessibilityLabel={t('stories.delete')}>
                  <Ionicons name="trash-outline" size={22} color="#fff" />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.iconButton} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('stories.close')}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.bottom, chrome]} pointerEvents={held ? 'none' : 'box-none'}>
            {story.caption ? <Text style={styles.caption}>{story.caption}</Text> : null}
            {author.isMe ? (
              <TouchableOpacity style={styles.chip} onPress={() => setViewersOpen(true)} accessibilityRole="button">
                <Ionicons name="eye-outline" size={20} color="#fff" />
                <Text style={styles.chipText}>{t('stories.views', { count: story.viewsCount ?? 0 })}</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.reactions}>
                <TouchableOpacity
                  style={[styles.reaction, story.myReaction === StoryReaction.Like && { backgroundColor: theme.colors.primary }]}
                  onPress={() => react(StoryReaction.Like)}
                  accessibilityRole="button"
                  accessibilityLabel={t('stories.like')}
                  accessibilityState={{ selected: story.myReaction === StoryReaction.Like }}
                >
                  <Ionicons name="thumbs-up" size={24} color="#fff" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.reaction, story.myReaction === StoryReaction.Love && { backgroundColor: theme.colors.danger }]}
                  onPress={() => react(StoryReaction.Love)}
                  accessibilityRole="button"
                  accessibilityLabel={t('stories.love')}
                  accessibilityState={{ selected: story.myReaction === StoryReaction.Love }}
                >
                  <Ionicons name="heart" size={24} color="#fff" />
                </TouchableOpacity>
              </View>
            )}
          </View>

          {viewersOpen ? (
            <StoryViewersSheet storyId={story.id} initialCount={story.viewsCount ?? 0} onClose={() => setViewersOpen(false)} />
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}
