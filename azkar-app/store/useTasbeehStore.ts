// store/useTasbeehStore.ts
// إدارة تقدم المستخدم اليومي — Zustand + MMKV v4

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { getTodayDateString } from '@/utils/athkarHelpers';
import { useCustomZekrStore } from './useCustomZekrStore';
import { useStreakStore } from './useStreakStore';

// ─── MMKV Instance (v4 API) ───────────────────────────────────

const storage = createMMKV({ id: 'tasbeeh-storage' });

// ─── قراءة البيانات المحفوظة ──────────────────────────────────

const loadDailyProgress = (): Record<string, number> => {
  const saved = storage.getString('dailyProgress');
  if (!saved) return {};
  try {
    return JSON.parse(saved) as Record<string, number>;
  } catch {
    return {};
  }
};

const loadLastResetDate = (): string => {
  return storage.getString('lastResetDate') ?? getTodayDateString();
};

const loadCompletedToday = (): string[] => {
  const saved = storage.getString('completedToday');
  if (!saved) return [];
  try {
    return JSON.parse(saved) as string[];
  } catch {
    return [];
  }
};

const loadCategoryVisits = (): Record<string, number> => {
  const saved = storage.getString('categoryVisits');
  if (!saved) return {};
  try {
    return JSON.parse(saved) as Record<string, number>;
  } catch {
    return {};
  }
};

const loadLastEntryTimestamp = (): Record<string, number> => {
  const saved = storage.getString('lastEntryTimestamp');
  if (!saved) return {};
  try {
    return JSON.parse(saved) as Record<string, number>;
  } catch {
    return {};
  }
};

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
    storage.set('dailyProgress', JSON.stringify({}));
    storage.set('completedToday', JSON.stringify([]));
    storage.set('lastResetDate', today);
  }

  return {
    dailyProgress: initialProgress,
    lastResetDate: needsReset ? today : savedDate,
    completedToday: initialCompleted,
    categoryVisits: initialCategoryVisits,
    lastEntryTimestamp: initialLastEntryTimestamp,

    incrementCount: (id: string, targetCount: number) => {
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

      storage.set('dailyProgress', JSON.stringify(updatedProgress));
      storage.set('completedToday', JSON.stringify(updatedCompleted));

      set({
        dailyProgress: updatedProgress,
        completedToday: updatedCompleted,
      });
    },

    incrementVisit: (category: string) => {
      const { categoryVisits, lastEntryTimestamp } = get();
      const newVisits = { ...categoryVisits, [category]: (categoryVisits[category] ?? 0) + 1 };
      const newTimestamps = { ...lastEntryTimestamp, [category]: Date.now() };
      
      storage.set('categoryVisits', JSON.stringify(newVisits));
      storage.set('lastEntryTimestamp', JSON.stringify(newTimestamps));
      
      set({ categoryVisits: newVisits, lastEntryTimestamp: newTimestamps });
    },

    resetDaily: () => {
      const today = getTodayDateString();
      storage.set('dailyProgress', JSON.stringify({}));
      storage.set('completedToday', JSON.stringify([]));
      storage.set('lastResetDate', today);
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
      
      storage.set('dailyProgress', JSON.stringify(newProgress));
      storage.set('completedToday', JSON.stringify(newCompleted));
      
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
      storage.clearAll();
      set({
        dailyProgress: {},
        lastResetDate: getTodayDateString(),
        completedToday: [],
        categoryVisits: {},
        lastEntryTimestamp: {},
      });
    },
  };
});
