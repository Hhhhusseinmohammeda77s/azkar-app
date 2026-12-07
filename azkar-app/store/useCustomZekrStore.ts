// store/useCustomZekrStore.ts
// إدارة الأذكار المخصصة (إضافة، تعديل، حذف، تجاوز حجم الخط) — Zustand + MMKV

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import type { Zekr } from '@/types/athkar';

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

  // Actions
  addCustomZekr: (category: string, zekr: Omit<Zekr, 'category'>) => void;
  editZekr: (id: string, changes: Partial<Zekr>) => void;
  deleteZekr: (id: string) => void;
  restoreZekr: (id: string) => void;
  restoreAllDeleted: () => void;
  setLocalFontSize: (id: string, size: number) => void;
  resetCategoryCustomizations: (category: string) => void;
  clearStore: () => void;
}

// ─── Helpers — Load from MMKV ─────────────────────────────────

const load = <T>(key: string, fallback: T): T => {
  const saved = storage.getString(key);
  if (!saved) return fallback;
  try { return JSON.parse(saved) as T; } catch { return fallback; }
};

const save = (key: string, value: unknown) =>
  storage.set(key, JSON.stringify(value));

// ─── Store ────────────────────────────────────────────────────

export const useCustomZekrStore = create<CustomZekrState>((set, get) => ({
  customAthkar:      load<Record<string, Zekr>>('customAthkar', {}),
  editedAthkar:      load<Record<string, Partial<Zekr>>>('editedAthkar', {}),
  deletedAthkar:     load<Record<string, boolean>>('deletedAthkar', {}),
  localFontOverrides: load<Record<string, number>>('localFontOverrides', {}),

  addCustomZekr: (category, zekrData) => {
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newZekr: Zekr = { ...zekrData, category };
    const updated = { ...get().customAthkar, [id]: newZekr };
    save('customAthkar', updated);
    set({ customAthkar: updated });
  },

  editZekr: (id, changes) => {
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
    if (id.startsWith('custom-')) {
      // حذف فعلي للأذكار المخصصة
      const updated = { ...get().customAthkar };
      delete updated[id];
      save('customAthkar', updated);
      set({ customAthkar: updated });
    } else {
      // إخفاء الأذكار الأصلية
      const updated = { ...get().deletedAthkar, [id]: true };
      save('deletedAthkar', updated);
      set({ deletedAthkar: updated });
    }
  },

  restoreZekr: (id) => {
    const updated = { ...get().deletedAthkar };
    delete updated[id];
    save('deletedAthkar', updated);
    set({ deletedAthkar: updated });
  },

  restoreAllDeleted: () => {
    storage.remove('deletedAthkar');
    set({ deletedAthkar: {} });
  },

  setLocalFontSize: (id, size) => {
    const updated = { ...get().localFontOverrides, [id]: size };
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

    save('customAthkar', customAthkar);
    save('editedAthkar', editedAthkar);
    save('deletedAthkar', deletedAthkar);
    save('localFontOverrides', localFontOverrides);

    set({
      customAthkar,
      editedAthkar,
      deletedAthkar,
      localFontOverrides,
    });
  },

  clearStore: () => {
    storage.clearAll();
    set({
      customAthkar: {},
      editedAthkar: {},
      deletedAthkar: {},
      localFontOverrides: {},
    });
  },
}));
