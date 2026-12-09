import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type BiometricKind = 'face' | 'fingerprint' | 'other';

export type SavedLogin = { userName: string; password: string; tenantId?: string };

const SECURE_KEY = 'platx.biometricLogin';
const PREFERENCE_KEY = 'platx.biometricPreference';

type Preference = 'declined' | 'wanted';

let candidate: SavedLogin | null = null;
let autoPromptAllowed = true;

export function takeAutoPrompt(): boolean {
  const allowed = autoPromptAllowed;
  autoPromptAllowed = false;
  return allowed;
}

export function suppressAutoPrompt() {
  autoPromptAllowed = false;
}

export async function getBiometricKind(): Promise<BiometricKind | null> {
  try {
    const [hasHardware, enrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    if (!hasHardware || !enrolled) return null;
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'face';
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return 'fingerprint';
    return 'other';
  } catch {
    return null;
  }
}

export function biometricMethodKey(kind: BiometricKind | null): string {
  if (kind === 'face') return 'biometric.faceId';
  if (kind === 'fingerprint') return 'biometric.fingerprint';
  return 'biometric.generic';
}

export async function getSavedLogin(): Promise<SavedLogin | null> {
  try {
    const raw = await SecureStore.getItemAsync(SECURE_KEY);
    return raw ? (JSON.parse(raw) as SavedLogin) : null;
  } catch {
    return null;
  }
}

export async function saveLogin(login: SavedLogin): Promise<void> {
  await SecureStore.setItemAsync(SECURE_KEY, JSON.stringify(login), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  await AsyncStorage.removeItem(PREFERENCE_KEY);
}

export async function clearSavedLogin(): Promise<void> {
  await SecureStore.deleteItemAsync(SECURE_KEY).catch(() => {});
}

async function getPreference(): Promise<Preference | null> {
  return (await AsyncStorage.getItem(PREFERENCE_KEY).catch(() => null)) as Preference | null;
}

export async function setPreference(preference: Preference): Promise<void> {
  await AsyncStorage.setItem(PREFERENCE_KEY, preference).catch(() => {});
}

export function rememberPasswordLogin(login: SavedLogin) {
  candidate = login;
}

export type CandidateAction = 'none' | 'saved' | 'offer';

export async function resolveCandidate(): Promise<{ action: CandidateAction; login: SavedLogin | null }> {
  const login = candidate;
  candidate = null;
  if (!login) return { action: 'none', login: null };
  const [saved, kind, preference] = await Promise.all([getSavedLogin(), getBiometricKind(), getPreference()]);
  if (!kind) return { action: 'none', login: null };
  if (saved && saved.userName.toLowerCase() !== login.userName.toLowerCase()) return { action: 'offer', login };
  if (saved || preference === 'wanted') {
    await saveLogin(login);
    return { action: preference === 'wanted' && !saved ? 'saved' : 'none', login };
  }
  if (preference === 'declined') return { action: 'none', login: null };
  return { action: 'offer', login };
}

export async function authenticate(promptMessage: string, cancelLabel: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel,
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}
