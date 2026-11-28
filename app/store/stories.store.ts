import { create } from 'zustand';
import { storiesApi } from '../services/api/stories.api';
import type { StoryAuthor, StoryFeed, StoryItem, StoryPosters, StoryReaction } from '../types/story.types';

export const STORY_LINKS_FRESH_MS = 90 * 60 * 1000;

export const storiesOwner = (userId: string, domain: string | null) => `${userId}@${domain ?? ''}`;

interface StoriesState {
  owner: string | null;
  feed: StoryFeed | null;
  loadedAt: number;
  load: (owner: string) => Promise<StoryFeed | null>;
  prune: () => void;
  sort: () => void;
  markSeen: (storyId: number) => void;
  setReaction: (storyId: number, reaction: StoryReaction | null) => void;
  removeStory: (storyId: number) => void;
  setPosters: (posters: StoryPosters) => Promise<void>;
}

let inFlight: { owner: string; request: Promise<StoryFeed | null> } | null = null;

export const isStoryExpired = (story: StoryItem, now = Date.now()) => new Date(story.expiresAt).getTime() <= now;

export function pruneAuthors(authors: StoryAuthor[], now = Date.now()): StoryAuthor[] {
  return authors
    .map((author) => {
      const stories = author.stories.filter((story) => !isStoryExpired(story, now));
      return stories.length === author.stories.length
        ? author
        : { ...author, stories, allSeen: stories.every((story) => story.seen) };
    })
    .filter((author) => author.stories.length > 0);
}

function mapStory(authors: StoryAuthor[], storyId: number, change: (story: StoryItem) => StoryItem | null): StoryAuthor[] {
  return authors
    .map((author) => {
      if (!author.stories.some((story) => story.id === storyId)) return author;
      const stories = author.stories
        .map((story) => (story.id === storyId ? change(story) : story))
        .filter((story): story is StoryItem => story !== null);
      return { ...author, stories, allSeen: stories.every((story) => story.seen) };
    })
    .filter((author) => author.stories.length > 0);
}

export const useStoriesStore = create<StoriesState>()((set, get) => {
  const updateAuthors = (change: (authors: StoryAuthor[]) => StoryAuthor[]) => {
    const feed = get().feed;
    if (feed) set({ feed: { ...feed, authors: change(feed.authors) } });
  };

  return {
    owner: null,
    feed: null,
    loadedAt: 0,

    load: (owner) => {
      if (inFlight?.owner === owner) return inFlight.request;
      if (get().owner !== owner) set({ owner, feed: null, loadedAt: 0 });
      const request = storiesApi
        .getFeed()
        .then((feed) => {
          if (get().owner !== owner) return null;
          const fresh = { ...feed, authors: pruneAuthors(feed.authors) };
          set({ feed: fresh, loadedAt: Date.now() });
          return fresh;
        })
        .catch(() => (get().owner === owner ? get().feed : null))
        .finally(() => {
          if (inFlight?.request === request) inFlight = null;
        });
      inFlight = { owner, request };
      return request;
    },

    prune: () => updateAuthors((authors) => pruneAuthors(authors)),

    sort: () =>
      updateAuthors((authors) =>
        [...authors].sort((a, b) => Number(b.isMe) - Number(a.isMe) || Number(a.allSeen) - Number(b.allSeen)),
      ),

    markSeen: (storyId) => updateAuthors((authors) => mapStory(authors, storyId, (story) => ({ ...story, seen: true }))),

    setReaction: (storyId, reaction) =>
      updateAuthors((authors) => mapStory(authors, storyId, (story) => ({ ...story, myReaction: reaction }))),

    removeStory: (storyId) => updateAuthors((authors) => mapStory(authors, storyId, () => null)),

    setPosters: async (posters) => {
      const feed = get().feed;
      if (!feed || feed.posters === posters) return;
      const previous = feed.posters;
      set({ feed: { ...feed, posters } });
      try {
        await storiesApi.updateSettings(posters);
      } catch (error) {
        const current = get().feed;
        if (current) set({ feed: { ...current, posters: previous } });
        throw error;
      }
    },
  };
});
