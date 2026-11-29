import React, { useMemo, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { useAuth } from '../../hooks/useAuth';
import { useSound } from '../../hooks/useSound';
import { spacing, borderRadius } from '../../theme/spacing';
import { fontFamily, fontSize } from '../../theme/typography';
import { storiesApi } from '../../services/api/stories.api';
import { storiesOwner, useStoriesStore } from '../../store/stories.store';
import { STORY_LIMITS, type StoryUpload } from '../../types/story.types';
import type { HomeStackParamList } from '../../types/navigation.types';

type Props = NativeStackScreenProps<HomeStackParamList, 'StoryComposer'>;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const VIDEO_TYPES = ['video/mp4', 'video/webm'];
const DURATION_TOLERANCE_SECONDS = 0.5;

interface PickedMedia extends StoryUpload {
  isVideo: boolean;
  durationSeconds: number;
}

function mediaTypeOf(asset: ImagePicker.ImagePickerAsset): string {
  if (asset.mimeType) return asset.mimeType.toLowerCase();
  const extension = (asset.fileName ?? asset.uri).split('.').pop()?.toLowerCase();
  if (extension === 'mp4' || extension === 'm4v') return 'video/mp4';
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  return extension ? `${asset.type === 'video' ? 'video' : 'image'}/${extension}` : '';
}

export default function StoryComposerScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const { user, domain } = useAuth();
  const { play } = useSound();
  const insets = useSafeAreaInsets();

  const [media, setMedia] = useState<PickedMedia | null>(null);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const uploading = progress !== null;
  const styles = useMemo(() => createStyles(theme), [theme]);

  const pick = async () => {
    if (uploading) return;
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.9,
        videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
        videoMaxDuration: STORY_LIMITS.videoSeconds,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
    } catch {
      setError(t('stories.failed'));
      return;
    }
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    const reencoded = Platform.OS === 'android' && asset.type !== 'video';
    const type = reencoded ? 'image/jpeg' : mediaTypeOf(asset);
    const isVideo = VIDEO_TYPES.includes(type);
    setError(null);
    if (!isVideo && !IMAGE_TYPES.includes(type)) {
      setError(t('stories.errType'));
      return;
    }
    if (!reencoded && asset.fileSize && asset.fileSize > (isVideo ? STORY_LIMITS.videoBytes : STORY_LIMITS.imageBytes)) {
      setError(t(isVideo ? 'stories.errVideoSize' : 'stories.errImageSize'));
      return;
    }
    const seconds = isVideo && asset.duration ? asset.duration / 1000 : 0;
    if (seconds > STORY_LIMITS.videoSeconds + DURATION_TOLERANCE_SECONDS) {
      setError(t('stories.errVideoLong'));
      return;
    }
    const extension = type.split('/')[1] === 'jpeg' ? 'jpg' : type.split('/')[1];
    setMedia({
      uri: asset.uri,
      name: reencoded || !asset.fileName ? `story-${Date.now()}.${extension}` : asset.fileName,
      type,
      isVideo,
      durationSeconds: Math.min(Math.round(seconds), STORY_LIMITS.videoSeconds),
    });
  };

  const share = async () => {
    if (!media || uploading) return;
    setError(null);
    setProgress(0);
    try {
      await storiesApi.create(media, caption.trim(), media.durationSeconds, setProgress);
      play('success');
      if (user) useStoriesStore.getState().load(storiesOwner(user.userId, domain));
      navigation.goBack();
    } catch (err: any) {
      setError(err?.userMessage || t('stories.failed'));
      setProgress(null);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={t('stories.create')} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing['3xl'] }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity
            style={styles.preview}
            onPress={pick}
            activeOpacity={0.85}
            disabled={uploading}
            accessibilityRole="button"
            accessibilityLabel={media ? t('stories.changeFile') : t('stories.pick')}
          >
            {media && !media.isVideo ? (
              <Image source={{ uri: media.uri }} style={styles.previewImage} resizeMode="contain" />
            ) : (
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <Ionicons name={media ? 'videocam' : 'images-outline'} size={28} color={theme.colors.primary} />
                </View>
                <Text style={styles.emptyTitle}>
                  {media ? t('stories.videoSelected', { seconds: media.durationSeconds }) : t('stories.pick')}
                </Text>
                {!media ? <Text style={styles.emptyHint}>{t('stories.pickHint')}</Text> : null}
              </View>
            )}
          </TouchableOpacity>

          {media && !uploading ? (
            <TouchableOpacity onPress={pick} style={styles.change} accessibilityRole="button">
              <Ionicons name="refresh" size={18} color={theme.colors.primary} />
              <Text style={styles.changeText}>{t('stories.changeFile')}</Text>
            </TouchableOpacity>
          ) : null}

          {media ? (
            <>
              <Input
                label={t('stories.caption')}
                value={caption}
                onChangeText={setCaption}
                placeholder={t('stories.captionPlaceholder')}
                multiline
                numberOfLines={2}
                maxLength={STORY_LIMITS.captionLength}
                editable={!uploading}
              />
              <Text style={styles.counter}>
                {caption.length} / {STORY_LIMITS.captionLength}
              </Text>
            </>
          ) : null}

          {error ? <ErrorBanner message={error} /> : null}

          {uploading ? (
            <View style={styles.progress}>
              <ProgressBar value={progress ?? 0} />
              <Text style={styles.progressText}>{t('stories.uploading', { percent: progress ?? 0 })}</Text>
            </View>
          ) : null}

          <View style={styles.hint}>
            <Ionicons name="time-outline" size={18} color={theme.colors.textMuted} />
            <Text style={styles.hintText}>{t('stories.disappearsHint')}</Text>
          </View>

          <Button title={t('stories.share')} onPress={share} loading={uploading} disabled={!media || uploading} fullWidth size="large" />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    content: { padding: spacing.xl, gap: spacing.md },
    preview: {
      width: '100%',
      maxWidth: 260,
      aspectRatio: 9 / 16,
      alignSelf: 'center',
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.card,
      overflow: 'hidden',
      justifyContent: 'center',
      alignItems: 'center',
    },
    previewImage: { width: '100%', height: '100%', backgroundColor: '#000' },
    empty: { alignItems: 'center', gap: spacing.sm, padding: spacing.lg },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: theme.colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: { fontFamily: fontFamily.semibold, fontSize: fontSize.base, color: theme.colors.text, textAlign: 'center' },
    emptyHint: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: theme.colors.textSecondary, textAlign: 'center' },
    change: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
    changeText: { fontFamily: fontFamily.semibold, fontSize: fontSize.sm, color: theme.colors.primary, textAlign: 'left' },
    counter: { alignSelf: 'flex-end', fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: theme.colors.textMuted, textAlign: 'left' },
    progress: { gap: spacing.xs },
    progressText: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: theme.colors.textSecondary, textAlign: 'left' },
    hint: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    hintText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: theme.colors.textMuted, textAlign: 'left' },
  });
}
