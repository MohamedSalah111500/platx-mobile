import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { spacing, borderRadius } from '../../theme/spacing';
import { Chip } from './Chip';
import { GroupPickerField, EMPTY_GROUP_SELECTION } from './GroupPicker';
import { DateField } from './DateField';
import {
  RESULTS_FILTER_FIELD,
  dayEndIso,
  dayStartIso,
  type ResultsFilterField,
  type ResultsFilterValue,
} from '../../utils/resultsFilter';
import type { GroupSelection } from '../../types/group.types';

const YEARS_BACK = 5;

interface ResultsFilterProps {
  fields?: ResultsFilterField[];
  onChange: (value: ResultsFilterValue) => void;
}

export function ResultsFilter({
  fields = [RESULTS_FILTER_FIELD.Group, RESULTS_FILTER_FIELD.Period],
  onChange,
}: ResultsFilterProps) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<GroupSelection>(EMPTY_GROUP_SELECTION);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [datesKey, setDatesKey] = useState(0);
  const lastEmitted = useRef('{}');

  const hasGroup = fields.includes(RESULTS_FILTER_FIELD.Group);
  const hasPeriod = fields.includes(RESULTS_FILTER_FIELD.Period);
  const hasGroupChoice = group.groupIds.length > 0 || group.subGroupIds.length > 0;
  const active = hasGroupChoice || !!from || !!to;

  const emit = (next: { group: GroupSelection; from: string | null; to: string | null }) => {
    const value: ResultsFilterValue = {
      groupId: next.group.groupIds[0] ?? null,
      subGroupId: next.group.subGroupIds[0] ?? null,
      from: dayStartIso(next.from),
      to: dayEndIso(next.to),
    };
    const signature = JSON.stringify(Object.fromEntries(Object.entries(value).filter(([, v]) => v != null)));
    if (signature === lastEmitted.current) return;
    lastEmitted.current = signature;
    onChange(value);
  };

  const changeGroup = (value: GroupSelection) => {
    setGroup(value);
    emit({ group: value, from, to });
  };

  const changeFrom = (value: string | null) => {
    setFrom(value);
    emit({ group, from: value, to });
  };

  const changeTo = (value: string | null) => {
    setTo(value);
    emit({ group, from, to: value });
  };

  const clear = () => {
    setGroup(EMPTY_GROUP_SELECTION);
    setFrom(null);
    setTo(null);
    setDatesKey((k) => k + 1);
    emit({ group: EMPTY_GROUP_SELECTION, from: null, to: null });
  };

  const earliestYear = new Date().getFullYear() - YEARS_BACK;

  return (
    <View style={styles.container}>
      <View style={styles.toggles}>
        <Chip
          label={t('resultsFilter.filter')}
          icon={open ? 'chevron-up' : 'options-outline'}
          active={active}
          onPress={() => setOpen((v) => !v)}
        />
        {active ? <Chip label={t('resultsFilter.clear')} icon="close" onPress={clear} /> : null}
      </View>
      {open ? (
        <View style={[styles.panel, { backgroundColor: theme.colors.card }]}>
          {hasGroup ? (
            <GroupPickerField
              label={t('resultsFilter.group')}
              placeholder={t('resultsFilter.allGroups')}
              value={group}
              onChange={changeGroup}
            />
          ) : null}
          {hasPeriod ? (
            <View key={datesKey} style={styles.dates}>
              <View style={styles.date}>
                <DateField label={t('resultsFilter.from')} value={from} onChange={changeFrom} earliestYear={earliestYear} clearable />
              </View>
              <View style={styles.date}>
                <DateField label={t('resultsFilter.to')} value={to} onChange={changeTo} earliestYear={earliestYear} clearable />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  toggles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  panel: { borderRadius: borderRadius.lg, padding: spacing.md, paddingBottom: 0 },
  dates: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  date: { flexGrow: 1, flexBasis: 280 },
});

export default ResultsFilter;
