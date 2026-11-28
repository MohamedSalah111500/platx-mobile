import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { spacing, borderRadius } from '../../theme/spacing';
import { groupsApi } from '../../services/api/groups.api';
import { Chip } from './Chip';
import { SelectField } from './SelectField';
import { DateField } from './DateField';
import {
  RESULTS_FILTER_FIELD,
  dayEndIso,
  dayStartIso,
  type ResultsFilterField,
  type ResultsFilterValue,
} from '../../utils/resultsFilter';

const ALL_GROUPS = '';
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
  const [groups, setGroups] = useState<{ value: string; label: string }[]>([]);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);

  const hasGroup = fields.includes(RESULTS_FILTER_FIELD.Group);
  const hasPeriod = fields.includes(RESULTS_FILTER_FIELD.Period);
  const active = !!groupId || !!from || !!to;

  useEffect(() => {
    if (!hasGroup) return;
    groupsApi
      .getLookup()
      .then((items) => setGroups(items.map((g) => ({ value: String(g.id), label: g.name }))))
      .catch(() => setGroups([]));
  }, [hasGroup]);

  const emit = (next: { groupId: string | null; from: string | null; to: string | null }) =>
    onChange({
      groupId: next.groupId ? Number(next.groupId) : null,
      from: dayStartIso(next.from),
      to: dayEndIso(next.to),
    });

  const changeGroup = (value: string) => {
    const next = value === ALL_GROUPS ? null : value;
    setGroupId(next);
    emit({ groupId: next, from, to });
  };

  const changeFrom = (value: string | null) => {
    setFrom(value);
    emit({ groupId, from: value, to });
  };

  const changeTo = (value: string | null) => {
    setTo(value);
    emit({ groupId, from, to: value });
  };

  const clear = () => {
    setGroupId(null);
    setFrom(null);
    setTo(null);
    emit({ groupId: null, from: null, to: null });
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
            <SelectField
              label={t('resultsFilter.group')}
              placeholder={t('resultsFilter.allGroups')}
              value={groupId}
              options={[{ value: ALL_GROUPS, label: t('resultsFilter.allGroups') }, ...groups]}
              onChange={changeGroup}
            />
          ) : null}
          {hasPeriod ? (
            <View style={styles.dates}>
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
