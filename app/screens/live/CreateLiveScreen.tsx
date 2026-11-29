import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuth } from '../../hooks/useAuth';
import { useRTL } from '../../i18n/RTLProvider';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { spacing, borderRadius } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { liveApi } from '../../services/api/live.api';
import { GroupPickerField, EMPTY_GROUP_SELECTION } from '../../components/ui/GroupPicker';
import type { ProfileStackParamList } from '../../types/navigation.types';
import type { GroupSelection } from '../../types/group.types';
import { LiveClassroomType } from '../../types/live.types';
import type { CreateLivePayload } from '../../types/live.types';

type Props = NativeStackScreenProps<ProfileStackParamList, 'CreateLive'>;

// Preset scheduling offsets (minutes from now) for External sessions.
const SCHEDULE_PRESETS = [0, 30, 60, 24 * 60];

export default function CreateLiveScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { t } = useRTL();
  const [title, setTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sendToAll, setSendToAll] = useState(true);
  const [audience, setAudience] = useState<GroupSelection>(EMPTY_GROUP_SELECTION);
  const [liveType, setLiveType] = useState<LiveClassroomType>(LiveClassroomType.Internal);
  const [externalLink, setExternalLink] = useState('');
  const [scheduleOffset, setScheduleOffset] = useState(0);
  const [isPaid, setIsPaid] = useState(false);
  const [price, setPrice] = useState('');

  const isExternal = liveType === LiveClassroomType.External;

  const handleCreate = async () => {
    if (!title.trim()) {
      Alert.alert(t('common.validation'), t('live.enterSessionTitle'));
      return;
    }
    if (isExternal) {
      const link = externalLink.trim();
      if (!link || !/^https?:\/\//i.test(link)) {
        Alert.alert(t('common.validation'), t('live.enterValidLink'));
        return;
      }
    }
    if (!sendToAll && !audience.groupIds.length && !audience.subGroupIds.length) {
      Alert.alert(t('common.validation'), t('live.groupsRequired'));
      return;
    }
    if (isPaid && (!price.trim() || Number(price) <= 0)) {
      Alert.alert(t('common.validation'), t('live.enterPrice'));
      return;
    }

    setSubmitting(true);
    try {
      const payload: CreateLivePayload = {
        liveName: title.trim(),
        liveType,
        isPaid,
        price: isPaid ? Number(price) : null,
        sendToAll,
        groupIds: sendToAll ? [] : audience.groupIds,
        subGroupIds: sendToAll ? [] : audience.subGroupIds,
      };
      if (isExternal) {
        payload.externalLink = externalLink.trim();
        payload.scheduledAt = new Date(Date.now() + scheduleOffset * 60 * 1000).toISOString();
      }
      await liveApi.create(payload);
      Alert.alert(t('common.success'), t('live.sessionCreatedSuccess'), [
        { text: t('common.ok'), onPress: () => navigation.goBack() },
      ]);
    } catch (err: any) {
      const msg = err?.userMessage || err?.response?.data?.message || t('live.createSessionFailed');
      Alert.alert(t('common.error'), msg);
    } finally {
      setSubmitting(false);
    }
  };

  const presetLabel = (mins: number) => {
    if (mins === 0) return t('live.now');
    if (mins < 60) return t('live.inMinutes', { n: mins });
    if (mins < 24 * 60) return t('live.inHours', { n: mins / 60 });
    return t('live.tomorrow');
  };

  const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    content: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
    label: {
      ...typography.bodySmall,
      color: theme.colors.textSecondary,
      marginBottom: spacing.xs,
      fontFamily: 'Cairo_600SemiBold',
    },
    typeRow: { flexDirection: 'row', gap: spacing.md },
    typeCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.md,
      borderRadius: borderRadius.full,
    },
    typeText: { ...typography.body, fontFamily: 'Cairo_600SemiBold' },
    presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    presetChip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.full,
    },
    presetText: { ...typography.caption, fontFamily: 'Cairo_600SemiBold' },
    groupsSection: { marginTop: spacing.md },
    footer: { paddingHorizontal: spacing.xl, paddingVertical: spacing.xl },
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <ScreenHeader title={t('live.createLiveSession')} onBack={() => navigation.goBack()} />

      <ScrollView>
        <View style={styles.content}>
          <Text style={styles.label}>{t('live.sessionTitle')}</Text>
          <Input
            value={title}
            onChangeText={setTitle}
            placeholder={t('live.enterSessionTitlePlaceholder')}
          />

          {/* Session type: in-app (Agora) vs external link (Zoom/Meet) */}
          <Text style={[styles.label, { marginTop: spacing.lg }]}>{t('live.sessionType')}</Text>
          <View style={styles.typeRow}>
            {[
              { type: LiveClassroomType.Internal, icon: 'videocam', label: t('live.typeInApp') },
              { type: LiveClassroomType.External, icon: 'link', label: t('live.typeExternal') },
            ].map((opt) => {
              const active = liveType === opt.type;
              return (
                <TouchableOpacity
                  key={opt.type}
                  style={[
                    styles.typeCard,
                    {
                      backgroundColor: active ? theme.colors.text : theme.colors.card,
                    },
                  ]}
                  onPress={() => setLiveType(opt.type)}
                  activeOpacity={0.7}
                >
                  <Ionicons name={opt.icon as any} size={20} color={active ? theme.colors.background : theme.colors.textMuted} />
                  <Text style={[styles.typeText, { color: active ? theme.colors.background : theme.colors.text }]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {isExternal && (
            <View style={{ marginTop: spacing.lg }}>
              <Text style={styles.label}>{t('live.meetingLink')}</Text>
              <Input
                value={externalLink}
                onChangeText={setExternalLink}
                placeholder="https://zoom.us/j/... or https://meet.google.com/..."
                autoCapitalize="none"
                keyboardType="url"
              />
              <Text style={[styles.label, { marginTop: spacing.lg }]}>{t('live.scheduledTime')}</Text>
              <View style={styles.presetRow}>
                {SCHEDULE_PRESETS.map((mins) => {
                  const active = scheduleOffset === mins;
                  return (
                    <TouchableOpacity
                      key={mins}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active ? theme.colors.primary : theme.colors.card,
                          borderColor: active ? theme.colors.primary : theme.colors.border,
                        },
                      ]}
                      onPress={() => setScheduleOffset(mins)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.presetText, { color: active ? '#fff' : theme.colors.text }]}>
                        {presetLabel(mins)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <Text style={[styles.label, { marginTop: spacing.lg }]}>{t('live.sessionAccess')}</Text>
          <View style={styles.typeRow}>
            {[
              { paid: false, icon: 'gift-outline', label: t('live.free') },
              { paid: true, icon: 'cash-outline', label: t('live.paid') },
            ].map((opt) => {
              const active = isPaid === opt.paid;
              return (
                <TouchableOpacity
                  key={String(opt.paid)}
                  style={[
                    styles.typeCard,
                    {
                      backgroundColor: active ? theme.colors.text : theme.colors.card,
                    },
                  ]}
                  onPress={() => setIsPaid(opt.paid)}
                  activeOpacity={0.7}
                >
                  <Ionicons name={opt.icon as any} size={20} color={active ? theme.colors.background : theme.colors.textMuted} />
                  <Text style={[styles.typeText, { color: active ? theme.colors.background : theme.colors.text }]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {isPaid && (
            <View style={{ marginTop: spacing.lg }}>
              <Text style={styles.label}>{t('live.price')}</Text>
              <Input
                value={price}
                onChangeText={setPrice}
                placeholder={t('live.enterPricePlaceholder')}
                keyboardType="numeric"
              />
            </View>
          )}

          <View style={styles.groupsSection}>
            <Text style={styles.label}>{t('live.audience')}</Text>
            <View style={styles.typeRow}>
              {[
                { value: true, icon: 'globe-outline', label: t('live.sendToEveryone') },
                { value: false, icon: 'people-outline', label: t('live.sendToSpecific') },
              ].map((opt) => {
                const active = sendToAll === opt.value;
                return (
                  <TouchableOpacity
                    key={String(opt.value)}
                    style={[
                      styles.typeCard,
                      {
                        backgroundColor: active ? theme.colors.text : theme.colors.card,
                      },
                    ]}
                    onPress={() => setSendToAll(opt.value)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name={opt.icon as any} size={20} color={active ? theme.colors.background : theme.colors.textMuted} />
                    <Text style={[styles.typeText, { color: active ? theme.colors.background : theme.colors.text }]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {!sendToAll && (
              <View style={{ marginTop: spacing.lg }}>
                <GroupPickerField
                  label={t('live.chooseGroups')}
                  placeholder={t('live.groupsPlaceholder')}
                  value={audience}
                  onChange={setAudience}
                  multiple
                />
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title={t('live.startLiveSession')}
          onPress={handleCreate}
          loading={submitting}
          fullWidth
          size="large"
        />
      </View>
    </SafeAreaView>
  );
}
