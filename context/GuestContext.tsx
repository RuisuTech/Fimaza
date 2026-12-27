import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import { Platform } from 'react-native';
import {
  ensureGuestDb,
  GUEST_SESSION_KEY,
  resetGuestDb,
  setGuestModeActive,
} from '@/lib/guest/guestStore';
import {
  getGuestStorageItem,
  removeGuestStorageItem,
  setGuestStorageItem,
} from '@/lib/guest/guestStorage';

interface GuestContextType {
  isGuestMode: boolean;
  isReady: boolean;
  guestRevision: number;
  enterAsGuest: () => Promise<void>;
  exitGuestMode: () => Promise<void>;
  resetGuestData: () => Promise<void>;
}

const GuestContext = createContext<GuestContextType | undefined>(undefined);

function readGuestFromUrl(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('guest') === 'true';
  } catch {
    return false;
  }
}

function clearGuestParamFromUrl(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('guest')) return;
    url.searchParams.delete('guest');
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(null, '', nextUrl || '/');
  } catch {}
}

export function GuestProvider({ children }: { children: ReactNode }) {
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [guestRevision, setGuestRevision] = useState(0);

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      const urlGuest = readGuestFromUrl();
      let storedGuest = false;
      try {
        storedGuest = (await getGuestStorageItem(GUEST_SESSION_KEY)) === 'true';
      } catch {}

      const shouldUseGuestMode = urlGuest || storedGuest;

      if (urlGuest) {
        await setGuestStorageItem(GUEST_SESSION_KEY, 'true');
        clearGuestParamFromUrl();
      }

      await ensureGuestDb();

      if (!active) return;
      setGuestModeActive(shouldUseGuestMode);
      setIsGuestMode(shouldUseGuestMode);
      setIsReady(true);
    };

    void initialize();

    return () => {
      active = false;
    };
  }, []);

  const enterAsGuest = useCallback(async () => {
    await ensureGuestDb();
    setGuestModeActive(true);
    setIsGuestMode(true);
    await setGuestStorageItem(GUEST_SESSION_KEY, 'true');
  }, []);

  const exitGuestMode = useCallback(async () => {
    setGuestModeActive(false);
    setIsGuestMode(false);
    await removeGuestStorageItem(GUEST_SESSION_KEY);
  }, []);

  const resetGuestData = useCallback(async () => {
    await resetGuestDb();
    setGuestRevision(previous => previous + 1);
  }, []);

  const value = useMemo(
    () => ({
      isGuestMode,
      isReady,
      guestRevision,
      enterAsGuest,
      exitGuestMode,
      resetGuestData,
    }),
    [
      isGuestMode,
      isReady,
      guestRevision,
      enterAsGuest,
      exitGuestMode,
      resetGuestData,
    ],
  );

  return <GuestContext.Provider value={value}>{children}</GuestContext.Provider>;
}

export function useGuest() {
  const context = useContext(GuestContext);
  if (!context) throw new Error('useGuest must be used within GuestProvider');
  return context;
}
