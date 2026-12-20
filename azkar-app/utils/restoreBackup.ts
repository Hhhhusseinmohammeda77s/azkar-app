// utils/restoreBackup.ts
// The only orchestration layer allowed to mutate all stores for a backup.
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useStreakStore } from '@/store/useStreakStore';
import { useCustomGroupsStore } from '@/store/useCustomGroupsStore';
import { useReaderStore } from '@/store/useReaderStore';
import { getMomentWindows, getNightModeOverride, setMomentWindows, setNightModeOverride } from '@/utils/moments';
import { loadSearchHistory, saveSearchHistory } from '@/utils/searchHistoryStorage';
import { clearNotificationState, readNotificationState, writeNotificationState } from '@/utils/notificationState';
import { makeBackup, parseBackup, type BackupV2, type ParsedBackup } from '@/utils/backup';
import type { Zekr } from '@/types/athkar';

/** Read real in-memory stores, which are hydrated for the active local owner. */
export function createBackup(): BackupV2 {
  const { customAthkar, editedAthkar, deletedAthkar, localFontOverrides } = useCustomZekrStore.getState();
  const { favorites, customOrders } = usePreferenceStore.getState();
  const { notifications, reminderTypes, athkarFontSize, themeMode, showAfterPrayerShortcut } = useSettingsStore.getState();
  const { dailyProgress, lastResetDate, completedToday, categoryVisits, lastEntryTimestamp } = useTasbeehStore.getState();
  const {
    currentStreak, longestStreak, lastCompletedDate, firstUseDate, completionHistory,
    graceUsedDates, repairedYesterdayDates, totalAthkarCount,
  } = useStreakStore.getState();
  const { groups, categories, builtinGroupRefs } = useCustomGroupsStore.getState();

  return makeBackup({
    customAthkar, editedAthkar, deletedAthkar, localFontOverrides, favorites, customOrders,
    settings: {
      notifications, reminderTypes, athkarFontSize, themeMode, showAfterPrayerShortcut,
      momentWindows: getMomentWindows(), nightModeOverride: getNightModeOverride(),
    },
    progress: {
      dailyProgress, lastResetDate, completedToday, categoryVisits, lastEntryTimestamp,
      streak: {
        currentStreak, longestStreak, lastCompletedDate, firstUseDate, completionHistory,
        graceUsedDates, repairedYesterdayDates, totalAthkarCount,
      },
    },
    searchHistory: loadSearchHistory(),
    notificationState: readNotificationState(),
    customGroups: {
      groups: groups.map(g => ({
        id: g.id,
        title: g.title,
        categoryRefs: g.categoryRefs,
        createdAt: g.createdAt,
        updatedAt: g.updatedAt,
      })),
      categories: categories.map(c => ({
        id: c.id,
        title: c.title,
        parentGroupId: c.parentGroupId,
        createdAt: c.createdAt,
      })),
      builtinGroupRefs,
    },
  });
}

function applyV1(data: Extract<ParsedBackup, { version: 1 }>, before: BackupV2): void {
  const customAthkar = { ...before.customAthkar };
  const editedAthkar = { ...before.editedAthkar };
  const deletedAthkar = { ...before.deletedAthkar };

  for (const [id, zekr] of Object.entries(data.customAthkar)) customAthkar[id] = { ...zekr };
  for (const [id, changes] of Object.entries(data.editedAthkar)) {
    if (id.startsWith('custom-') && customAthkar[id]) {
      customAthkar[id] = { ...customAthkar[id], ...changes } as Zekr;
    } else {
      editedAthkar[id] = { ...(editedAthkar[id] ?? {}), ...changes };
    }
  }
  // Match v1's merge behavior: only true deleted flags hide existing athkar.
  for (const [id, deleted] of Object.entries(data.deletedAthkar)) {
    if (deleted) deletedAthkar[id] = true;
  }

  useCustomZekrStore.getState().restoreFromBackup({
    customAthkar, editedAthkar, deletedAthkar, localFontOverrides: before.localFontOverrides,
  });
  usePreferenceStore.getState().restoreFromBackup({
    favorites: Array.from(new Set([...before.favorites, ...data.favorites])),
    customOrders: before.customOrders,
  });
  // v1 doesn't have customGroups - keep existing
}

