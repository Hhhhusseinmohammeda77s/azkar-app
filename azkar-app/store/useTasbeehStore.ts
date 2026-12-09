// store/useTasbeehStore.ts
// إدارة تقدم المستخدم اليومي — Zustand + MMKV v4

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { getTodayDateString } from '@/utils/athkarHelpers';
import { useCustomZekrStore } from './useCustomZekrStore';
import { useStreakStore } from './useStreakStore';
import { loadOwnedValue, loadOwnedString, saveOwnedValue, saveOwnedString, removeOwnedValue } from '@/utils/localOwnerStorage';

// ─── MMKV Instance (v4 API) ───────────────────────────────────

const storage = createMMKV({ id: 'tasbeeh-storage' });

// ─── قراءة البيانات المحفوظة ──────────────────────────────────

const loadDailyProgress = (): Record<string, number> =>
  loadOwnedValue(storage, 'dailyProgress', {});

const loadLastResetDate = (): string =>
  loadOwnedString(storage, 'lastResetDate', getTodayDateString());

const loadCompletedToday = (): string[] =>
  loadOwnedValue(storage, 'completedToday', []);

const loadCategoryVisits = (): Record<string, number> =>
  loadOwnedValue(storage, 'categoryVisits', {});

const loadLastEntryTimestamp = (): Record<string, number> =>
  loadOwnedValue(storage, 'lastEntryTimestamp', {});

// ─── Interface ────────────────────────────────────────────────

interface TasbeehState {
  dailyProgress: Record<string, number>;
  lastResetDate: string;
  completedToday: string[];
  categoryVisits: Record<string, number>;
  lastEntryTimestamp: Record<string, number>;
  incrementCount: (id: string, targetCount: number) => void;
  incrementVisit: (category: string) => void;
  resetDaily: () => void;
  resetCategoryProgress: (category: string) => void;
  checkAndResetIfNewDay: () => void;
  getProgress: (id: string) => number;
  isCompleted: (id: string) => boolean;
  clearStore: () => void;
  hydrateForOwner: () => void;
  removeProgressForIds: (ids: string[]) => void;
  // Wave 3 (Toast undo): put back a zekr's saved today-count after a delete+undo.
  restoreProgress: (id: string, count: number) => void;
}

// ─── Store ────────────────────────────────────────────────────

