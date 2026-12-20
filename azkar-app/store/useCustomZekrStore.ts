// store/useCustomZekrStore.ts
// إدارة الأذكار المخصصة (إضافة، تعديل، حذف، تجاوز حجم الخط) — Zustand + MMKV

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import type { Zekr } from '@/types/athkar';
import { useTasbeehStore } from './useTasbeehStore';
import { usePreferenceStore } from './usePreferenceStore';

import { loadOwnedValue, saveOwnedValue, removeOwnedValue } from '@/utils/localOwnerStorage';
import { localDayString } from '@/utils/readerMode';

// ─── MMKV Instance ────────────────────────────────────────────
const storage = createMMKV({ id: 'custom-zekr-storage' });

// ─── State Interface ──────────────────────────────────────────

export interface CustomZekrState {
  // أذكار مضافة يدوياً من المستخدم
  customAthkar: Record<string, Zekr>;

  // تعديلات على أذكار الـ JSON الأصلية (key = `json-${category}-${index}`)
  editedAthkar: Record<string, Partial<Zekr>>;

  // أذكار محذوفة (مخفية) من الـ JSON الأصلي
  deletedAthkar: Record<string, boolean>;

  // حجم خط مخصص لذكر بعينه (يتغلب على الـ global)
  localFontOverrides: Record<string, number>;

  // Wave 3 (Toast undo): آخر ذكر محذوف مع عدّ اليوم — في الذاكرة فقط،
  // لأن نافذة التراجع 5 ثوانٍ. FINDING-05: تلتقط أيضًا المفضلة وموضع الترتيب.
  lastDeleted: { id: string; zekr: Zekr | null; progress: number; wasCompleted: boolean; wasFavorite: boolean; favoriteIndex: number; fontSize: number | undefined; orderCategory: string | null; orderIndex: number; day: string } | null;

  // Actions
  addCustomZekr: (category: string, zekr: Omit<Zekr, 'category'>) => void;
  editZekr: (id: string, changes: Partial<Zekr>) => void;
  deleteZekr: (id: string) => void;
  restoreZekr: (id: string) => void;
  restoreAllDeleted: () => void;
  setLocalFontSize: (id: string, size: number) => void;
  // BH2-02: "افتراضي" must delete the override so the zekr follows later
  // global font-size changes; pinning the current global size froze it.
  clearLocalFontSize: (id: string) => void;
  resetCategoryCustomizations: (category: string) => void;
  clearStore: () => void;
  hydrateForOwner: () => void;
  restoreFromBackup: (data: CustomizationsBackup) => void;
}

export type CustomizationsBackup = Pick<CustomZekrState,
  'customAthkar' | 'editedAthkar' | 'deletedAthkar' | 'localFontOverrides'>;

// ─── Helpers — Load from MMKV ─────────────────────────────────

const load = <T>(key: string, fallback: T): T =>
  loadOwnedValue(storage, key, fallback);

const save = (key: string, value: unknown) =>
  saveOwnedValue(storage, key, value);

const removeProgressForIds = (ids: string[]) => {
  useTasbeehStore.getState().removeProgressForIds(ids);
};

const removeReferencesForIds = (ids: string[]) => {
  usePreferenceStore.getState().removeReferencesForIds(ids);
};

