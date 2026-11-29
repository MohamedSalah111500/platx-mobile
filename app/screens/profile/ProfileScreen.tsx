import { REQUEST_ONLY } from '../../config/storePolicy';
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabBarSpace } from '../../navigation/tabBar';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuth } from '../../hooks/useAuth';
import { usePlatformAccess } from '../../store/platformAccess.store';
import { useRTL } from '../../i18n/RTLProvider';
import { spacing, borderRadius } from '../../theme/spacing';
import { typography, fontSize } from '../../theme/typography';
import type { ProfileStackParamList } from '../../types/navigation.types';
import { getFullImageUrl } from '../../utils/imageUrl';
import { GradientBackground } from '../../components/ui/GradientBackground';
import { Avatar } from '../../components/ui/Avatar';
import { coursesApi } from '../../services/api/courses.api';
import { chatApi } from '../../services/api/chat.api';
import { dashboardApi, type DashboardStats } from '../../services/api/dashboard.api';
import type { Enrollment } from '../../types/course.types';
import { StudentCodeButton } from '../../components/profile/StudentCodeButton';
import { useFocusEffect } from '@react-navigation/native';
import { walletApi } from '../../services/api/wallet.api';
import { storeApi, type StoreMe } from '../../services/api/store.api';
import { formatAmount } from '../../utils/price';

type Props = NativeStackScreenProps<ProfileStackParamList, 'Profile'>;

