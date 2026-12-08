import React, { useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuth } from '../../hooks/useAuth';
import { useRTL } from '../../i18n/RTLProvider';
import { useNotificationsStore, getNotificationOwnerId } from '../../store/notifications.store';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { NOTIFICATION_ENTITY_TYPE, type NotificationItem } from '../../types/notification.types';
import { notificationIcon, notificationRoute } from '../../navigation/notificationTarget';
import { typography } from '../../theme/typography';
import { parseServerDate } from '../../utils/date';


import { BackButton } from '../../components/ui/BackButton';
import { getTimeAgo } from '../../utils/timeAgo';
export default function NotificationsListScreen() {
  const { theme, isDark } = useTheme();
  const { user, role, isStudent } = useAuth();
  const { t, isRTL } = useRTL();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const {
    notifications,
    unreadCount,
    isLoading,
    hasMore,
    fetch,
    loadMore,
    markAsRead,
    markAllAsRead,
    fetchUnreadCount,
  } = useNotificationsStore();

  // Student.Id for students, Staff.Id for staff (backend filters on it).
  const ownerId = getNotificationOwnerId(role, user);
  const canFetch = !!user;

  useEffect(() => {
    if (!canFetch) return;
    fetch(role, 1, undefined, ownerId);
    if (isStudent) fetchUnreadCount();
  }, [canFetch, role, ownerId, isStudent]);

  const onRefresh = useCallback(() => {
    if (canFetch) fetch(role, 1, undefined, ownerId);
  }, [canFetch, role, ownerId]);

  const loadingMoreRef = useRef(false);
  const handleEndReached = useCallback(() => {
    if (loadingMoreRef.current || !canFetch) return;
    loadingMoreRef.current = true;
    loadMore(role, ownerId).finally(() => {
      loadingMoreRef.current = false;
    });
  }, [canFetch, role, ownerId]);


  const handleNotificationPress = useCallback(async (item: NotificationItem) => {
    if (!item.isReaded && isStudent) {
      await markAsRead(item.id);
    }
    const route = notificationRoute(item.entityType, item.entityId);
    if (route) navigation.navigate(route.name, route.params);
  }, [isStudent, markAsRead, navigation]);

  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);

  const renderItem = useCallback(({ item }: { item: NotificationItem }) => {
    const date = parseServerDate(item.createdDate);
    const timeAgo = getTimeAgo(date, t);
    // Admin/staff notification DTOs have no IsReaded — render them as read.
    const isUnread = isStudent && !item.isReaded;
    const route = notificationRoute(item.entityType, item.entityId);
    const icon = notificationIcon(item.entityType);
    const isCourse = item.entityType === NOTIFICATION_ENTITY_TYPE.Course;

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => handleNotificationPress(item)}
        activeOpacity={0.7}
      >
        {/* Icon */}
        <View style={[styles.iconCircle, isUnread && styles.iconCircleUnread]}>
          <Ionicons
            name={(isUnread ? icon : `${icon}-outline`) as any}
            size={20}
            color={isUnread ? '#fff' : theme.colors.primary}
          />
        </View>

        {/* Content */}
        <View style={styles.cardContent}>
          <View style={styles.cardTopRow}>
            <Text
              style={[styles.cardTitle, isUnread && styles.cardTitleUnread]}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            <Text style={styles.cardTime}>{timeAgo}</Text>
          </View>
          <Text style={styles.cardBody} numberOfLines={2}>
            {item.body}
          </Text>
          {route && (
            <View style={styles.openRow}>
              <Text style={styles.openText}>{isCourse ? t('notifications.openCourse') : t('notifications.open')}</Text>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={theme.colors.primary} />
            </View>
          )}
        </View>

        {/* Unread dot */}
        {isUnread && <View style={styles.unreadDot} />}
      </TouchableOpacity>
    );
  }, [styles, theme, t, isRTL, isStudent, handleNotificationPress]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <BackButton onPress={() => navigation.goBack()} />
          <Text style={styles.headerTitle}>{t('notifications.title')}</Text>
          {isStudent && unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unreadCount}</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          {isStudent && unreadCount > 0 && (
            <TouchableOpacity style={styles.markAll} onPress={markAllAsRead} activeOpacity={0.7} hitSlop={8}>
              <Ionicons name="checkmark-done-outline" size={18} color={theme.colors.primary} />
              <Text style={styles.markAllText}>{t('notifications.markAllRead')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* List */}
      <FlatList
        data={notifications}
        renderItem={renderItem}
        keyExtractor={(item) => item.id.toString()}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
          />
        }
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.3}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={9}
        ListEmptyComponent={
          isLoading ? (
            <Spinner />
          ) : (
            <EmptyState
              title={t('notifications.noNotifications')}
              message={t('notifications.allCaughtUp')}
            />
          )
        }
        ListFooterComponent={
          hasMore && notifications.length > 0 ? <Spinner size="small" /> : null
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
    </View>
  );
}

function createStyles(theme: any, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    header: {
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    backBtn: {
      width: 34,
      height: 34,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
      marginStart: -6,
    },
    headerTitle: {
      ...typography.screenTitle,
      color: theme.colors.text,
    },
    badge: {
      backgroundColor: theme.colors.primary,
      borderRadius: 12,
      minWidth: 26,
      height: 26,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 8,
    },
    badgeText: {
      color: '#fff',
      fontSize: 14,
      fontFamily: 'Cairo_700Bold',
      textAlign: 'center',
      lineHeight: 20,
      includeFontPadding: false,
      textAlignVertical: 'center',
    },
    markAll: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: isDark ? theme.colors.primary + '26' : theme.colors.primaryLight,
    },
    markAllText: {
      fontSize: 14,
      fontFamily: 'Cairo_600SemiBold',
      color: theme.colors.primary,
      textAlign: 'left',
      lineHeight: 20,
      includeFontPadding: false,
      textAlignVertical: 'center',
    },
    openRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      marginTop: 6,
    },
    openText: {
      fontSize: 14,
      fontFamily: 'Cairo_600SemiBold',
      color: theme.colors.primary,
      textAlign: 'left',
      lineHeight: 20,
      includeFontPadding: false,
      textAlignVertical: 'center',
    },
    listContent: {
      paddingHorizontal: 16,
      paddingTop: 4,
      paddingBottom: 120,
    },
    separator: {
      height: 1,
      backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
      marginStart: 68,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingVertical: 14,
      paddingHorizontal: 4,
    },
    iconCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: isDark ? theme.colors.primary + '26' : theme.colors.primaryLight,
      marginEnd: 12,
    },
    iconCircleUnread: {
      backgroundColor: theme.colors.primary,
    },
    cardContent: {
      flex: 1,
    },
    cardTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    cardTitle: {
      fontSize: 15,
      fontFamily: 'Cairo_500Medium',
      color: theme.colors.textSecondary,
      flex: 1,
      marginEnd: 8,
      textAlign: 'left',
    },
    cardTitleUnread: {
      fontFamily: 'Cairo_700Bold',
      color: theme.colors.text,
      textAlign: 'left',
    },
    cardBody: {
      fontSize: 14,
      lineHeight: 21,
      fontFamily: 'Cairo_400Regular',
      color: theme.colors.textMuted,
      textAlign: 'left',
    },
    cardTime: {
      fontSize: 14,
      fontFamily: 'Cairo_400Regular',
      color: theme.colors.textMuted,
      textAlign: 'left',
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.primary,
      marginTop: 18,
      marginStart: 4,
    },
  });
}
