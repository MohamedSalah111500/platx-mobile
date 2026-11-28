import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Switch, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { useSound } from '../../hooks/useSound';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { GroupPickerField, EMPTY_GROUP_SELECTION } from '../../components/ui/GroupPicker';
import { spacing, borderRadius } from '../../theme/spacing';
import { fontSize } from '../../theme/typography';
import { notificationsApi } from '../../services/api/notifications.api';
import type { GroupSelection } from '../../types/group.types';
import type { HomeStackParamList } from '../../types/navigation.types';

type Props = NativeStackScreenProps<HomeStackParamList, 'SendNotification'>;

export default function SendNotificationScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const { play } = useSound();
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sendToAll, setSendToAll] = useState(true);
  const [audience, setAudience] = useState<GroupSelection>(EMPTY_GROUP_SELECTION);
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);

  const titleError = submitted && !title.trim() ? t('sendNotification.required') : undefined;
  const bodyError = submitted && !body.trim() ? t('sendNotification.required') : undefined;
  const groupsError = submitted && !sendToAll && audience.groupIds.length === 0 ? t('sendNotification.chooseAtLeastOne') : undefined;

  const send = async () => {
    setSubmitted(true);
    if (!title.trim() || !body.trim() || (!sendToAll && audience.groupIds.length === 0)) return;
    setSending(true);
    try {
      await notificationsApi.create({
        title: title.trim(),
        body: body.trim(),
        sendToAll,
        groupIds: sendToAll ? [] : audience.groupIds,
        studentIds: [],
      });
      play('success');
      Alert.alert(t('common.success'), t('sendNotification.sent'), [{ text: t('common.ok'), onPress: () => navigation.goBack() }]);
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.userMessage || t('sendNotification.failed'));
    } finally {
      setSending(false);
    }
  };

  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.container}>
      <ScreenHeader title={t('sendNotification.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing['3xl'] }]} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Input label={t('sendNotification.titleLabel')} value={title} onChangeText={setTitle} placeholder={t('sendNotification.titlePlaceholder')} error={titleError} maxLength={120} />
          <Input
            label={t('sendNotification.bodyLabel')}
            value={body}
            onChangeText={setBody}
            placeholder={t('sendNotification.bodyPlaceholder')}
            error={bodyError}
            multiline
            numberOfLines={5}
            style={{ minHeight: 120, textAlignVertical: 'top' }}
            maxLength={1000}
          />
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.rowTitle}>{t('sendNotification.sendToAll')}</Text>
              <Text style={styles.rowHint}>{t('sendNotification.sendToAllHint')}</Text>
            </View>
            <Switch value={sendToAll} onValueChange={setSendToAll} trackColor={{ true: theme.colors.primary, false: theme.colors.border }} thumbColor="#fff" />
          </View>

          {!sendToAll && (
            <GroupPickerField
              label={t('sendNotification.chooseGroups')}
              placeholder={t('sendNotification.groupsPlaceholder')}
              value={audience}
              onChange={setAudience}
              multiple
              includeSubGroups={false}
              error={groupsError}
            />
          )}
        </View>

        <Button title={t('sendNotification.send')} onPress={send} loading={sending} fullWidth size="large" icon={<Ionicons name="paper-plane-outline" size={20} color={theme.colors.onPrimary} />} />
      </ScrollView>
    </View>
  );
}

function createStyles(theme: any) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    content: { paddingHorizontal: spacing.lg, gap: spacing.lg, paddingTop: spacing.sm },
    card: { backgroundColor: theme.colors.card, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: theme.colors.border, padding: spacing.lg, gap: spacing.md },
    rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    rowTitle: { fontSize: fontSize.base, fontFamily: 'Cairo_700Bold', color: theme.colors.text, textAlign: 'left' },
    rowHint: { fontSize: fontSize.sm, lineHeight: 20, fontFamily: 'Cairo_400Regular', color: theme.colors.textMuted, textAlign: 'left' },
  });
}
