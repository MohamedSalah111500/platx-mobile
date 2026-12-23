import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../../config';

const SECURE_TOKEN_KEY = 'platx.auth.token';

export async function saveAuthToken(token: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(SECURE_TOKEN_KEY, token, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
    await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN).catch(() => {});
  } catch {
    await AsyncStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, token).catch(() => {});
  }
}

export async function readAuthToken(): Promise<string | null> {
  try {
    const secure = await SecureStore.getItemAsync(SECURE_TOKEN_KEY);
    if (secure) return secure;
  } catch {}

  try {
    const legacy = await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
    if (legacy) {
      await saveAuthToken(legacy).catch(() => {});
      return legacy;
    }
  } catch {}

  return null;
}

export async function clearAuthToken(): Promise<void> {
  await SecureStore.deleteItemAsync(SECURE_TOKEN_KEY).catch(() => {});
  await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN).catch(() => {});
}
