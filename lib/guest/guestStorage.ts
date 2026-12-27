import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

function getWebLocalStorage(): Storage | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export async function getGuestStorageItem(key: string): Promise<string | null> {
  const webStorage = getWebLocalStorage();
  if (webStorage) {
    try {
      return webStorage.getItem(key);
    } catch {}
  }
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function setGuestStorageItem(key: string, value: string): Promise<void> {
  const webStorage = getWebLocalStorage();
  if (webStorage) {
    try {
      webStorage.setItem(key, value);
      return;
    } catch {}
  }
  try {
    await AsyncStorage.setItem(key, value);
  } catch {}
}

export async function removeGuestStorageItem(key: string): Promise<void> {
  const webStorage = getWebLocalStorage();
  if (webStorage) {
    try {
      webStorage.removeItem(key);
      return;
    } catch {}
  }
  try {
    await AsyncStorage.removeItem(key);
  } catch {}
}