function applyV2(data: BackupV2): void {
  const { customAthkar, editedAthkar, deletedAthkar, localFontOverrides, favorites, customOrders, settings, progress } = data;
  useCustomZekrStore.getState().restoreFromBackup({ customAthkar, editedAthkar, deletedAthkar, localFontOverrides });
  usePreferenceStore.getState().restoreFromBackup({ favorites, customOrders });
  useSettingsStore.getState().restoreFromBackup({
    notifications: settings.notifications,
    reminderTypes: settings.reminderTypes,
    athkarFontSize: settings.athkarFontSize,
    themeMode: settings.themeMode,
    showAfterPrayerShortcut: settings.showAfterPrayerShortcut,
  });
  useTasbeehStore.getState().restoreFromBackup({
    dailyProgress: progress.dailyProgress,
    lastResetDate: progress.lastResetDate,
    completedToday: progress.completedToday,
    categoryVisits: progress.categoryVisits,
    lastEntryTimestamp: progress.lastEntryTimestamp,
  });
  useStreakStore.getState().restoreFromBackup(progress.streak);
  setMomentWindows(settings.momentWindows);
  setNightModeOverride(settings.nightModeOverride);
  // Older v2 backups have no notification state: clear stale pause/banner
  // state so a restored enabled reminder is not suppressed by this device.
  if (data.notificationState) writeNotificationState(data.notificationState);
  else clearNotificationState();
  saveSearchHistory(data.searchHistory);

  // Custom groups (optional field - absence means clear)
  if (data.customGroups !== undefined) {
    useCustomGroupsStore.getState().restoreFromBackup({
      groups: data.customGroups.groups,
      categories: data.customGroups.categories,
      builtinGroupRefs: data.customGroups.builtinGroupRefs ?? {},
    });
  } else {
    // Absence of customGroups field = clear existing custom groups and builtin group refs
    useCustomGroupsStore.getState().restoreFromBackup({ groups: [], categories: [], builtinGroupRefs: {} });
  }
}

/**
 * A restore write failed. `rollbackFailed` distinguishes "nothing changed"
 * from "some included data may already have been replaced" — native storage
 * is not transactional, so the UI must never claim atomicity.
 */
export class RestoreFailedError extends Error {
  readonly rollbackFailed: boolean;
  constructor(cause: unknown, rollbackFailed: boolean) {
    super(cause instanceof Error ? cause.message : 'Restore failed');
    this.name = 'RestoreFailedError';
    this.rollbackFailed = rollbackFailed;
    this.cause = cause;
  }
}

/**
 * Apply an already-parsed backup. Full validation happened in parseBackup,
 * before any mutation. If local persistence fails, restore the pre-import
 * snapshot on a best-effort basis and report whether that rollback succeeded.
 * Resolves true when reminders were rescheduled, false when data restored
 * but native scheduling failed.
 */
export async function restoreParsedBackup(data: ParsedBackup): Promise<boolean> {
  const before = createBackup();
  try {
    if (data.version === 1) applyV1(data, before);
    else applyV2(data);
    // مرساة/إيصال ما قبل الاستيراد لا يصلحان لبيانات مستوردة.
    useReaderStore.getState().invalidateAfterRestore();
  } catch (error) {
    let rollbackFailed = false;
    try { applyV2(before); } catch { rollbackFailed = true; }
    throw new RestoreFailedError(error, rollbackFailed);
  }
  // Restore preferences, not OS permission or notification identifiers.
  // Data restoration remains successful even if native scheduling is unavailable.
  try {
    await useSettingsStore.getState().rescheduleAllNotifications();
    return true;
  } catch {
    return false;
  }
}

export async function restoreBackup(text: string): Promise<boolean> {
  return restoreParsedBackup(parseBackup(text));
}
