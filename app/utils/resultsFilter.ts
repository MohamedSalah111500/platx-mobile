export const RESULTS_FILTER_FIELD = {
  Group: 'group',
  Period: 'period',
} as const;

export type ResultsFilterField = (typeof RESULTS_FILTER_FIELD)[keyof typeof RESULTS_FILTER_FIELD];

export interface ResultsFilterValue {
  groupId?: number | null;
  subGroupId?: number | null;
  from?: string | null;
  to?: string | null;
}

export interface ResultsQuery extends ResultsFilterValue {
  search?: string;
  page: number;
  size: number;
}

function localDay(date: string, end: boolean): string {
  const [year, month, day] = date.split('-').map(Number);
  const value = end
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
  return value.toISOString();
}

export function dayStartIso(date: string | null): string | null {
  return date ? localDay(date, false) : null;
}

export function dayEndIso(date: string | null): string | null {
  return date ? localDay(date, true) : null;
}

export function resultsQueryParams(query: ResultsQuery): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  for (const [key, raw] of Object.entries(query)) {
    if (raw !== null && raw !== undefined && raw !== '') params[key] = raw;
  }
  return params;
}
