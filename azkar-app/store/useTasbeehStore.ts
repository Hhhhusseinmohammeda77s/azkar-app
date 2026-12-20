// store/useTasbeehStore.ts
// إدارة تقدم المستخدم اليومي — Zustand + MMKV v4

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { getTodayDateString } from '@/utils/athkarHelpers';
import { useCustomZekrStore } from './useCustomZekrStore';
import { useStreakStore } from './useStreakStore';
import { loadOwnedValue, loadOwnedString, saveOwnedValue, saveOwnedString, removeOwnedValue } from '@/utils/localOwnerStorage';
import { applyDecrement, applyIncrement, shouldRestoreDeletedProgress, type CountTransition } from '@/utils/readerMode';
import { useReaderStore } from './useReaderStore';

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
  // نتيجة القبول الفعلية: الاهتزاز/الإعلان/إيصال التراجع تُبنى عليها لا على لقطة رسم.
  incrementCount: (id: string, targetCount: number) => CountTransition;
  decrementCount: (id: string, targetCount: number) => CountTransition;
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
  restoreProgress: (id: string, count: number, wasCompleted: boolean, snapshotDay?: string) => void;
  reconcileTargetCount: (id: string, targetCount: number) => void;
  restoreFromBackup: (data: TasbeehBackup) => void;
}

export type TasbeehBackup = Pick<TasbeehState,
  'dailyProgress' | 'lastResetDate' | 'completedToday' | 'categoryVisits' | 'lastEntryTimestamp'>;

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
      const transition = applyIncrement(currentCount, targetCount);
      if (!transition.accepted) return transition;

      const newCount = transition.countAfter;
      const updatedProgress = { ...dailyProgress, [id]: newCount };

      const updatedCompleted = newCount >= targetCount && !completedToday.includes(id)
        ? [...completedToday, id]
        : completedToday;
      useStreakStore.getState().addToTotalCount(1);

      saveOwnedValue(storage, 'dailyProgress', updatedProgress);
      saveOwnedValue(storage, 'completedToday', updatedCompleted);

      set({
        dailyProgress: updatedProgress,
        completedToday: updatedCompleted,
      });
      return transition;
    },

    decrementCount: (id: string, targetCount: number) => {
      // تراجع عن عدّة واحدة (زر التراجع المرئي في القارئ).
      get().checkAndResetIfNewDay();
      const { dailyProgress, completedToday } = get();
      const currentCount = dailyProgress[id] ?? 0;
      const transition = applyDecrement(currentCount, targetCount);
      if (!transition.accepted) return transition;
      const newCount = transition.countAfter;
      const updatedProgress = { ...dailyProgress };
      if (newCount > 0) updatedProgress[id] = newCount;
      else delete updatedProgress[id];
      const updatedCompleted = newCount >= targetCount
        ? completedToday
        : completedToday.filter((completedId) => completedId !== id);
      useStreakStore.getState().addToTotalCount(-1);
      saveOwnedValue(storage, 'dailyProgress', updatedProgress);
      saveOwnedValue(storage, 'completedToday', updatedCompleted);
      set({ dailyProgress: updatedProgress, completedToday: updatedCompleted });
      return transition;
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
      useReaderStore.getState().clearLastCounted();
      const today = getTodayDateString();
      saveOwnedValue(storage, 'dailyProgress', {});
      saveOwnedValue(storage, 'completedToday', []);
      saveOwnedString(storage, 'lastResetDate', today);
      set({ dailyProgress: {}, completedToday: [], lastResetDate: today });
    },

    resetCategoryProgress: (category: string) => {
      // إيصال عدّة من الفئة المصفَّرة يموت مع تصفيرها، لا زر تراجع ميت.
      useReaderStore.getState().clearLastCounted({ category });
      get().checkAndResetIfNewDay();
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
      const ward = category === 'أذكار الصباح' ? 'morning'
        : category === 'أذكار المساء' ? 'evening'
          : category === 'أذكار النوم' ? 'sleep' : null;
      if (ward) useStreakStore.getState().unmarkCategoryComplete(ward, getTodayDateString());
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
      useReaderStore.getState().clearLastCounted();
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
      ids.forEach((id) => useReaderStore.getState().clearLastCounted({ id }));
      const idsToRemove = new Set(ids);
      const dailyProgress = Object.fromEntries(
        Object.entries(get().dailyProgress).filter(([id]) => !idsToRemove.has(id))
      );
      const completedToday = get().completedToday.filter((id) => !idsToRemove.has(id));
      saveOwnedValue(storage, 'dailyProgress', dailyProgress);
      saveOwnedValue(storage, 'completedToday', completedToday);
      set({ dailyProgress, completedToday });
    },

    restoreProgress: (id, count, wasCompleted, snapshotDay) => {
      if (count <= 0) return;
      get().checkAndResetIfNewDay();
      // تقدّم محذوف أمس لا يُنسب لليوم بعد منتصف الليل.
      if (snapshotDay !== undefined && !shouldRestoreDeletedProgress(snapshotDay, getTodayDateString())) return;
      const dailyProgress = { ...get().dailyProgress, [id]: count };
      const completedToday = wasCompleted && !get().completedToday.includes(id)
        ? [...get().completedToday, id]
        : get().completedToday;
      saveOwnedValue(storage, 'dailyProgress', dailyProgress);
      saveOwnedValue(storage, 'completedToday', completedToday);
      set({ dailyProgress, completedToday });
    },

    reconcileTargetCount: (id, targetCount) => {
      useReaderStore.getState().clearLastCounted({ id });
      get().checkAndResetIfNewDay();
      const { dailyProgress, completedToday } = get();
      const currentCount = dailyProgress[id] ?? 0;
      if (currentCount === 0 && !completedToday.includes(id)) return;
      const newCount = Math.min(currentCount, targetCount);
      const isComplete = newCount >= targetCount;
      const newProgress = { ...dailyProgress };
      if (newCount > 0) newProgress[id] = newCount;
      else delete newProgress[id];
      const newCompleted = isComplete
        ? completedToday.includes(id) ? completedToday : [...completedToday, id]
        : completedToday.filter((completedId) => completedId !== id);
      saveOwnedValue(storage, 'dailyProgress', newProgress);
      saveOwnedValue(storage, 'completedToday', newCompleted);
      set({ dailyProgress: newProgress, completedToday: newCompleted });
    },

    hydrateForOwner: () => {
      useReaderStore.getState().clearLastCounted();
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

    restoreFromBackup: (data) => {
      useReaderStore.getState().clearLastCounted();
      saveOwnedValue(storage, 'dailyProgress', data.dailyProgress);
      saveOwnedString(storage, 'lastResetDate', data.lastResetDate);
      saveOwnedValue(storage, 'completedToday', data.completedToday);
      saveOwnedValue(storage, 'categoryVisits', data.categoryVisits);
      saveOwnedValue(storage, 'lastEntryTimestamp', data.lastEntryTimestamp);
      set({
        dailyProgress: data.dailyProgress,
        lastResetDate: data.lastResetDate,
        completedToday: data.completedToday,
        categoryVisits: data.categoryVisits,
        lastEntryTimestamp: data.lastEntryTimestamp,
      });
    },
  };
});