export default function ProfileScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { user, role: authRole, can, canModule, isStudent, logout } = useAuth();
  const { t, isRTL } = useRTL();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();

  const role = authRole || 'Student';
  const canManageGroups = can('GROUPS');
  const canMyGroup = can('MY_GROUP');
  const canLive = can('LIVE_CLASSROOM');
  const canReports = can('REPORTS');
  const canAccounting = !isStudent && canModule('Accounting', 'view');
  const canSessions = can('SESSIONS');
  const canMySessions = can('MY_SESSIONS');
  const canStudents = can('STUDENTS_MANAGE');
  const canStaff = can('STAFF_MANAGE');
  const isStaffOrAdmin = !isStudent;
  const isOn = usePlatformAccess();
  const canManageStore = !isStudent && canModule('Store', 'view') && isOn('Store');

  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [messageThreadsCount, setMessageThreadsCount] = useState(0);
  const [dashStats, setDashStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [points, setPoints] = useState<number | null>(null);
  const showPoints = isStudent && !REQUEST_ONLY && isOn('Wallet');
  const [storeMe, setStoreMe] = useState<StoreMe | null>(null);
  const checkStore = isStudent && isOn('Store');

  useFocusEffect(
    useCallback(() => {
      if (!checkStore) return;
      let active = true;
      storeApi
        .me()
        .then((me) => active && setStoreMe(me))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [checkStore])
  );

  useFocusEffect(
    useCallback(() => {
      if (!showPoints) return;
      let active = true;
      walletApi
        .me()
        .then((wallet) => active && setPoints(wallet.balance))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [showPoints])
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (isStudent && user?.studentId) {
        const [enrollmentsResult, contactsResult] = await Promise.allSettled([
          coursesApi.getStudentEnrollments(user.studentId),
          chatApi.getStaffHasMessages(),
        ]);
        if (!cancelled) {
          if (enrollmentsResult.status === 'fulfilled') setEnrollments(enrollmentsResult.value);
          if (contactsResult.status === 'fulfilled') setMessageThreadsCount(contactsResult.value.length);
        }
      } else if (isStaffOrAdmin) {
        try {
          const stats = await dashboardApi.getStats();
          if (!cancelled) setDashStats(stats);
        } catch {
          // stats may not be available
        }
      }
      if (!cancelled) setStatsLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [isStudent, isStaffOrAdmin, user?.studentId]);

  const totalCompletedLessons = enrollments.reduce((sum, e) => sum + (e.completedLessons || 0), 0);
  const totalLessonsAll = enrollments.reduce((sum, e) => sum + (e.totalLessons || 0), 0);
  const overallPercent = totalLessonsAll > 0 ? Math.round((totalCompletedLessons / totalLessonsAll) * 100) : null;
  const enrollmentPercent = (e: Enrollment) =>
    Math.round(e.progressPercentage ?? (e.totalLessons ? (e.completedLessons / e.totalLessons) * 100 : 0));
  const inProgressCourses = enrollments.filter((e) => enrollmentPercent(e) < 100).slice(0, 4);

  const handleLogout = () => {
    Alert.alert(t('auth.signOut'), t('auth.signOutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('auth.signOut'),
        style: 'destructive',
        onPress: () => logout(),
      },
    ]);
  };

  const firstName = user?.firstName || '';
  const lastName = user?.lastName || '';
  const generalMenuItems: { iconName: string; iconBg: string; iconColor: string; label: string; onPress: () => void }[] = [];
  if (canStudents) {
    generalMenuItems.push({
      iconName: 'school',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: t('people.students.title'),
      onPress: () => navigation.navigate('Students'),
    });
  }
  if (canStaff) {
    generalMenuItems.push({
      iconName: 'id-card',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: t('people.staff.title'),
      onPress: () => navigation.navigate('StaffList'),
    });
  }
  if (isOn('Homework')) generalMenuItems.push({
    iconName: 'document-text',
    iconBg: theme.colors.primaryLight,
    iconColor: theme.colors.primary,
    label: t('homework.title'),
    onPress: () => navigation.navigate('Homework'),
  });
  if ((canManageGroups || canMyGroup) && isOn('Groups')) {
    generalMenuItems.push({
      iconName: 'people',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: isStudent ? t('groups.myGroups') : t('groups.title'),
      onPress: () => navigation.navigate('Groups'),
    });
  }
  if (canLive && isOn('Live')) {
    generalMenuItems.push({
      iconName: 'videocam',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: t('live.title'),
      onPress: () => navigation.navigate('LiveSessions'),
    });
    if (!isStudent && canModule('Live', 'view')) {
      generalMenuItems.push({
        iconName: 'film',
        iconBg: theme.colors.primaryLight,
        iconColor: theme.colors.primary,
        label: t('liveRecordings.title'),
        onPress: () => navigation.navigate('LiveRecordings'),
      });
    }
  }
  if ((canSessions || canMySessions) && isOn('Sessions')) {
    generalMenuItems.push({
      iconName: 'easel',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: canSessions ? t('sessions.title') : t('sessions.mine'),
      onPress: () => navigation.navigate(canSessions ? 'Sessions' : 'MySessions'),
    });
  }
  if (isStudent && !REQUEST_ONLY && isOn('Wallet')) {
    generalMenuItems.push({
      iconName: 'wallet',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: t('wallet.title'),
      onPress: () => navigation.navigate('Wallet'),
    });
  }
  if (isOn('HonorBoard')) generalMenuItems.push({
    iconName: 'trophy',
    iconBg: theme.colors.primaryLight,
    iconColor: theme.colors.primary,
    label: t('honorBoard.title'),
    onPress: () => navigation.navigate('HonorBoard'),
  });
  if (canReports && isOn('Reports')) {
    generalMenuItems.push({
      iconName: 'bar-chart',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: t('reports.title'),
      onPress: () => navigation.navigate('Reports'),
    });
  }
  if (checkStore && storeMe?.enabled) {
    generalMenuItems.push({
      iconName: 'storefront',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: t('store.TITLE'),
      onPress: () => navigation.navigate('StoreShop'),
    });
  }
  if (checkStore && (storeMe?.enabled || storeMe?.hasOrders)) {
    generalMenuItems.push({
      iconName: 'cube',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: t('store.MY_ORDERS'),
      onPress: () => navigation.navigate('StoreMyOrders'),
    });
  }
  if (canManageStore) {
    generalMenuItems.push({
      iconName: 'storefront',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: t('store.TITLE'),
      onPress: () => navigation.navigate('StoreOrders'),
    });
  }
  if (canAccounting && isOn('Accounting')) {
    generalMenuItems.push({
      iconName: 'calculator',
      iconBg: theme.colors.primaryLight,
      iconColor: theme.colors.primary,
      label: t('accounting.title'),
      onPress: () => navigation.navigate('Accounting'),
    });
  }

  return (
    <GradientBackground style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBarSpace }}
      >
        {/* Purple header */}
        <View style={[styles.headerBg, { paddingTop: insets.top + spacing.lg, backgroundColor: theme.colors.heroBackground }]}>
          <View style={styles.avatarWrap}>
            <Avatar
              self
              editable
              dimension={88}
              radius={28}
              name={`${firstName} ${lastName}`.trim()}
              style={{
                backgroundColor: theme.dark ? theme.colors.surface : theme.colors.primaryLight,
                borderWidth: 3,
                borderColor: 'rgba(255,255,255,0.35)',
              }}
            />
          </View>
          <Text style={styles.userName}>
            {firstName} {lastName}
          </Text>
          {user?.email ? (
            <Text style={styles.email}>{user.email}</Text>
          ) : null}
          <View style={[styles.pillsRow, { flexWrap: 'wrap', justifyContent: 'center' }]}>
            <View style={styles.rolePill}>
              <Text style={styles.roleText}>{role}</Text>
            </View>
            {isStudent && user?.studentCode ? <StudentCodeButton code={user.studentCode} /> : null}
            {showPoints && points !== null ? (
              <TouchableOpacity
                style={styles.pointsPill}
                onPress={() => navigation.navigate('Wallet')}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={t('wallet.title')}
              >
                <Ionicons name="star" size={14} color="#FFFFFF" />
                <Text style={styles.pointsText}>{`${formatAmount(points)} ${t('wallet.points')}`}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Stats Row - overlaps header */}
        <View style={styles.statsRow}>
          {(isStudent
            ? [
                {
                  key: 'completed',
                  icon: 'trophy',
                  iconBg: theme.colors.primaryLight,
                  iconColor: theme.colors.primary,
                  value: statsLoading ? '-' : String(totalCompletedLessons),
                  label: t('profile.completed'),
                  onPress: () => navigation.getParent()?.navigate('HomeTab', { screen: 'CoursesList', initial: false }),
                },
                {
                  key: 'messages',
                  icon: 'chatbubbles',
                  iconBg: theme.colors.primaryLight,
                  iconColor: theme.colors.primary,
                  value: statsLoading ? '-' : String(messageThreadsCount),
                  label: t('profile.messages'),
                  onPress: isOn('Chat') ? () => navigation.getParent()?.navigate('ChatTab') : undefined,
                },
                {
                  key: 'courses',
                  icon: 'book',
                  iconBg: theme.colors.primaryLight,
                  iconColor: theme.colors.primary,
                  value: statsLoading ? '-' : String(enrollments.length),
                  label: t('profile.courses'),
                  onPress: () => navigation.getParent()?.navigate('HomeTab', { screen: 'CoursesList', initial: false }),
                },
              ]
            : [
                {
                  key: 'students',
                  icon: 'people',
                  iconBg: theme.colors.primaryLight,
                  iconColor: theme.colors.primary,
                  value: statsLoading ? '-' : String(dashStats?.totalStudents ?? '-'),
                  label: t('home.students'),
                  onPress: canStudents ? () => navigation.navigate('Students') : undefined,
                },
                {
                  key: 'lecturers',
                  icon: 'school',
                  iconBg: theme.colors.primaryLight,
                  iconColor: theme.colors.primary,
                  value: statsLoading ? '-' : String(dashStats?.totalLecturers ?? '-'),
                  label: t('home.lecturers'),
                  onPress: canStaff ? () => navigation.navigate('StaffList') : undefined,
                },
                {
                  key: 'courses',
                  icon: 'book',
                  iconBg: theme.colors.primaryLight,
                  iconColor: theme.colors.primary,
                  value: statsLoading ? '-' : String(dashStats?.totalOnlineCourses ?? '-'),
                  label: t('courses.title'),
                  onPress: () => navigation.getParent()?.navigate('HomeTab', { screen: 'CoursesList', initial: false }),
                },
              ]
          ).map((stat) => (
            <TouchableOpacity
              key={stat.key}
              style={[styles.statCard, { backgroundColor: theme.colors.card }]}
              activeOpacity={stat.onPress ? 0.7 : 1}
              disabled={!stat.onPress}
              onPress={stat.onPress}
            >
              <View style={[styles.statIcon, { backgroundColor: stat.iconBg }]}>
                <Ionicons name={stat.icon as any} size={18} color={stat.iconColor} />
              </View>
              <Text style={[styles.statValue, { color: theme.colors.text }]}>{stat.value}</Text>
              <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>{stat.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Progress Section (students only) */}
        {isStudent && overallPercent !== null && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.colors.textMuted }]}>
              {t('profile.myProgress')}
            </Text>
            <View style={[styles.progressCard, { backgroundColor: theme.colors.card }]}>
              <View style={styles.progressHeaderRow}>
                <Text style={[styles.progressLabel, { color: theme.colors.text }]}>
                  {t('profile.overallCompletion')}
                </Text>
                <Text style={[styles.progressPercent, { color: theme.colors.primary }]}>
                  {overallPercent}%
                </Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: theme.colors.divider }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${overallPercent}%`, backgroundColor: theme.colors.primary },
                  ]}
                />
              </View>
            </View>

            {inProgressCourses.length > 0 && (
              <View style={styles.continueList}>
                <Text style={[styles.continueListTitle, { color: theme.colors.textMuted }]}>
                  {t('profile.continueLearning')}
                </Text>
                {inProgressCourses.map((e) => {
                  const pct = enrollmentPercent(e);
                  const imageUrl = getFullImageUrl(e.course?.previewImageUrl);
                  return (
                    <TouchableOpacity
                      key={e.id}
                      activeOpacity={0.8}
                      onPress={() =>
                        navigation
                          .getParent()
                          ?.navigate('HomeTab', { screen: 'CourseDetail', params: { courseId: e.courseId }, initial: false })
                      }
                      style={[styles.continueCard, { backgroundColor: theme.colors.card }]}
                    >
                      <View style={[styles.continueImage, { backgroundColor: theme.colors.primaryLight }]}>
                        {imageUrl ? (
                          <Image source={{ uri: imageUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                        ) : (
                          <Ionicons name="book" size={20} color={theme.colors.primary} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.continueTitle, { color: theme.colors.text }]} numberOfLines={1}>
                          {e.course?.title || e.course?.name}
                        </Text>
                        <View style={[styles.progressTrackSmall, { backgroundColor: theme.colors.divider }]}>
                          <View
                            style={[
                              styles.progressFillSmall,
                              { width: `${pct}%`, backgroundColor: theme.colors.primary },
                            ]}
                          />
                        </View>
                      </View>
                      <Text style={[styles.continueMeta, { color: theme.colors.textMuted }]}>{pct}%</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* General Section */}
        {generalMenuItems.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.colors.textMuted }]}>
              {t('profile.general')}
            </Text>
            <View style={[styles.menuCard, { backgroundColor: theme.colors.card }]}>
              {generalMenuItems.map((item, idx) => (
                <TouchableOpacity
                  key={`${item.iconName}-${item.label}`}
                  style={[
                    styles.menuRow,
                    idx < generalMenuItems.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.colors.divider },
                  ]}
                  onPress={item.onPress}
                  activeOpacity={0.6}
                >
                  <View style={[styles.menuIcon, { backgroundColor: item.iconBg }]}>
                    <Ionicons name={item.iconName as any} size={20} color={item.iconColor} />
                  </View>
                  <Text style={[styles.menuLabel, { color: theme.colors.text }]}>{item.label}</Text>
                  <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={theme.colors.textMuted} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Preferences Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.textMuted }]}>
            {t('profile.preferences')}
          </Text>
          <View style={[styles.menuCard, { backgroundColor: theme.colors.card }]}>
            <TouchableOpacity
              style={[styles.menuRow, { borderBottomWidth: 1, borderBottomColor: theme.colors.divider }]}
              onPress={() => navigation.navigate('Settings')}
              activeOpacity={0.6}
            >
              <View style={[styles.menuIcon, { backgroundColor: theme.colors.primaryLight }]}>
                <Ionicons name="settings" size={20} color={theme.colors.primary} />
              </View>
              <Text style={[styles.menuLabel, { color: theme.colors.text }]}>{t('profile.settings')}</Text>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={theme.colors.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => navigation.navigate('ChangePassword')}
              activeOpacity={0.6}
            >
              <View style={[styles.menuIcon, { backgroundColor: theme.colors.primaryLight }]}>
                <Ionicons name="lock-closed" size={20} color={theme.colors.primary} />
              </View>
              <Text style={[styles.menuLabel, { color: theme.colors.text }]}>{t('auth.changePassword')}</Text>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={theme.colors.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Logout */}
        <View style={styles.section}>
          <TouchableOpacity
            style={[styles.logoutBtn, { backgroundColor: theme.colors.danger + '10' }]}
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <Ionicons name="log-out-outline" size={22} color={theme.colors.danger} />
            <Text style={[styles.logoutText, { color: theme.colors.danger }]}>
              {t('auth.signOut')}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: insets.top, backgroundColor: theme.colors.heroBackground }} />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBg: {
    paddingBottom: 44,
    alignItems: 'center',
  },
  avatarWrap: {
    marginBottom: spacing.md,
  },
  userName: {
    ...typography.screenTitle,
    color: '#ffffff',
  },
  email: {
    ...typography.bodySmall,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 4,
  },
  pillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  rolePill: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: borderRadius.full,
  },
  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: borderRadius.full,
  },
  pointsText: {
    fontSize: 14,
    fontFamily: 'Cairo_700Bold',
    color: '#FFFFFF',
    textAlign: 'left',
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  roleText: {
    fontSize: fontSize.xs,
    fontFamily: 'Cairo_700Bold',
    color: '#ffffff',
    textTransform: 'uppercase',
    letterSpacing: 1,
    textAlign: 'left',
  },
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: spacing.xl,
    marginTop: -24,
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 18,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  statValue: {
    fontSize: fontSize.lg,
    fontFamily: 'Cairo_700Bold',
    textAlign: 'left',
  },
  statLabel: {
    fontSize: 14,
    fontFamily: 'Cairo_400Regular',
    marginTop: 2,
    textAlign: 'left',
  },
  progressCard: {
    borderRadius: 20,
    padding: spacing.lg,
  },
  progressHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  progressLabel: {
    fontSize: fontSize.sm,
    fontFamily: 'Cairo_600SemiBold',
    textAlign: 'left',
  },
  progressPercent: {
    fontSize: fontSize.base,
    fontFamily: 'Cairo_700Bold',
    textAlign: 'left',
  },
  progressTrack: {
    height: 8,
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: borderRadius.full,
  },
  continueList: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  continueListTitle: {
    fontSize: fontSize.xs,
    fontFamily: 'Cairo_600SemiBold',
    marginBottom: spacing.xs,
    textAlign: 'left',
  },
  continueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  continueImage: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  continueTitle: {
    fontSize: fontSize.sm,
    fontFamily: 'Cairo_600SemiBold',
    marginBottom: 6,
    textAlign: 'left',
  },
  progressTrackSmall: {
    height: 5,
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },
  progressFillSmall: {
    height: '100%',
    borderRadius: borderRadius.full,
  },
  continueMeta: {
    fontSize: 14,
    fontFamily: 'Cairo_700Bold',
    textAlign: 'left',
  },
  section: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing.xl,
  },
  sectionTitle: {
    fontSize: fontSize.xs,
    fontFamily: 'Cairo_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
    marginStart: spacing.xs,
    textAlign: 'left',
  },
  menuCard: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  menuIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuLabel: {
    flex: 1,
    fontSize: fontSize.base,
    fontFamily: 'Cairo_600SemiBold',
    textAlign: 'left',
    lineHeight: 24,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  logoutBtn: {
    borderRadius: 20,
    padding: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  logoutText: {
    ...typography.button,
  },
});
