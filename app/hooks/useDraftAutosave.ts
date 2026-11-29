import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

const INTERVAL_MS = 30000;

const isFinalRejection = (err: any): boolean => {
  const status = err?.status;
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429;
};

interface Options<T> {
  payload: T;
  enabled: boolean;
  paused: boolean;
  send: (payload: T) => Promise<void>;
}

export function useDraftAutosave<T>({ payload, enabled, paused, send }: Options<T>) {
  const payloadRef = useRef(payload);
  const sendRef = useRef(send);
  const enabledRef = useRef(enabled);
  const pausedRef = useRef(paused);
  const savedRef = useRef<string | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const haltedRef = useRef(false);
  const rejectedRef = useRef(false);
  const queuedRef = useRef(false);

  payloadRef.current = payload;
  sendRef.current = send;
  enabledRef.current = enabled;
  pausedRef.current = paused;

  const flush = useCallback(function flushDraft(force = false) {
    if (!enabledRef.current || (pausedRef.current && !force) || haltedRef.current || rejectedRef.current) return;
    if (inFlightRef.current) {
      if (!queuedRef.current) {
        queuedRef.current = true;
        inFlightRef.current.then(() => {
          queuedRef.current = false;
          flushDraft(force);
        });
      }
      return;
    }
    const current = payloadRef.current;
    const snapshot = JSON.stringify(current);
    if (snapshot === savedRef.current) return;
    inFlightRef.current = sendRef
      .current(current)
      .then(() => {
        savedRef.current = snapshot;
      })
      .catch(err => {
        if (isFinalRejection(err)) rejectedRef.current = true;
      })
      .finally(() => {
        inFlightRef.current = null;
      });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    savedRef.current = JSON.stringify(payloadRef.current);
    const timer = setInterval(() => flush(), INTERVAL_MS);
    return () => clearInterval(timer);
  }, [enabled, flush]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background' || state === 'inactive') flush(true);
    });
    return () => sub.remove();
  }, [flush]);

  useFocusEffect(useCallback(() => () => flush(true), [flush]));

  const halt = useCallback(async () => {
    haltedRef.current = true;
    await inFlightRef.current;
  }, []);

  const resume = useCallback((saved?: T) => {
    if (saved !== undefined) {
      savedRef.current = JSON.stringify(saved);
      rejectedRef.current = false;
    }
    haltedRef.current = false;
  }, []);

  return { halt, resume };
}
