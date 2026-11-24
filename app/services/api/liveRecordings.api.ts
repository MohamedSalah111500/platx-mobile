import { apiClient } from './client';
import { LIVE_RECORDING_URLS, withPagination } from './endpoints';
import type { PaginatedResponse } from '../../types/api.types';
import type { LiveRecording, LiveRecordingAccess, LiveRecordingSummary } from '../../types/live.types';

export const liveRecordingsApi = {
  list: async (page: number, size: number, search?: string): Promise<PaginatedResponse<LiveRecording>> => {
    const { data } = await apiClient.get<{ items?: LiveRecording[]; totalCount?: number }>(
      withPagination(LIVE_RECORDING_URLS.LIST, page, size, search?.trim() || undefined),
    );
    const items = data?.items ?? [];
    return { items, totalCount: Number(data?.totalCount ?? items.length) };
  },

  summary: async (): Promise<LiveRecordingSummary> => {
    const { data } = await apiClient.get<LiveRecordingSummary>(LIVE_RECORDING_URLS.SUMMARY);
    return { count: Number(data?.count ?? 0), totalBytes: Number(data?.totalBytes ?? 0) };
  },

  access: async (id: number, download: boolean): Promise<LiveRecordingAccess> => {
    const { data } = await apiClient.get<LiveRecordingAccess>(LIVE_RECORDING_URLS.ACCESS(id, download));
    return data;
  },

  remove: async (id: number): Promise<void> => {
    await apiClient.delete(LIVE_RECORDING_URLS.DELETE(id));
  },
};
