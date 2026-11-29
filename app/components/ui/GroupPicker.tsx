import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '@theme/ThemeProvider';
import { spacing } from '@theme/spacing';
import { typography, fontSize } from '@theme/typography';
import { useRTL } from '../../i18n/RTLProvider';
import { groupsApi, GROUP_LOOKUP_SIZE } from '../../services/api/groups.api';
import { SearchPickerSheet, type PickerItem } from './SearchPickerSheet';
import type { GroupOption, GroupSelection } from '../../types/group.types';

export const EMPTY_GROUP_SELECTION: GroupSelection = { groupIds: [], subGroupIds: [] };

const optionKey = (option: GroupOption) => (option.parentGroupId === null ? `g${option.id}` : `s${option.id}`);

const selectionKeys = (selection: GroupSelection) => [
  ...selection.groupIds.map((id) => `g${id}`),
  ...selection.subGroupIds.map((id) => `s${id}`),
];

const keysToSelection = (keys: string[]): GroupSelection => ({
  groupIds: keys.filter((k) => k.startsWith('g')).map((k) => Number(k.slice(1))),
  subGroupIds: keys.filter((k) => k.startsWith('s')).map((k) => Number(k.slice(1))),
});

function arrange(options: GroupOption[]): GroupOption[] {
  const unique = [...new Map(options.map((o) => [optionKey(o), o])).values()];
  const groups = unique.filter((o) => o.parentGroupId === null);
  const shownGroupIds = new Set(groups.map((g) => g.id));
  const nested = groups.flatMap((g) => [g, ...unique.filter((o) => o.parentGroupId === g.id)]);
  const orphans = unique.filter((o) => o.parentGroupId !== null && !shownGroupIds.has(o.parentGroupId));
  return [...nested, ...orphans];
}

interface GroupPickerSheetProps {
  visible: boolean;
  title: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (selection: GroupSelection, picked: GroupOption[]) => void | Promise<void>;
  multiple?: boolean;
  includeSubGroups?: boolean;
  selected?: GroupSelection;
  exclude?: GroupSelection;
  allowEmpty?: boolean;
}

export function GroupPickerSheet({
  visible,
  title,
  confirmLabel,
  onClose,
  onConfirm,
  multiple = false,
  includeSubGroups = true,
  selected = EMPTY_GROUP_SELECTION,
  exclude = EMPTY_GROUP_SELECTION,
  allowEmpty = false,
}: GroupPickerSheetProps) {
  const { t } = useRTL();
  const seen = useRef(new Map<string, GroupOption>());
  const initialKeys = useMemo(() => selectionKeys(selected), [selected]);
  const excludeKeys = useMemo(() => selectionKeys(exclude), [exclude]);

  const search = async (term: string): Promise<PickerItem<string>[]> => {
    const options = arrange(
      await groupsApi.searchOptions(term, {
        includeSubGroups,
        groupIds: selected.groupIds,
        subGroupIds: selected.subGroupIds,
      })
    );
    const shownGroupIds = new Set(options.filter((o) => o.parentGroupId === null).map((o) => o.id));
    return options.map((option) => {
      const key = optionKey(option);
      seen.current.set(key, option);
      const isSubGroup = option.parentGroupId !== null;
      return {
        id: key,
        label: option.name,
        hint: isSubGroup ? t('groupPicker.subGroup') : null,
        indent: isSubGroup && shownGroupIds.has(option.parentGroupId as number),
      };
    });
  };

  const confirm = (keys: string[]) =>
    onConfirm(
      keysToSelection(keys),
      keys.map((k) => seen.current.get(k)).filter((o): o is GroupOption => !!o)
    );

  return (
    <SearchPickerSheet<string>
      visible={visible}
      title={title}
      confirmLabel={confirmLabel}
      onClose={onClose}
      onConfirm={confirm}
      search={search}
      multiple={multiple}
      excludeIds={excludeKeys}
      initialSelected={initialKeys}
      allowEmpty={allowEmpty}
      moreHint={t('groupPicker.typeForMore')}
      pageSize={GROUP_LOOKUP_SIZE}
    />
  );
}

interface GroupPickerFieldProps {
  label: string;
  placeholder: string;
  value: GroupSelection;
  onChange: (value: GroupSelection) => void;
  multiple?: boolean;
  includeSubGroups?: boolean;
  error?: string;
}

export function GroupPickerField({
  label,
  placeholder,
  value,
  onChange,
  multiple = false,
  includeSubGroups = true,
  error,
}: GroupPickerFieldProps) {
  const { theme } = useTheme();
  const { t, isRTL } = useRTL();
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const keys = selectionKeys(value);
  const missing = keys.filter((k) => !(k in names));

  const remember = (options: GroupOption[]) =>
    setNames((prev) => ({ ...prev, ...Object.fromEntries(options.map((o) => [optionKey(o), o.name])) }));

  useEffect(() => {
    if (!missing.length) return;
    const pending = keysToSelection(missing);
    groupsApi
      .searchOptions('', { ...pending, includeSubGroups, size: 1 })
      .then(remember)
      .catch(() => undefined);
  }, [missing.join(',')]);

  const summary = keys.map((k) => names[k]).filter(Boolean).join(isRTL ? '، ' : ', ');
  const text = keys.length ? summary || t('groupPicker.selectedCount', { count: keys.length }) : placeholder;

  const confirm = (selection: GroupSelection, picked: GroupOption[]) => {
    remember(picked);
    onChange(selection);
    setOpen(false);
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: theme.colors.text }]}>{label}</Text>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[
          styles.field,
          {
            backgroundColor: theme.dark ? theme.colors.inputBackground : theme.colors.card,
            borderColor: error ? theme.colors.danger : theme.colors.inputBorder,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[styles.value, { color: keys.length ? theme.colors.inputText : theme.colors.inputPlaceholder }]}
        >
          {text}
        </Text>
        {keys.length ? (
          <TouchableOpacity
            onPress={() => onChange(EMPTY_GROUP_SELECTION)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={t('groupPicker.clear')}
          >
            <Ionicons name="close-circle" size={20} color={theme.colors.textMuted} />
          </TouchableOpacity>
        ) : (
          <Ionicons name="chevron-down" size={18} color={theme.colors.textMuted} />
        )}
      </TouchableOpacity>
      {error ? <Text style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}

      <GroupPickerSheet
        visible={open}
        title={label}
        confirmLabel={t('common.done')}
        onClose={() => setOpen(false)}
        onConfirm={confirm}
        multiple={multiple}
        includeSubGroups={includeSubGroups}
        selected={value}
        allowEmpty
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.md },
  label: { fontSize: fontSize.sm, fontFamily: 'Cairo_600SemiBold', marginBottom: spacing.sm, textAlign: 'left' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 46,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: spacing.lg,
  },
  value: { flex: 1, fontSize: fontSize.base, fontFamily: 'Cairo_400Regular', textAlign: 'left' },
  error: { ...typography.caption, marginTop: spacing.xs },
});

export default GroupPickerField;