export const useTasbeehStore = create<TasbeehState>((set, get) => {
  const savedDate = loadLastResetDate();
  const today = getTodayDateString();
  const needsReset = savedDate !== today;

  const initialProgress = needsReset ? {} : loadDailyProgress();
  const initialCompleted = needsReset ? [] : loadCompletedToday();
  const initialCategoryVisits = loadCategoryVisits();
  const initialLastEntryTimestamp = loadLastEntryTimestamp();

  if (needsReset) {
    saveOwnedValue(storage, 'dailyProgress', {});
    saveOwnedValue(storage, 'completedToday', []);
    saveOwnedString(storage, 'lastResetDate', today);
  }

  return {
    dailyProgress: initialProgress,
    lastResetDate: needsReset ? today : savedDate,
    completedToday: initialCompleted,
    categoryVisits: initialCategoryVisits,
    lastEntryTimestamp: initialLastEntryTimestamp,

    incrementCount: (id: string, targetCount: number) => {
      get().checkAndResetIfNewDay();
      const { dailyProgress, completedToday } = get();
      const currentCount = dailyProgress[id] ?? 0;
      if (currentCount >= targetCount) return;

      const newCount = currentCount + 1;
      const updatedProgress = { ...dailyProgress, [id]: newCount };

      let updatedCompleted = [...completedToday];
      if (newCount >= targetCount && !completedToday.includes(id)) {
        updatedCompleted = [...completedToday, id];
        // عدّاد إجمالي الأذكار المكتملة (كان ميتاً: لا أحد ينادي addToTotalCount فبقي 0 دائماً)
        useStreakStore.getState().addToTotalCount(1);
      }

      saveOwnedValue(storage, 'dailyProgress', updatedProgress);
      saveOwnedValue(storage, 'completedToday', updatedCompleted);

      set({
        dailyProgress: updatedProgress,
        completedToday: updatedCompleted,
      });
    },

    incrementVisit: (category: string) => {
      const { categoryVisits, lastEntryTimestamp } = get();
      const newVisits = { ...categoryVisits, [category]: (categoryVisits[category] ?? 0) + 1 };
      const newTimestamps = { ...lastEntryTimestamp, [category]: Date.now() };
      
      saveOwnedValue(storage, 'categoryVisits', newVisits);
      saveOwnedValue(storage, 'lastEntryTimestamp', newTimestamps);
      
      set({ categoryVisits: newVisits, lastEntryTimestamp: newTimestamps });
    },

    resetDaily: () => {
      const today = getTodayDateString();
      saveOwnedValue(storage, 'dailyProgress', {});
      saveOwnedValue(storage, 'completedToday', []);
      saveOwnedString(storage, 'lastResetDate', today);
      set({ dailyProgress: {}, completedToday: [], lastResetDate: today });
    },

    resetCategoryProgress: (category: string) => {
      const { dailyProgress, completedToday } = get();
      
      // 1. الأذكار الأصلية بصيغة json-category-index
      const prefix = `json-${category}-`;
      
      // 2. الأذكار المخصصة التابعة لهذه الفئة
      const customAthkar = useCustomZekrStore.getState().customAthkar;
      const customIds = Object.entries(customAthkar)
        .filter(([, zekr]) => zekr.category === category)
        .map(([id]) => id);

      const newProgress = { ...dailyProgress };
      
      // حذف تقدم الأذكار الأصلية
      Object.keys(newProgress).forEach(key => {
        if (key.startsWith(prefix)) {
          delete newProgress[key];
        }
      });

      // حذف تقدم الأذكار المخصصة
      customIds.forEach(id => {
        delete newProgress[id];
      });
      
      // حذف حالة الإتمام
      const newCompleted = completedToday.filter(key => 
        !key.startsWith(prefix) && !customIds.includes(key)
      );
      
      saveOwnedValue(storage, 'dailyProgress', newProgress);
      saveOwnedValue(storage, 'completedToday', newCompleted);
      
      set({ dailyProgress: newProgress, completedToday: newCompleted });
    },

    checkAndResetIfNewDay: () => {
      const { lastResetDate, resetDaily } = get();
      const today = getTodayDateString();
      if (lastResetDate !== today) {
        resetDaily();
      }
    },

    getProgress: (id: string): number => {
      return get().dailyProgress[id] ?? 0;
    },

    isCompleted: (id: string): boolean => {
      return get().completedToday.includes(id);
    },

    clearStore: () => {
      ['dailyProgress', 'completedToday', 'lastResetDate', 'categoryVisits', 'lastEntryTimestamp']
        .forEach((key) => removeOwnedValue(storage, key));
      set({
        dailyProgress: {},
        lastResetDate: getTodayDateString(),
        completedToday: [],
        categoryVisits: {},
        lastEntryTimestamp: {},
      });
    },

    removeProgressForIds: (ids) => {
      const idsToRemove = new Set(ids);
      const dailyProgress = Object.fromEntries(
        Object.entries(get().dailyProgress).filter(([id]) => !idsToRemove.has(id))
      );
      const completedToday = get().completedToday.filter((id) => !idsToRemove.has(id));
      saveOwnedValue(storage, 'dailyProgress', dailyProgress);
      saveOwnedValue(storage, 'completedToday', completedToday);
      set({ dailyProgress, completedToday });
    },

    restoreProgress: (id, count) => {
      if (count <= 0) return;
      const dailyProgress = { ...get().dailyProgress, [id]: count };
      saveOwnedValue(storage, 'dailyProgress', dailyProgress);
      set({ dailyProgress });
    },

    hydrateForOwner: () => {
      const today = getTodayDateString();
      const savedDate = loadLastResetDate();
      const isCurrentDay = savedDate === today;
      set({
        dailyProgress: isCurrentDay ? loadDailyProgress() : {},
        completedToday: isCurrentDay ? loadCompletedToday() : [],
        lastResetDate: today,
        categoryVisits: loadCategoryVisits(),
        lastEntryTimestamp: loadLastEntryTimestamp(),
      });
      if (!isCurrentDay) {
        saveOwnedValue(storage, 'dailyProgress', {});
        saveOwnedValue(storage, 'completedToday', []);
      }
      saveOwnedString(storage, 'lastResetDate', today);
    },
  };
});
