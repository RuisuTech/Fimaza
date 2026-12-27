import { createGuestSeed, GuestDatabase } from '@/data/guestSeed';
import {
  getGuestStorageItem,
  removeGuestStorageItem,
  setGuestStorageItem,
} from '@/lib/guest/guestStorage';

const GUEST_DB_KEY = '@fimaza_guest_db_v1';
export const GUEST_SESSION_KEY = '@fimaza_guest_session';

let cache: GuestDatabase | null = null;
let loadingPromise: Promise<GuestDatabase> | null = null;
let guestModeActive = false;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function setGuestModeActive(active: boolean): void {
  guestModeActive = active;
}

export function isGuestModeActive(): boolean {
  return guestModeActive;
}

export async function loadGuestDb(): Promise<GuestDatabase> {
  if (cache) return cache;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const seed = createGuestSeed();
    try {
      const stored = await getGuestStorageItem(GUEST_DB_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as GuestDatabase;
        cache = { ...seed, ...parsed };
        return cache;
      }
    } catch {}

    cache = seed;
    await setGuestStorageItem(GUEST_DB_KEY, JSON.stringify(cache));
    return cache;
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

export async function ensureGuestDb(): Promise<GuestDatabase> {
  return loadGuestDb();
}

async function persist(db: GuestDatabase): Promise<void> {
  await setGuestStorageItem(GUEST_DB_KEY, JSON.stringify(db));
}

export async function mutateGuestDb<T>(
  mutator: (db: GuestDatabase) => T | Promise<T>,
): Promise<T> {
  const db = await loadGuestDb();
  const snapshot = clone(db);
  try {
    const result = await mutator(db);
    await persist(db);
    return result;
  } catch (error) {
    cache = snapshot;
    throw error;
  }
}

export async function resetGuestDb(): Promise<GuestDatabase> {
  cache = createGuestSeed();
  await persist(cache);
  return cache;
}

export async function clearGuestSession(): Promise<void> {
  await removeGuestStorageItem(GUEST_SESSION_KEY);
}

export function cloneGuestRow<T>(value: T): T {
  return clone(value);
}
