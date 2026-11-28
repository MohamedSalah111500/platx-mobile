import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useRTL } from '../../i18n/RTLProvider';
import { ActionSheet, type SheetAction } from '../ui/ActionSheet';
import { GroupPickerSheet } from '../ui/GroupPicker';
import { groupsApi } from '../../services/api/groups.api';
import { subGroupsApi } from '../../services/api/subgroups.api';
import { fullName } from '../../utils/personName';
import { getFullImageUrl } from '../../utils/imageUrl';
import type { GroupMember, GroupSelection } from '../../types/group.types';
import { usePlatformAccess } from '../../store/platformAccess.store';

export type StudentScope =
  | { kind: 'group'; groupId: number; groupName: string }
  | { kind: 'subgroup'; groupId: number; subGroupId: number; groupName: string };

interface StudentActionsProps {
  scope: StudentScope;
  student: GroupMember | null;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function StudentActions({ scope, student, canManage, onClose, onChanged }: StudentActionsProps) {
  const { t } = useRTL();
  const navigation = useNavigation<any>();
  const showChat = usePlatformAccess()('Chat');
  const [moving, setMoving] = useState<GroupMember | null>(null);

  const name = student ? fullName(student) : '';

  const openProfile = (s: GroupMember) =>
    navigation.getParent()?.navigate('ProfileTab', { screen: 'StudentDetail', params: { studentId: s.id }, initial: false });

  const openChat = (s: GroupMember) =>
    navigation.getParent()?.navigate('ChatTab', {
      screen: 'ChatRoom',
      params: {
        groupId: scope.groupId,
        groupName: fullName(s),
        studentId: s.id,
        chatType: 'student',
        userId: s.userId ?? null,
        photo: getFullImageUrl(s.profileImage) ?? null,
      },
      initial: false,
    });

  const exclude: GroupSelection =
    scope.kind === 'group'
      ? { groupIds: [scope.groupId], subGroupIds: [] }
      : { groupIds: [], subGroupIds: [scope.subGroupId] };

  const move = async (selection: GroupSelection) => {
    if (!moving) return;
    const [subGroupId] = selection.subGroupIds;
    const [groupId] = selection.groupIds;
    try {
      if (scope.kind === 'group') {
        if (subGroupId) await groupsApi.moveStudentToSubGroup(scope.groupId, moving.id, subGroupId);
        else await groupsApi.moveStudent(scope.groupId, moving.id, groupId);
      } else if (subGroupId) {
        await subGroupsApi.moveStudentToSubGroup(scope.subGroupId, moving.id, subGroupId);
      } else {
        await subGroupsApi.moveStudentToGroup(scope.subGroupId, moving.id, groupId);
      }
      setMoving(null);
      Alert.alert(t('common.success'), t('groupManage.move.done'));
      onChanged();
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.userMessage || t('groupManage.move.failed'));
    }
  };

  const confirmRemove = (s: GroupMember) =>
    Alert.alert(t('groups.removeStudent'), t('groupManage.removeStudentConfirm', { name: fullName(s) }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('groups.remove'),
        style: 'destructive',
        onPress: async () => {
          try {
            if (scope.kind === 'group') await groupsApi.removeStudent(String(scope.groupId), s.id);
            else await subGroupsApi.removeStudent(scope.subGroupId, s.id);
            onChanged();
          } catch (err: any) {
            Alert.alert(t('common.error'), err?.userMessage || t('groups.removeError'));
          }
        },
      },
    ]);

  const actions: SheetAction[] = student
    ? [
        { key: 'profile', label: t('groupManage.studentProfile'), icon: 'person-outline', onPress: () => openProfile(student) },
        ...(showChat
          ? [{ key: 'chat', label: t('groupManage.message'), icon: 'chatbubble-ellipses-outline' as const, onPress: () => openChat(student) }]
          : []),
        ...(canManage
          ? [
              { key: 'move', label: t('groupManage.move.title'), icon: 'swap-horizontal-outline' as const, onPress: () => setMoving(student) },
              { key: 'remove', label: t('groups.removeStudent'), icon: 'person-remove-outline' as const, onPress: () => confirmRemove(student), danger: true },
            ]
          : []),
      ]
    : [];

  return (
    <>
      <ActionSheet visible={!!student} title={name} actions={actions} onClose={onClose} />
      <GroupPickerSheet
        visible={!!moving}
        title={t('groupManage.move.title')}
        confirmLabel={t('groupManage.move.confirm')}
        exclude={exclude}
        onClose={() => setMoving(null)}
        onConfirm={move}
      />
    </>
  );
}

export default StudentActions;
