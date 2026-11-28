export enum StoryMediaType {
  Image = 0,
  Video = 1,
}

export enum StoryReaction {
  Like = 1,
  Love = 2,
}

export enum StoryPosters {
  Owner = 0,
  OwnerAndStaff = 1,
  Everyone = 2,
}

export enum StoryAuthorRole {
  Owner = 0,
  Staff = 1,
  Student = 2,
}

export interface StoryItem {
  id: number;
  mediaType: StoryMediaType;
  mediaUrl: string;
  caption: string | null;
  durationSeconds: number;
  createdAt: string;
  expiresAt: string;
  seen: boolean;
  myReaction: StoryReaction | null;
  viewsCount: number | null;
}

export interface StoryAuthor {
  userId: string;
  name: string;
  photo: string | null;
  role: StoryAuthorRole;
  isMe: boolean;
  allSeen: boolean;
  stories: StoryItem[];
}

export interface StoryFeed {
  canPost: boolean;
  posters: StoryPosters;
  authors: StoryAuthor[];
}

export interface StoryViewer {
  userId: string;
  name: string;
  photo: string | null;
  reaction: StoryReaction | null;
  viewedAt: string;
}

export interface StoryUpload {
  uri: string;
  name: string;
  type: string;
}

export const STORY_LIMITS = {
  imageBytes: 10 * 1024 * 1024,
  videoBytes: 50 * 1024 * 1024,
  videoSeconds: 30,
  captionLength: 250,
  imageSeconds: 5,
} as const;