// ─── Store ────────────────────────────────────────────────────
export const useCustomZekrStore = create<CustomZekrState>((set, get) => ({
  customAthkar:      load<Record<string, Zekr>>('customAthkar', {}),
  editedAthkar:      load<Record<string, Partial<Zekr>>>('editedAthkar', {}),
  deletedAthkar:     load<Record<string, boolean>>('deletedAthkar', {}),
  localFontOverrides: load<Record<string, number>>('localFontOverrides', {}),
  lastDeleted: null,

  addCustomZekr: (category, zekrData) => {
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newZekr: Zekr = { ...zekrData, category };
    const updated = { ...get().customAthkar, [id]: newZekr };
    save('customAthkar', updated);
    set({ customAthkar: updated });
  },

  editZekr: (id, changes) => {
    const existing = id.startsWith('custom-') ? get().customAthkar[id] : undefined;
    if (typeof changes.count === 'number' && changes.count > 0) {
      useTasbeehStore.getState().reconcileTargetCount(id, changes.count);
    }
    if (id.startsWith('custom-')) {
      // تعديل ذكر مخصص مباشرة
      const existing = get().customAthkar[id];
      if (!existing) return;
      const updated = { ...get().customAthkar, [id]: { ...existing, ...changes } };
      save('customAthkar', updated);
      set({ customAthkar: updated });
    } else {
      // تعديل ذكر أصلي → يُخزن في editedAthkar
      const updated = { ...get().editedAthkar, [id]: { ...(get().editedAthkar[id] ?? {}), ...changes } };
      save('editedAthkar', updated);
      set({ editedAthkar: updated });
    }
  },

  deleteZekr: (id) => {
    const localFontOverrides = { ...get().localFontOverrides };
    const fontSize = localFontOverrides[id];
    delete localFontOverrides[id];
    save('localFontOverrides', localFontOverrides);
    // Wave 3 (undo) + FINDING-05: التقط المفضلة وموضع الترتيب قبل الحذف.
    const pref = usePreferenceStore.getState();
    const wasFavorite = pref.favorites.includes(id);
    const favoriteIndex = pref.favorites.indexOf(id);
    let orderCategory: string | null = null;
    let orderIndex = -1;
    for (const [category, order] of Object.entries(pref.customOrders)) {
      const idx = order.indexOf(id);
      if (idx !== -1) { orderCategory = category; orderIndex = idx; break; }
    }
    removeReferencesForIds([id]);
    // يوم جديد قبل الالتقاط: عدّ أمس لا يُلقط منسوباً لليوم.
    useTasbeehStore.getState().checkAndResetIfNewDay();
    // Wave 3 (undo): التقط السجل وعدّ اليوم قبل الحذف، ليعيدهما التراجع.
    const progress = useTasbeehStore.getState().getProgress(id);
    const wasCompleted = useTasbeehStore.getState().isCompleted(id);
    const zekr = id.startsWith('custom-') ? get().customAthkar[id] ?? null : null;
    const lastDeleted = { id, zekr, progress, wasCompleted, wasFavorite, favoriteIndex, fontSize, orderCategory, orderIndex, day: localDayString(new Date()) };
    removeProgressForIds([id]);

    if (id.startsWith('custom-')) {
      // حذف فعلي للأذكار المخصصة — السجل محفوظ في lastDeleted للتراجع.
      const updated = { ...get().customAthkar };
      delete updated[id];
      save('customAthkar', updated);
      set({ customAthkar: updated, localFontOverrides, lastDeleted });
    } else {
      // إخفاء الأذكار الأصلية
      const updated = { ...get().deletedAthkar, [id]: true };
      save('deletedAthkar', updated);
      set({ deletedAthkar: updated, localFontOverrides, lastDeleted });
    }
  },

  restoreZekr: (id) => {
    const snapshot = get().lastDeleted;
    if (snapshot && snapshot.id === id) {
      const localFontOverrides = { ...get().localFontOverrides };
      if (snapshot.fontSize !== undefined) localFontOverrides[id] = snapshot.fontSize;
      save('localFontOverrides', localFontOverrides);
      if (snapshot.zekr) {
        // ذكر مخصص: أعد السجل إلى customAthkar.
        const customAthkar = { ...get().customAthkar, [id]: snapshot.zekr };
        save('customAthkar', customAthkar);
        set({ customAthkar, localFontOverrides, lastDeleted: null });
      } else {
        // ذكر أصلي: ألغِ إخفاءه.
        const updated = { ...get().deletedAthkar };
        delete updated[id];
        save('deletedAthkar', updated);
        set({ deletedAthkar: updated, localFontOverrides, lastDeleted: null });
      }
      // السجل يعود دائماً؛ تقدّم يوم سابق لا يعود منسوباً لليوم.
      useTasbeehStore.getState().restoreProgress(id, snapshot.progress, snapshot.wasCompleted, snapshot.day);
      // FINDING-05: أعد المفضلة وموضع الترتيب أيضًا.
      usePreferenceStore.getState().restoreReferences(id, snapshot.wasFavorite, snapshot.orderCategory, snapshot.orderIndex, snapshot.favoriteIndex);
      return;
    }
    // احتياطي: إلغاء إخفاء ذكر أصلي حُذف قبل وجود اللقطة.
    const updated = { ...get().deletedAthkar };
    delete updated[id];
    save('deletedAthkar', updated);
    set({ deletedAthkar: updated });
  },

  restoreAllDeleted: () => {
    removeOwnedValue(storage, 'deletedAthkar');
    set({ deletedAthkar: {} });
  },

  setLocalFontSize: (id, size) => {
    const updated = { ...get().localFontOverrides, [id]: size };
    save('localFontOverrides', updated);
    set({ localFontOverrides: updated });
  },

  clearLocalFontSize: (id) => {
    const updated = { ...get().localFontOverrides };
    if (!(id in updated)) return;
    delete updated[id];
    save('localFontOverrides', updated);
    set({ localFontOverrides: updated });
  },

  resetCategoryCustomizations: (category) => {
    const customAthkar = { ...get().customAthkar };
    const customIdsToDelete: string[] = [];
    Object.entries(customAthkar).forEach(([id, zekr]) => {
      if (zekr.category === category) {
        customIdsToDelete.push(id);
        delete customAthkar[id];
      }
    });

    const editedAthkar = { ...get().editedAthkar };
    const jsonPrefix = `json-${category}-`;
    Object.keys(editedAthkar).forEach((id) => {
      if (id.startsWith(jsonPrefix)) {
        delete editedAthkar[id];
      }
    });

    const deletedAthkar = { ...get().deletedAthkar };
    Object.keys(deletedAthkar).forEach((id) => {
      if (id.startsWith(jsonPrefix)) {
        delete deletedAthkar[id];
      }
    });

    const localFontOverrides = { ...get().localFontOverrides };
    Object.keys(localFontOverrides).forEach((id) => {
      if (id.startsWith(jsonPrefix) || customIdsToDelete.includes(id)) {
        delete localFontOverrides[id];
      }
    });

    removeReferencesForIds([
      ...Object.keys(get().editedAthkar).filter((id) => id.startsWith(jsonPrefix)),
      ...Object.keys(get().deletedAthkar).filter((id) => id.startsWith(jsonPrefix)),
      ...customIdsToDelete,
    ]);
    removeProgressForIds([
      ...Object.keys(get().editedAthkar).filter((id) => id.startsWith(jsonPrefix)),
      ...Object.keys(get().deletedAthkar).filter((id) => id.startsWith(jsonPrefix)),
      ...customIdsToDelete,
    ]);

    save('customAthkar', customAthkar);
    save('editedAthkar', editedAthkar);
    save('deletedAthkar', deletedAthkar);
    save('localFontOverrides', localFontOverrides);

    set({
      customAthkar,
      editedAthkar,
      deletedAthkar,
      localFontOverrides,
      lastDeleted: null,
    });
  },

  clearStore: () => {
    removeReferencesForIds([
      ...Object.keys(get().customAthkar),
      ...Object.keys(get().editedAthkar),
      ...Object.keys(get().deletedAthkar),
      ...Object.keys(get().localFontOverrides),
    ]);
    removeProgressForIds([
      ...Object.keys(get().customAthkar),
      ...Object.keys(get().editedAthkar),
      ...Object.keys(get().deletedAthkar),
      ...Object.keys(get().localFontOverrides),
    ]);
    ['customAthkar', 'editedAthkar', 'deletedAthkar', 'localFontOverrides'].forEach((key) =>
      removeOwnedValue(storage, key)
    );
    set({
      customAthkar: {},
      editedAthkar: {},
      deletedAthkar: {},
      localFontOverrides: {},
      lastDeleted: null,
    });
  },

  hydrateForOwner: () => {
    set({
      lastDeleted: null,
      customAthkar: load('customAthkar', {}),
      editedAthkar: load('editedAthkar', {}),
      deletedAthkar: load('deletedAthkar', {}),
      localFontOverrides: load('localFontOverrides', {}),
    });
  },

  // Persist the validated snapshot directly: generated IDs and one-by-one delete
  // actions would lose custom IDs, progress, favorites, and font overrides.
  restoreFromBackup: (data) => {
    save('customAthkar', data.customAthkar);
    save('editedAthkar', data.editedAthkar);
    save('deletedAthkar', data.deletedAthkar);
    save('localFontOverrides', data.localFontOverrides);
    set({ ...data, lastDeleted: null });
  },
}));
