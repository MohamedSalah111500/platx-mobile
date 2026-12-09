import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { Badge } from '../../components/ui/Badge';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import NewsPhotoViewerModal from '../../components/news/NewsPhotoViewerModal';
import { spacing, borderRadius } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { getFullImageUrl } from '../../utils/imageUrl';
import { newsApi } from '../../services/api/news.api';
import { useAuth } from '../../hooks/useAuth';
import { Spinner } from '../../components/ui/Spinner';
import type { HomeStackParamList } from '../../types/navigation.types';

import { appDateLocale } from '../../utils/dateLocale';
type Props = NativeStackScreenProps<HomeStackParamList, 'NewsDetail'>;

export default function NewsDetailScreen({ navigation, route }: Props) {
  const { newsId } = route.params;
  const { domain } = useAuth();
  const [newsItem, setNewsItem] = useState(route.params.newsItem);
  const [loading, setLoading] = useState(!route.params.newsItem);
  const { theme } = useTheme();

  useEffect(() => {
    if (route.params.newsItem) return;
    let active = true;
    newsApi
      .getAll(1, 30, undefined, domain ?? undefined)
      .then((res) => active && setNewsItem(res.items.find((item) => item.id === newsId)))
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [newsId, domain, route.params.newsItem]);
  const { t } = useRTL();
  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      return new Date(dateStr).toLocaleDateString(appDateLocale(), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return '';
    }
  };

  // Handle both imageUrl and imageURl (backend uses inconsistent casing)
  const imageUrl = newsItem ? getFullImageUrl(newsItem.imageUrl || newsItem.imageURl) : undefined;
  const dateStr = newsItem ? formatDate(newsItem.createdDate || newsItem.createdAt) : '';

  const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    content: { paddingBottom: spacing['3xl'] },
    imageContainer: {
      width: '100%',
      marginBottom: spacing.lg,
    },
    image: {
      width: '100%',
      aspectRatio: 16 / 9,
      maxHeight: 420,
      backgroundColor: theme.colors.surface,
    },
    imagePlaceholder: {
      width: '100%',
      height: 180,
      backgroundColor: theme.colors.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
    },
    body: {
      paddingHorizontal: spacing.xl,
    },
    title: {
      ...typography.h3,
      color: theme.colors.text,
      marginBottom: spacing.sm,
    },
    subTitle: {
      ...typography.body,
      color: theme.colors.textSecondary,
      marginBottom: spacing.md,
      fontStyle: 'italic',
    },
    meta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      marginBottom: spacing.lg,
      flexWrap: 'wrap',
    },
    metaItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    metaText: { ...typography.caption, color: theme.colors.textMuted, includeFontPadding: false, textAlignVertical: 'center' },
    divider: {
      height: 1,
      backgroundColor: theme.colors.divider,
      marginVertical: spacing.lg,
    },
    description: {
      ...typography.body,
      color: theme.colors.text,
      lineHeight: 24,
    },
    commentsButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      marginTop: spacing.xl,
      paddingVertical: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
    },
    commentsButtonText: {
      ...typography.body,
      fontFamily: 'Cairo_700Bold',
      includeFontPadding: false,
      textAlignVertical: 'center',
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing['3xl'],
    },
    emptyText: { ...typography.body, color: theme.colors.textMuted, textAlign: 'center', marginTop: spacing.md },
  });

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
        <ScreenHeader title={t('news.title')} onBack={() => navigation.goBack()} />
        <View style={styles.emptyContainer}>
          <Spinner />
        </View>
      </SafeAreaView>
    );
  }

  if (!newsItem) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
        <ScreenHeader title={t('news.title')} onBack={() => navigation.goBack()} />
        <View style={styles.emptyContainer}>
          <Ionicons name="newspaper-outline" size={48} color={theme.colors.textMuted} />
          <Text style={styles.emptyText}>{t('news.newsNotFound')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <ScreenHeader title={t('news.title')} onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.content}>
        {/* Hero Image */}
        <TouchableOpacity
          style={styles.imageContainer}
          activeOpacity={imageUrl ? 0.85 : 1}
          onPress={() => imageUrl && setPhotoViewerVisible(true)}
        >
          {imageUrl ? (
            <Image source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons name="newspaper-outline" size={48} color={theme.colors.primary} />
            </View>
          )}
        </TouchableOpacity>

        <View style={styles.body}>
          {/* Title */}
          <Text style={styles.title}>{newsItem.title || t('courses.untitled')}</Text>

          {/* Subtitle */}
          {newsItem.subTitle ? (
            <Text style={styles.subTitle}>{newsItem.subTitle}</Text>
          ) : null}

          {/* Meta: Category, Author, Date */}
          <View style={styles.meta}>
            {(newsItem.categoryName || newsItem.category) ? (
              <Badge
                text={newsItem.categoryName || newsItem.category || ''}
                color={theme.colors.primary}
              />
            ) : null}
            {newsItem.staffName ? (
              <View style={styles.metaItem}>
                <Ionicons name="person-outline" size={14} color={theme.colors.textMuted} />
                <Text style={styles.metaText}>{newsItem.staffName}</Text>
              </View>
            ) : null}
            {dateStr ? (
              <View style={styles.metaItem}>
                <Ionicons name="calendar-outline" size={14} color={theme.colors.textMuted} />
                <Text style={styles.metaText}>{dateStr}</Text>
              </View>
            ) : null}
          </View>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Description / Body */}
          <Text style={styles.description}>
            {newsItem.description || t('common.noContent')}
          </Text>

          <TouchableOpacity
            style={[styles.commentsButton, { backgroundColor: theme.colors.primary + '12', borderColor: theme.colors.primary + '30' }]}
            onPress={() => setPhotoViewerVisible(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.colors.primary} />
            <Text style={[styles.commentsButtonText, { color: theme.colors.primary }]}>{t('news.comments')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <NewsPhotoViewerModal
        visible={photoViewerVisible}
        onClose={() => setPhotoViewerVisible(false)}
        newsId={newsItem.id}
        imageUrl={imageUrl}
      />
    </SafeAreaView>
  );
}
