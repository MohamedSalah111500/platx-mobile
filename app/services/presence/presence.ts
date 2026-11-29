import { useEffect, useSyncExternalStore } from 'react';
import apiClient from '../api/client';
import { PRESENCE_URLS } from '../api/endpoints';
import { useAuthStore } from '../../store/auth.store';

export interface UserPresence {
  userId: string;
  online: boolean;
  lastSeenAt: string | null;
}

const STALE_AFTER_MS = 5 * 60_000;
const BATCH_DELAY_MS = 50;
const MAX_IDS_PER_REQUEST = 100;
const TRACKED_ROLES = ['admin', 'staff', 'student'];

const states = new Map<string, UserPresence>();
const fetchedAt = new Map<string, number>();
const listeners = new Set<() => void>();
const pending = new Set<string>();
let batchTimer: ReturnType<typeof setTimeout> | null = null;

const canTrack = (): boolean => {
  const roles = useAuthStore.getState().user?.roles;
  return Array.isArray(roles) && roles.some((role) => TRACKED_ROLES.includes(String(role).toLowerCase()));
};

useAuthStore.subscribe((state, previous) => {
  if (state.user?.userId === previous.user?.userId) return;
  states.clear();
  fetchedAt.clear();
  pending.clear();
});

const notify = () => listeners.forEach((listener) => listener());

const fetchBatch = async (ids: string[]) => {
  try {
    const { data } = await apiClient.get<UserPresence[]>(PRESENCE_URLS.GET, {
      params: { userIds: ids },
      silent: true,
      paramsSerializer: { indexes: null },
    });
    (Array.isArray(data) ? data : []).forEach((row) => states.set(row.userId.toLowerCase(), row));
    notify();
  } catch {
    ids.forEach((id) => fetchedAt.delete(id));
  }
};

const request = (key: string) => {
  if (Date.now() - (fetchedAt.get(key) ?? 0) <= STALE_AFTER_MS || !canTrack()) return;
  fetchedAt.set(key, Date.now());
  pending.add(key);
  if (batchTimer) return;
  batchTimer = setTimeout(() => {
    batchTimer = null;
    const ids = [...pending];
    pending.clear();
    for (let start = 0; start < ids.length; start += MAX_IDS_PER_REQUEST) {
      fetchBatch(ids.slice(start, start + MAX_IDS_PER_REQUEST));
    }
  }, BATCH_DELAY_MS);
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function usePresence(userId?: string | null): UserPresence | null {
  const key = userId ? userId.toLowerCase() : null;
  useEffect(() => {
    if (key) request(key);
  }, [key]);
  return useSyncExternalStore(subscribe, () => (key ? states.get(key) ?? null : null));
}
