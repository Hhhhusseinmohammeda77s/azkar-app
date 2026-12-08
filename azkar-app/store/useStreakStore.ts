// store/useStreakStore.ts
// نظام السلسلة والتحليلات — Zustand + MMKV مستقل تماماً

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { loadOwnedValue, saveOwnedValue, removeOwnedValue } from '@/utils/localOwnerStorage';

// ─── MMKV Instance (مستقل عن كل المخازن الأخرى) ──────────────
const storage = createMMKV({ id: 'streak-storage' });

// ─── Date Helpers ─────────────────────────────────────────────
const getTodayString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getDateNDaysAgo = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getYesterdayString = (fromDate?: string): string => {
  const d = fromDate ? new Date(fromDate + 'T12:00:00') : new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getDaysDiff = (dateA: string, dateB: string): number => {
  const a = new Date(dateA + 'T00:00:00');
  const b = new Date(dateB + 'T00:00:00');
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
};

const getLast7DayStrings = (): string[] => {
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    days.push(getDateNDaysAgo(i));
  }
  return days;
};

const ARABIC_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const getDayLabel = (dateStr: string): string => {
  const d = new Date(dateStr + 'T12:00:00');
  return ARABIC_DAYS[d.getDay()];
};

// ─── Prune history to last 90 days ────────────────────────────
const pruneHistory = (
  history: Record<string, { morning: boolean; evening: boolean; sleep: boolean }>
): Record<string, { morning: boolean; evening: boolean; sleep: boolean }> => {
  const cutoff = getDateNDaysAgo(90);
  for (const date in history) {
    if (date < cutoff) {
      delete history[date];
    }
  }
  return history;
};

// ─── Interface ────────────────────────────────────────────────
interface DayCompletion {
  morning: boolean;
  evening: boolean;
  sleep: boolean;
}

interface WeeklyDayStats {
  date: string;
  dayLabel: string;
  completedWards: number;
  completed: boolean;
}

interface WeeklyStats {
  days: WeeklyDayStats[];
  completedWards: number;
  completedDays: number;
  bestDay: WeeklyDayStats | null;
  previousWeek: {
    completedWards: number;
    completedDays: number;
  } | null;
}

interface StreakState {
  currentStreak: number;
  longestStreak: number;
  lastCompletedDate: string | null;
  totalDaysCompleted: number;
  completionHistory: Record<string, DayCompletion>;
  graceUsedDates: string[];
  totalAthkarCount: number;

  // Actions
  markCategoryComplete: (category: 'morning' | 'evening' | 'sleep', date: string) => void;
  addToTotalCount: (count: number) => void;
  checkStreakOnAppOpen: () => void;
  getTodayCompletion: () => DayCompletion;
  getWeeklyData: () => Array<{
    date: string;
    dayLabel: string;
    completed: boolean;
  }>;
  getMonthlyCompletionRate: () => number;
  getWeeklyStats: () => WeeklyStats;
  // استقبال بيانات مدمجة من السحابة مع حفظها في MMKV (setState وحده لا يحفظ)
  hydrateFromCloud: (data: {
    totalAthkarCount: number;
    currentStreak: number;
    longestStreak: number;
    lastCompletedDate: string | null;
    completionHistory: Record<string, DayCompletion>;
    graceUsedDates: string[];
  }) => void;
  clearStore: () => void;
  hydrateForOwner: () => void;
}

// ─── Load from MMKV ───────────────────────────────────────────
const loadFromStorage = (): Partial<StreakState> =>
  loadOwnedValue(storage, 'streakData', {});

const persistToStorage = (data: Partial<StreakState>) => {
  saveOwnedValue(storage, 'streakData', data);
};

// ─── Store ────────────────────────────────────────────────────
const savedData = loadFromStorage();

