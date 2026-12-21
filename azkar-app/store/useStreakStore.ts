// store/useStreakStore.ts
// إحصاءات محلية صادقة: اليوم المكتمل = الصباح + المساء.

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { loadOwnedValue, saveOwnedValue, removeOwnedValue } from '@/utils/localOwnerStorage';
import {
  calculateStreakStrength, isFullDay, isPartialDay, type DayCompletion,
} from '@/utils/streakMath';

export { calculateStreakStrength, dayScore, type DayCompletion } from '@/utils/streakMath';

const storage = createMMKV({ id: 'streak-storage' });
const ARABIC_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MAX_YESTERDAY_REPAIRS_PER_MONTH = 2;

export const toLocalDateString = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getTodayString = (): string => toLocalDateString(new Date());

export const getDateNDaysAgo = (n: number): string => {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - n);
  return toLocalDateString(date);
};

export const getDateNDaysBefore = (dateString: string, n: number): string => {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() - n);
  return toLocalDateString(date);
};

const getDayLabel = (dateString: string): string =>
  ARABIC_DAYS[new Date(`${dateString}T12:00:00`).getDay()];

const pruneHistory = (history: Record<string, DayCompletion>): Record<string, DayCompletion> => {
  const cutoff = getDateNDaysAgo(365);
  return Object.fromEntries(Object.entries(history).filter(([date]) => date >= cutoff));
};

const getGraceKey = (dateString: string): string => dateString.slice(0, 7);

const getCurrentStreakState = (
  history: Record<string, DayCompletion>,
  graceUsedDates: string[],
  today: string,
) => {
  let currentStreak = 0;
  let lastCompletedDate: string | null = null;
  for (let i = 0; i <= 365; i++) {
    const date = getDateNDaysBefore(today, i);
    if (isFullDay(history[date])) {
      lastCompletedDate ??= date;
      currentStreak++;
      continue;
    }
    if (i === 0) continue;
    if (graceUsedDates.includes(date)) continue;
    break;
  }
  return { currentStreak, lastCompletedDate };
};

export const isGraceAvailable = (graceUsedDates: string[], today = getTodayString()): boolean =>
  !graceUsedDates.some((date) => getGraceKey(date) === getGraceKey(today));

export type DayCompletionStatus = 'empty' | 'partial' | 'complete';

export interface WeeklyDay {
  date: string;
  dayLabel: string;
  morning: boolean;
  evening: boolean;
  sleep: boolean;
  completed: boolean;
  partial: boolean;
  status: DayCompletionStatus;
}

interface WeeklyDayStats extends WeeklyDay {
  completedWards: number;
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
  firstUseDate: string | null;
  completionHistory: Record<string, DayCompletion>;
  graceUsedDates: string[];
  // إعلان استهلاك سماح لم يُقرأ بعد (تاريخ اليوم المحمي) — محلي فقط،
  // لا يدخل النسخة الاحتياطية ولا المزامنة.
  graceNoticeFor: string | null;
  repairedYesterdayDates: string[];
  totalAthkarCount: number;
  // إيصالات دمج فترات ضيف في هذا الحساب: مجموع العدّات يُضاف مرة واحدة.
  guestMergeReceipts: string[];

  markCategoryComplete: (category: 'morning' | 'evening' | 'sleep', date: string) => void;
  unmarkCategoryComplete: (category: 'morning' | 'evening' | 'sleep', date: string) => void;
  addToTotalCount: (count: number) => void;
  checkStreakOnAppOpen: () => void;
  getTodayCompletion: () => DayCompletion;
  getWeeklyData: () => WeeklyDay[];
  getMonthlyCompletionRate: () => number;
  getMonthlyStats: () => { completedDays: number; elapsedDays: number; rate: number };
  getStreakStrength: () => number;
  getGraceStatus: () => { available: boolean; usedDate: string | null; explanation: string };
  getYesterdayRepairStatus: () => {
    canRepair: boolean;
    alreadyCompleted: boolean;
    graceUsedForYesterday: boolean;
    usedThisMonth: number;
    remainingThisMonth: number;
    reason: string | null;
  };
  repairYesterday: () => boolean;
  dismissGraceNotice: () => void;
  getWeeklyStats: () => WeeklyStats;
  // firstUseDate والإصلاحات محليان حتى يُضافا إلى مخطط المزامنة.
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
  restoreFromBackup: (data: StreakBackup) => void;
}

