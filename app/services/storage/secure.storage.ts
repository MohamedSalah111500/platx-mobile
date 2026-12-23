import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../../config';
import { saveAuthToken, readAuthToken, clearAuthToken } from './token.storage';

export const secureStorage = {
  async saveToken(token: string): Promise<void> {
    await saveAuthToken(token);
  },

  async getToken(): Promise<string | null> {
    return await readAuthToken();
  },

  async removeToken(): Promise<void> {
    await clearAuthToken();
  },

  async saveUserData(user: object): Promise<void> {
    const { token: _token, ...rest } = user as { token?: unknown };
    await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(rest));
  },

  async getUserData<T>(): Promise<T | null> {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    return data ? JSON.parse(data) : null;
  },

  async removeUserData(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
  },

  async clearAll(): Promise<void> {
    await clearAuthToken();
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.CURRENT_USER,
      STORAGE_KEYS.USER_ROLES,
    ]);
  },
};

export default secureStorage;
