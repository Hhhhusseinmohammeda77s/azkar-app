// فصل بيانات كل حساب (والزائر) محلياً مع ترحيل بيانات الإصدارات السابقة مرة واحدة.
import { createMMKV } from 'react-native-mmkv';

const authStorage = createMMKV({ id: 'auth-storage' });
const OWNER_KEY = 'localDataOwner';
let owner: string | null = authStorage.getString(OWNER_KEY) ?? null;

export const getLocalDataOwner = (): string | null => owner;

// حدّ جلسة المالك: كل تبديل حساب يرفع الجيل، فتُرفض الأفعال المؤجلة
// (تأكيد حذف/تراجع Toast/تنبيه/كتابة مرساة) الملتقطة في جلسة سابقة
// عند لحظة تنفيذها، ولو بقيت الشاشة مركّبة عبر التبديل.
let ownerGeneration = 0;
export const getOwnerGeneration = (): number => ownerGeneration;
export const getOwnerSession = (): { owner: string; generation: number } => ({
  owner: owner ?? 'guest',
  generation: ownerGeneration,
});

export const getOwnedStorageKey = (key: string): string =>
  owner ? `owner:${owner}:${key}` : key;

export const loadOwnedValue = <T>(
  storage: { getString: (key: string) => string | undefined; set: (key: string, value: string) => void; remove: (key: string) => void },
  key: string,
  fallback: T
): T => {
  const ownedKey = getOwnedStorageKey(key);
  const saved = storage.getString(ownedKey) ?? storage.getString(key);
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
  const saved = storage.getString(ownedKey) ?? storage.getString(key);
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

/** كتابة/حذف بمالك ملتقط قبل await: تبديل حساب أثناء الانتظار لا ينقل
 *  لقطة صاحبها إلى مفتاح الحساب الجديد (طبقة ٣). */
export const saveOwnedStringFor = (
  storage: { set: (key: string, value: string) => void },
  ownerId: string,
  key: string,
  value: string
): void => {
  storage.set(`owner:${ownerId}:${key}`, value);
};

export const removeOwnedValueFor = (
  storage: { remove: (key: string) => void },
  ownerId: string,
  key: string
): void => {
  storage.remove(`owner:${ownerId}:${key}`);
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
  // المفتاح العاري القديم أيضاً، وإلا ورثته القراءة التالية وبعث المحذوف.
  if (owner) storage.remove(key);
};

export const setLocalDataOwner = (userId: string | null): boolean => {
  const nextOwner = userId ?? 'guest';
  if (owner === nextOwner) return false;
  owner = nextOwner;
  ownerGeneration++;
  authStorage.set(OWNER_KEY, nextOwner);
  return true;
};
