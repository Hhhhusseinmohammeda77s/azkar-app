// فصل بيانات كل حساب (والزائر) محلياً مع ترحيل بيانات الإصدارات السابقة مرة واحدة.
import { createMMKV } from 'react-native-mmkv';

const authStorage = createMMKV({ id: 'auth-storage' });
const OWNER_KEY = 'localDataOwner';
let owner: string | null = authStorage.getString(OWNER_KEY) ?? null;

export const getLocalDataOwner = (): string | null => owner;

export const getOwnedStorageKey = (key: string): string =>
  owner ? `owner:${owner}:${key}` : key;

export const loadOwnedValue = <T>(
  storage: { getString: (key: string) => string | undefined; set: (key: string, value: string) => void; remove: (key: string) => void },
  key: string,
  fallback: T
): T => {
  const ownedKey = getOwnedStorageKey(key);
  const saved = storage.getString(ownedKey) ?? (owner ? undefined : storage.getString(key));
  if (!saved) return fallback;
  try {
    const parsed = JSON.parse(saved) as T;
    if (owner) {
      storage.set(ownedKey, saved);
      storage.remove(key);
    }
    return parsed;
  } catch {
    return fallback;
  }
};

const readOwnedString = (
  storage: { getString: (key: string) => string | undefined; set: (key: string, value: string) => void; remove: (key: string) => void },
  key: string
): string | undefined => {
  const ownedKey = getOwnedStorageKey(key);
  const saved = storage.getString(ownedKey) ?? (owner ? undefined : storage.getString(key));
  if (saved !== undefined && owner) {
    storage.set(ownedKey, saved);
    storage.remove(key);
  }
  return saved;
};

export const loadOwnedString = (
  storage: { getString: (key: string) => string | undefined; set: (key: string, value: string) => void; remove: (key: string) => void },
  key: string,
  fallback: string
): string => readOwnedString(storage, key) ?? fallback;

export const saveOwnedString = (
  storage: { set: (key: string, value: string) => void },
  key: string,
  value: string
): void => {
  storage.set(getOwnedStorageKey(key), value);
};

export const saveOwnedValue = (
  storage: { set: (key: string, value: string) => void; remove: (key: string) => void },
  key: string,
  value: unknown
): void => {
  storage.set(getOwnedStorageKey(key), JSON.stringify(value));
};

export const removeOwnedValue = (
  storage: { remove: (key: string) => void },
  key: string
): void => {
  storage.remove(getOwnedStorageKey(key));
};

export const setLocalDataOwner = (userId: string | null): boolean => {
  const nextOwner = userId ?? 'guest';
  if (owner === nextOwner) return false;
  owner = nextOwner;
  authStorage.set(OWNER_KEY, nextOwner);
  return true;
};