export type StreakBackup = Pick<StreakState,
  'currentStreak' | 'longestStreak' | 'lastCompletedDate' | 'firstUseDate' |
  'completionHistory' | 'graceUsedDates' | 'repairedYesterdayDates' | 'totalAthkarCount'>;

interface PersistedStreakData {
  currentStreak?: number;
  longestStreak?: number;
  lastCompletedDate?: string | null;
  firstUseDate?: string | null;
  completionHistory?: Record<string, DayCompletion>;
  graceUsedDates?: string[];
  graceNoticeFor?: string | null;
  repairedYesterdayDates?: string[];
  totalAthkarCount?: number;
  guestMergeReceipts?: string[];
}

const loadFromStorage = (): PersistedStreakData =>
  loadOwnedValue<PersistedStreakData>(storage, 'streakData', {});

const initialSavedData = loadFromStorage();
const initialFirstUseDate = initialSavedData.firstUseDate ?? getTodayString();

export const useStreakStore = create<StreakState>((set, get) => {
  const persist = (state: StreakState) => {
    saveOwnedValue(storage, 'streakData', {
      currentStreak: state.currentStreak,
      longestStreak: state.longestStreak,
      lastCompletedDate: state.lastCompletedDate,
      firstUseDate: state.firstUseDate,
      completionHistory: state.completionHistory,
      graceUsedDates: state.graceUsedDates,
      graceNoticeFor: state.graceNoticeFor,
      repairedYesterdayDates: state.repairedYesterdayDates,
      totalAthkarCount: state.totalAthkarCount,
      guestMergeReceipts: state.guestMergeReceipts,
    });
  };

  const update = (changes: Partial<StreakState>) => {
    set(changes);
    persist(get());
  };

  return {
    currentStreak: initialSavedData.currentStreak ?? 0,
    longestStreak: initialSavedData.longestStreak ?? 0,
    lastCompletedDate: initialSavedData.lastCompletedDate ?? null,
    firstUseDate: initialFirstUseDate,
    completionHistory: initialSavedData.completionHistory ?? {},
    graceUsedDates: initialSavedData.graceUsedDates ?? [],
    graceNoticeFor: initialSavedData.graceNoticeFor ?? null,
    repairedYesterdayDates: initialSavedData.repairedYesterdayDates ?? [],
    totalAthkarCount: initialSavedData.totalAthkarCount ?? 0,
    guestMergeReceipts: initialSavedData.guestMergeReceipts ?? [],

    checkStreakOnAppOpen: () => {
      const today = getTodayString();
      const state = get();
      if (!state.firstUseDate || state.firstUseDate > today) {
        update({ firstUseDate: today });
        return;
      }
      if (!state.lastCompletedDate) return;

      const lastCompletedDate = state.lastCompletedDate;
      if (lastCompletedDate >= today) return;
      const yesterday = getDateNDaysBefore(today, 1);
      if (lastCompletedDate === yesterday) return;

      const missedDate = getDateNDaysBefore(today, 1);
      const graceAlreadyRecorded = state.graceUsedDates.includes(missedDate);
      const nextDayIsRecorded = isFullDay(state.completionHistory[missedDate]);
      if (
        lastCompletedDate === getDateNDaysBefore(today, 2) &&
        !nextDayIsRecorded &&
        (graceAlreadyRecorded || isGraceAvailable(state.graceUsedDates, today))
      ) {
        // يحمي السماح سلسلة الأمس حتى إكمال اليوم؛ لا يضيف يومًا مكتملًا
        // وهميًا. والاستهلاك يُعلَن لا يحدث صامتًا: إشعار يبقى حتى يُقرأ.
        if (!graceAlreadyRecorded) {
          update({
            graceUsedDates: [...state.graceUsedDates, missedDate],
            graceNoticeFor: missedDate,
          });
        }
        return;
      }

      update({ currentStreak: 0, lastCompletedDate: null });
    },

    markCategoryComplete: (category, date) => {
      const state = get();
      const today = getTodayString();
      if (date > today) return;
      const dayRecord = state.completionHistory[date] ?? {
        morning: false,
        evening: false,
        sleep: false,
      };
      if (dayRecord[category]) return;

      const history = pruneHistory({
        ...state.completionHistory,
        [date]: { ...dayRecord, [category]: true },
      });
      const { currentStreak, lastCompletedDate } = getCurrentStreakState(history, state.graceUsedDates, today);

      update({
        firstUseDate: state.firstUseDate && state.firstUseDate <= today
          ? state.firstUseDate
          : today,
        completionHistory: history,
        currentStreak,
        longestStreak: Math.max(state.longestStreak, currentStreak),
        lastCompletedDate,
      });
    },

    unmarkCategoryComplete: (category, date) => {
      const state = get();
      const dayRecord = state.completionHistory[date];
      if (!dayRecord?.[category]) return;
      const history = {
        ...state.completionHistory,
        [date]: { ...dayRecord, [category]: false },
      };
      const { currentStreak, lastCompletedDate } = getCurrentStreakState(history, state.graceUsedDates, getTodayString());
      update({ completionHistory: history, currentStreak, lastCompletedDate });
    },

    addToTotalCount: (count) => {
      update({ totalAthkarCount: Math.max(0, get().totalAthkarCount + count) });
    },

    getTodayCompletion: () =>
      get().completionHistory[getTodayString()] ?? { morning: false, evening: false, sleep: false },

    getWeeklyData: () => {
      const history = get().completionHistory;
      const days: WeeklyDay[] = [];
      for (let i = 6; i >= 0; i--) {
        const date = getDateNDaysAgo(i);
        const record = history[date];
        days.push({
          date,
          dayLabel: getDayLabel(date),
          morning: record?.morning === true,
          evening: record?.evening === true,
          sleep: record?.sleep === true,
          completed: isFullDay(record),
          partial: isPartialDay(record),
          status: isFullDay(record) ? 'complete' : isPartialDay(record) ? 'partial' : 'empty',
        });
      }
      return days;
    },

    getMonthlyStats: () => {
      const { completionHistory, firstUseDate } = get();
      const today = getTodayString();
      const monthStart = `${today.slice(0, 8)}01`;
      if (!firstUseDate || firstUseDate > today || monthStart > today) {
        return { completedDays: 0, elapsedDays: 0, rate: 0 };
      }

      const start = firstUseDate > monthStart ? firstUseDate : monthStart;
      const elapsedDays = Number(today.slice(8)) - Number(start.slice(8)) + 1;
      let completedDays = 0;
      for (let i = 0; i < elapsedDays; i++) {
        if (isFullDay(completionHistory[getDateNDaysBefore(today, i)])) completedDays++;
      }
      return {
        completedDays,
        elapsedDays,
        rate: Math.round((completedDays / elapsedDays) * 100),
      };
    },

    getMonthlyCompletionRate: () => get().getMonthlyStats().rate,

    getStreakStrength: () => calculateStreakStrength(get().completionHistory, getTodayString(), get().firstUseDate),

    getGraceStatus: () => {
      const today = getTodayString();
      const usedDate = get().graceUsedDates.find(
        (date) => getGraceKey(date) === getGraceKey(today),
      ) ?? null;
      return {
        available: usedDate === null,
        usedDate,
        explanation: 'يوم سماح واحد كل شهر يحمي السلسلة عند فوات يوم كامل، ولا يُحسب يومًا مكتملًا.',
      };
    },

    getYesterdayRepairStatus: () => {
      const state = get();
      const today = getTodayString();
      const yesterday = getDateNDaysAgo(1);
      const usedThisMonth = state.repairedYesterdayDates.filter(
        (date) => getGraceKey(date) === getGraceKey(today),
      ).length;
      const remainingThisMonth = Math.max(0, MAX_YESTERDAY_REPAIRS_PER_MONTH - usedThisMonth);
      const alreadyCompleted = isFullDay(state.completionHistory[yesterday]);
      const beforeFirstUse = state.firstUseDate !== null && yesterday < state.firstUseDate;
      const canRepair = !alreadyCompleted && !beforeFirstUse && remainingThisMonth > 0;
      let reason: string | null = null;
      if (alreadyCompleted) reason = 'الأمس مكتمل بالفعل.';
      else if (beforeFirstUse) reason = 'الأمس يسبق أول استخدام مسجل للتطبيق.';
      else if (remainingThisMonth === 0) reason = 'استخدمت إصلاحَي الأمس المتاحين هذا الشهر.';
      return {
        canRepair, alreadyCompleted, usedThisMonth, remainingThisMonth, reason,
        graceUsedForYesterday: state.graceUsedDates.includes(yesterday),
      };
    },

    repairYesterday: () => {
      const state = get();
      if (!state.getYesterdayRepairStatus().canRepair) return false;
      const yesterday = getDateNDaysAgo(1);
      state.markCategoryComplete('morning', yesterday);
      state.markCategoryComplete('evening', yesterday);
      // إصلاح أمس بعد استهلاك السماح عنه يردّ يوم السماح: لا حمايتان
      // مدفوعتان عن اليوم نفسه.
      update({
        repairedYesterdayDates: [...get().repairedYesterdayDates, yesterday],
        graceUsedDates: get().graceUsedDates.filter((date) => date !== yesterday),
        graceNoticeFor: get().graceNoticeFor === yesterday ? null : get().graceNoticeFor,
      });
      return true;
    },

    dismissGraceNotice: () => {
      if (get().graceNoticeFor !== null) update({ graceNoticeFor: null });
    },

    getWeeklyStats: () => {
      const { completionHistory: history, firstUseDate } = get();
      const oldestPreviousDate = getDateNDaysAgo(13);
      const hasPreviousWeekData = firstUseDate !== null && firstUseDate <= oldestPreviousDate;
      const days: WeeklyDayStats[] = [];
      let completedWards = 0;
      let completedDays = 0;
      let bestDay: WeeklyDayStats | null = null;

      for (let i = 6; i >= 0; i--) {
        const date = getDateNDaysAgo(i);
        const record = history[date];
        const completedWardsForDay = Number(record?.morning === true) +
          Number(record?.evening === true) + Number(record?.sleep === true);
        const day: WeeklyDayStats = {
          date,
          dayLabel: getDayLabel(date),
          morning: record?.morning === true,
          evening: record?.evening === true,
          sleep: record?.sleep === true,
          completedWards: completedWardsForDay,
          completed: isFullDay(record),
          partial: isPartialDay(record),
          status: isFullDay(record) ? 'complete' : isPartialDay(record) ? 'partial' : 'empty',
        };
        days.push(day);
        completedWards += completedWardsForDay;
        if (day.completed) completedDays++;
        if (bestDay === null || completedWardsForDay >= bestDay.completedWards) bestDay = day;
      }

      let previousWards = 0;
      let previousDays = 0;
      for (let i = 13; i >= 7; i--) {
        const record = history[getDateNDaysAgo(i)];
        if (!record) continue;
        previousWards += Number(record.morning) + Number(record.evening) + Number(record.sleep);
        if (isFullDay(record)) previousDays++;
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

    hydrateFromCloud: (data) => {
      update({
        totalAthkarCount: data.totalAthkarCount,
        currentStreak: data.currentStreak,
        longestStreak: data.longestStreak,
        lastCompletedDate: data.lastCompletedDate,
        completionHistory: pruneHistory({ ...data.completionHistory }),
        graceUsedDates: data.graceUsedDates,
      });
    },

    clearStore: () => {
      removeOwnedValue(storage, 'streakData');
      const today = getTodayString();
      set({
        currentStreak: 0,
        longestStreak: 0,
        lastCompletedDate: null,
        firstUseDate: today,
        completionHistory: {},
        graceUsedDates: [],
        graceNoticeFor: null,
        repairedYesterdayDates: [],
        totalAthkarCount: 0,
        guestMergeReceipts: [],
      });
      persist(get());
    },

    hydrateForOwner: () => {
      const saved = loadFromStorage();
      set({
        currentStreak: saved.currentStreak ?? 0,
        longestStreak: saved.longestStreak ?? 0,
        lastCompletedDate: saved.lastCompletedDate ?? null,
        firstUseDate: saved.firstUseDate ?? getTodayString(),
        completionHistory: saved.completionHistory ?? {},
        graceUsedDates: saved.graceUsedDates ?? [],
        graceNoticeFor: saved.graceNoticeFor ?? null,
        repairedYesterdayDates: saved.repairedYesterdayDates ?? [],
        totalAthkarCount: saved.totalAthkarCount ?? 0,
        guestMergeReceipts: saved.guestMergeReceipts ?? [],
      });
      persist(get());
    },

    restoreFromBackup: (data) => {
      // Pick persisted fields explicitly: never pass an imported object
      // straight to set(), where extra keys could replace store actions.
      set({
        currentStreak: data.currentStreak,
        longestStreak: data.longestStreak,
        lastCompletedDate: data.lastCompletedDate,
        firstUseDate: data.firstUseDate,
        completionHistory: data.completionHistory,
        graceUsedDates: data.graceUsedDates,
        graceNoticeFor: null,
        repairedYesterdayDates: data.repairedYesterdayDates,
        totalAthkarCount: data.totalAthkarCount,
        // إيصالات دمج الضيف ليست في النسخة الاحتياطية ولا تُمحى باستيرادها.
        guestMergeReceipts: get().guestMergeReceipts,
      });
      persist(get());
    },
  };
});
