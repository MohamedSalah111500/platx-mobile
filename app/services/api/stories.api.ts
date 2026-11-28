import apiClient from './client';
import { STORIES_URLS } from './endpoints';
import type { Paged } from '../../types/people.types';
import type {
  StoryFeed,
  StoryItem,
  StoryPosters,
  StoryReaction,
  StoryUpload,
  StoryViewer,
} from '../../types/story.types';

export const storiesApi = {
  getFeed: async (): Promise<StoryFeed> => {
    const { data } = await apiClient.get<StoryFeed>(STORIES_URLS.FEED, { silent: true });
    return {
      canPost: !!data?.canPost,
      posters: data?.posters ?? 0,
      authors: Array.isArray(data?.authors) ? data.authors : [],
    };
  },

  create: async (
    file: StoryUpload,
    caption: string,
    durationSeconds: number,
    onProgress: (percent: number) => void,
  ): Promise<StoryItem> => {
    const form = new FormData();
    form.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
    if (caption) form.append('caption', caption);
    form.append('durationSeconds', String(Math.round(durationSeconds)));
    const { data } = await apiClient.post<StoryItem>(STORIES_URLS.FEED, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 0,
      onUploadProgress: (event) => {
        if (event.total) onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      },
    });
    onProgress(100);
    return data;
  },

  view: async (id: number): Promise<void> => {
    await apiClient.post(STORIES_URLS.VIEW(id), null, { silent: true });
  },

  react: async (id: number, reaction: StoryReaction | null): Promise<void> => {
    await apiClient.put(STORIES_URLS.REACTION(id), { reaction }, { silent: true });
  },

  getViewers: async (id: number, page = 1, size = 50): Promise<Paged<StoryViewer>> => {
    const { data } = await apiClient.get<Paged<StoryViewer>>(STORIES_URLS.VIEWERS(id, page, size), { silent: true });
    return { items: data?.items ?? [], totalCount: data?.totalCount ?? 0 };
  },

  remove: async (id: number): Promise<void> => {
    await apiClient.delete(STORIES_URLS.ITEM(id));
  },

  updateSettings: async (posters: StoryPosters): Promise<StoryPosters> => {
    const { data } = await apiClient.put<{ posters: StoryPosters }>(STORIES_URLS.SETTINGS, { posters });
    return data?.posters ?? posters;
  },
};