export const useStreakStore = create<StreakState>((set, get) => ({
  currentStreak: savedData.currentStreak ?? 0,
  longestStreak: savedData.longestStreak ?? 0,
  lastCompletedDate: savedData.lastCompletedDate ?? null,
  totalDaysCompleted: savedData.totalDaysCompleted ?? 0,
  completionHistory: savedData.completionHistory ?? {},
  graceUsedDates: savedData.graceUsedDates ?? [],
  totalAthkarCount: savedData.totalAthkarCount ?? 0,

  checkStreakOnAppOpen: () => {
    const today = getTodayString();
    const { lastCompletedDate, currentStreak, graceUsedDates } = get();

    if (!lastCompletedDate) return; // مستخدم جديد

    const daysDiff = getDaysDiff(lastCompletedDate, today);

    if (daysDiff === 0) return; // نفس اليوم
    if (daysDiff === 1) return; // أمس مكتمل، السلسلة سليمة

    if (daysDiff === 2) {
      // فاته يوم واحد — تحقق من فترة السماح
      const recentWeekDates = getLast7DayStrings();
      const graceUsedThisWeek = graceUsedDates.some(d =>
        recentWeekDates.includes(d)
      );
      if (!graceUsedThisWeek) {
        // تطبيق السماح بصمت
        const newGraceUsed = [...graceUsedDates, lastCompletedDate];
        set({ graceUsedDates: newGraceUsed });
        persistToStorage({ ...get(), graceUsedDates: newGraceUsed });
        return; // السلسلة نجت
      }
    }

    // daysDiff >= 2 (أو السماح مستنفد) — كسر السلسلة
    set({
      currentStreak: 0,
      lastCompletedDate: null,
    });
    persistToStorage({ ...get() });
  },

  markCategoryComplete: (category, date) => {
    set(state => {
      const history = pruneHistory({ ...state.completionHistory });
      const dayRecord = history[date] ?? { morning: false, evening: false, sleep: false };

      // تجنب التسجيل المتكرر
      if (dayRecord[category]) return state;

      history[date] = { ...dayRecord, [category]: true };

      let newStreak = state.currentStreak;
      let newLongest = state.longestStreak;
      let newTotal = state.totalDaysCompleted;
      let newLastCompleted = state.lastCompletedDate;

      // السلسلة والتقدم اليومي يعتمدان على إتمام أذكار الصباح والمساء معاً
      const isDayFullyCompleted = history[date].morning && history[date].evening;
      const wasDayAlreadyCompleted = dayRecord.morning && dayRecord.evening;

      if (isDayFullyCompleted && !wasDayAlreadyCompleted) {
        const yesterday = getYesterdayString(date);
        // فجوة يومين يغطيها السماح: checkStreakOnAppOpen يسجّل lastCompletedDate في
        // graceUsedDates عند تطبيق السماح، فالسلسلة تستمر (قبل الإصلاح كان يعود إلى 1 دائماً)
        const gapDays = state.lastCompletedDate
          ? getDaysDiff(state.lastCompletedDate, date)
          : null;
        const graceCoversGap =
          gapDays === 2 &&
          state.lastCompletedDate !== null &&
          state.graceUsedDates.includes(state.lastCompletedDate);
        const streakContinues =
          state.lastCompletedDate === yesterday ||
          state.lastCompletedDate === date ||
          graceCoversGap;

        newStreak = streakContinues ? state.currentStreak + 1 : 1;
        newLongest = Math.max(newStreak, state.longestStreak);
        newTotal = state.totalDaysCompleted + 1;
        newLastCompleted = date;
      }

      const updated = {
        completionHistory: history,
        currentStreak: newStreak,
        longestStreak: newLongest,
        totalDaysCompleted: newTotal,
        lastCompletedDate: newLastCompleted,
        graceUsedDates: state.graceUsedDates,
        totalAthkarCount: state.totalAthkarCount,
      };

      persistToStorage(updated);
      return updated;
    });
  },

  addToTotalCount: (count: number) => {
    set(state => {
      const newTotal = state.totalAthkarCount + count;
      const updated = { ...state, totalAthkarCount: newTotal };
      persistToStorage(updated);
      return { totalAthkarCount: newTotal };
    });
  },

  getTodayCompletion: (): DayCompletion => {
    const today = getTodayString();
    const { completionHistory } = get();
    return completionHistory[today] ?? { morning: false, evening: false, sleep: false };
  },

  getWeeklyData: () => {
    const { completionHistory } = get();
    const days: Array<{ date: string; dayLabel: string; completed: boolean }> = [];

    const todayVal = new Date();
    const todayDayOfWeek = todayVal.getDay();

    for (let i = 6; i >= 0; i--) {
      const date = getDateNDaysAgo(i);
      const dayRecord = completionHistory[date];
      const dayOfWeekIndex = (todayDayOfWeek - i + 7) % 7;
      days.push({
        date,
        dayLabel: ARABIC_DAYS[dayOfWeekIndex],
        completed: dayRecord?.morning === true && dayRecord?.evening === true,
      });
    }

    return days;
  },

  getWeeklyStats: (): WeeklyStats => {
    const { completionHistory } = get();
    const days: WeeklyDayStats[] = [];
    let completedWards = 0;
    let completedDays = 0;
    let bestDay: WeeklyDayStats | null = null;

    // الأيام مرتبة من الأقدم إلى الأحدث؛ عند التعادل يبقى اليوم الأحدث.
    for (let i = 6; i >= 0; i--) {
      const date = getDateNDaysAgo(i);
      const record = completionHistory[date];
      const wards = Number(record?.morning === true) +
        Number(record?.evening === true) +
        Number(record?.sleep === true);
      const day: WeeklyDayStats = {
        date,
        dayLabel: getDayLabel(date),
        completedWards: wards,
        completed: record?.morning === true && record?.evening === true,
      };
      days.push(day);
      completedWards += wards;
      if (day.completed) completedDays++;
      if (bestDay === null || day.completedWards >= bestDay.completedWards) {
        bestDay = day;
      }
    }

    let previousWards = 0;
    let previousDays = 0;
    let hasPreviousWeekData = false;
    for (let i = 13; i >= 7; i--) {
      const record = completionHistory[getDateNDaysAgo(i)];
      if (!record) continue;
      hasPreviousWeekData = true;
      previousWards += Number(record.morning === true) +
        Number(record.evening === true) +
        Number(record.sleep === true);
      if (record.morning === true && record.evening === true) previousDays++;
    }

    return {
      days,
      completedWards,
      completedDays,
      bestDay,
      previousWeek: hasPreviousWeekData
        ? { completedWards: previousWards, completedDays: previousDays }
        : null,
    };
  },

  getMonthlyCompletionRate: (): number => {
    const { completionHistory } = get();
    let completedDays = 0;

    for (let i = 0; i < 30; i++) {
      const date = getDateNDaysAgo(i);
      const record = completionHistory[date];
      if (record?.morning && record?.evening) {
        completedDays++;
      }
    }

    return Math.round((completedDays / 30) * 100);
  },

  hydrateFromCloud: (data) => {
    const updated = {
      totalAthkarCount: data.totalAthkarCount,
      currentStreak: data.currentStreak,
      longestStreak: data.longestStreak,
      lastCompletedDate: data.lastCompletedDate,
      totalDaysCompleted: get().totalDaysCompleted,
      completionHistory: pruneHistory({ ...data.completionHistory }),
      graceUsedDates: data.graceUsedDates,
    };
    persistToStorage(updated);
    set(updated);
  },

  clearStore: () => {
    removeOwnedValue(storage, 'streakData');
    set({
      currentStreak: 0,
      longestStreak: 0,
      lastCompletedDate: null,
      totalDaysCompleted: 0,
      completionHistory: {},
      graceUsedDates: [],
      totalAthkarCount: 0,
    });
  },

  hydrateForOwner: () => {
    const saved = loadFromStorage();
    set({
      currentStreak: saved.currentStreak ?? 0,
      longestStreak: saved.longestStreak ?? 0,
      lastCompletedDate: saved.lastCompletedDate ?? null,
      totalDaysCompleted: saved.totalDaysCompleted ?? 0,
      completionHistory: saved.completionHistory ?? {},
      graceUsedDates: saved.graceUsedDates ?? [],
      totalAthkarCount: saved.totalAthkarCount ?? 0,
    });
  },
}));

// تصدير دوال التاريخ لاستخدامها في ملفات أخرى
export { getTodayString, getDateNDaysAgo };
