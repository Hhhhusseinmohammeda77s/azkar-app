// utils/backup.ts
// Backup creation and validation only. Native storage and notifications live in restoreBackup.ts.
//
// Validation contract (round-4 review): parseBackup rebuilds EVERY section
// from explicit allowed keys and rejects undeclared fields at every nesting
// level before any store write. Imported objects are never passed through
// as-is, so __proto__/prototype/constructor keys and store action names
// cannot reach Zustand set(). Input size and collection sizes are bounded.
import type { NotificationSettings, Zekr } from '@/types/athkar';
import type { MomentWindows } from '@/utils/moments';
import type { NotificationStateBackup, ReminderWard } from '@/utils/notificationState';
import type { CustomizationsBackup } from '@/store/useCustomZekrStore';
import type { PreferencesBackup } from '@/store/usePreferenceStore';
import type { SettingsBackup } from '@/store/useSettingsStore';
import type { TasbeehBackup } from '@/store/useTasbeehStore';
import type { StreakBackup } from '@/store/useStreakStore';

export interface LegacyBackupV1 extends Omit<CustomizationsBackup, 'localFontOverrides'> {
  version: 1;
  exportedAt?: string;
  favorites: string[];
}

export interface BackupV2 extends Omit<LegacyBackupV1, 'version' | 'exportedAt'>, PreferencesBackup,
  Pick<CustomizationsBackup, 'localFontOverrides'> {
  version: 2;
  exportedAt: string;
  settings: SettingsBackup & {
    momentWindows: MomentWindows;
    nightModeOverride: boolean | null;
  };
  progress: TasbeehBackup & { streak: StreakBackup };
  searchHistory: string[];
  // Optional so v2 backups exported before this field existed still import;
  // restore clears stale pause/banner state when it is absent.
  notificationState?: NotificationStateBackup;
}

export type ParsedBackup = LegacyBackupV1 | BackupV2;

export class InvalidBackupError extends Error {
  constructor() { super('Invalid backup'); }
}

const MOMENTS = ['morning', 'day', 'evening', 'night'] as const;
const WARDS = ['morning', 'evening', 'sleep'] as const;
const DATE_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const ID_PATTERN = /^(?:custom-[A-Za-z0-9-]+|json-.+-\d+)$/;
const ZEKR_FIELDS = ['category', 'zekr', 'description', 'reference', 'search'] as const;

// Bounds: a local backup never legitimately approaches these. They exist so a
// hostile or corrupt paste cannot exhaust memory or freeze the JS thread.
const MAX_INPUT_CHARS = 5_000_000;
const MAX_RECORDS = 10_000;
const MAX_CATEGORIES = 1_000;
const MAX_HISTORY_DAYS = 3_650;
const MAX_SEARCH_HISTORY = 100;

function fail(): never {
  throw new InvalidBackupError();
}

function plainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function requireObject(value: unknown): Record<string, unknown> {
  if (!plainObject(value)) fail();
  return value;
}

/** Every key must be declared; required keys must all be present. */
function requireKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  required: readonly string[] = allowed,
): void {
  const keys = Object.keys(value);
  if (keys.length > allowed.length || !keys.every(key => allowed.includes(key))) fail();
  if (!required.every(key => Object.prototype.hasOwnProperty.call(value, key))) fail();
}

function boundedString(value: unknown, maxLength = 100_000): value is string {
  return typeof value === 'string' && value.length <= maxLength;
}

function requireString(value: unknown, maxLength = 100_000): string {
  if (!boundedString(value, maxLength)) fail();
  return value;
}

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function requireDate(value: unknown): string {
  if (!validDate(value)) fail();
  return value;
}

function validExportedAt(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value));
}

function safeId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 500 && ID_PATTERN.test(value);
}

function safeKey(value: string): boolean {
  return value !== '__proto__' && value !== 'prototype' && value !== 'constructor';
}

function requireCount(value: unknown): number | '' {
  if (value === '') return '';
  if (Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= 1_000_000) {
    return value as number;
  }
  return fail();
}

/** Rebuild a string-keyed record entry by entry; never retain input objects. */
function rebuildRecord<T>(
  value: unknown,
  maxEntries: number,
  validKey: (key: string) => boolean,
  rebuildEntry: (entry: unknown) => T,
): Record<string, T> {
  const record = requireObject(value);
  const entries = Object.entries(record);
  if (entries.length > maxEntries) fail();
  const result: Record<string, T> = {};
  for (const [key, entry] of entries) {
    if (!validKey(key)) fail();
    Object.defineProperty(result, key, {
      value: rebuildEntry(entry), enumerable: true, writable: true, configurable: true,
    });
  }
  return result;
}

function rebuildIdRecord<T>(value: unknown, rebuildEntry: (entry: unknown) => T): Record<string, T> {
  return rebuildRecord(value, MAX_RECORDS, safeId, rebuildEntry);
}

function rebuildIdList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_RECORDS) fail();
  if (new Set(value).size !== value.length || !value.every(safeId)) fail();
  return [...value];
}

function rebuildDateList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_HISTORY_DAYS) fail();
  if (new Set(value).size !== value.length || !value.every(validDate)) fail();
  return [...value];
}

function rebuildZekr(value: unknown, legacy: boolean): Zekr {
  const record = requireObject(value);
  requireKeys(
    record,
    legacy ? [...ZEKR_FIELDS, 'count', 'text'] : [...ZEKR_FIELDS, 'count'],
    legacy ? ['category'] : [...ZEKR_FIELDS, 'count'],
  );
  const zekrText = record.zekr !== undefined ? record.zekr : legacy ? record.text : undefined;
  const category = requireString(record.category);
  // Legacy v1 only required category + zekr/text; missing optional fields get
  // the defaults its UI expected. Present-but-malformed values (including a
  // null count) are rejected by the same validation v2 gets.
  return {
    category,
    zekr: requireString(zekrText),
    description: record.description === undefined && legacy ? '' : requireString(record.description),
    count: record.count === undefined && legacy ? '' : requireCount(record.count),
    reference: record.reference === undefined && legacy ? '' : requireString(record.reference),
    search: record.search === undefined && legacy ? category : requireString(record.search),
  };
}

function rebuildZekrChanges(value: unknown): Partial<Zekr> {
  const record = requireObject(value);
  requireKeys(record, [...ZEKR_FIELDS, 'count'], []);
  const changes: Partial<Zekr> = {};
  for (const field of ZEKR_FIELDS) {
    if (record[field] !== undefined) changes[field] = requireString(record[field]);
  }
  if (record.count !== undefined) changes.count = requireCount(record.count);
  return changes;
}

function rebuildCustomizations(value: Record<string, unknown>, legacy: boolean) {
  return {
    customAthkar: rebuildIdRecord(value.customAthkar, entry => rebuildZekr(entry, legacy)),
    editedAthkar: rebuildIdRecord(value.editedAthkar, rebuildZekrChanges),
    deletedAthkar: rebuildIdRecord(value.deletedAthkar, flag => {
      if (typeof flag !== 'boolean') fail();
      return flag;
    }),
    favorites: rebuildIdList(value.favorites),
  };
}

function rebuildCustomOrders(value: unknown): Record<string, string[]> {
  return rebuildRecord(
    value,
    MAX_CATEGORIES,
    category => safeKey(category) && boundedString(category, 500),
    rebuildIdList,
  );
}

function rebuildNotifications(value: unknown): NotificationSettings {
  const record = requireObject(value);
  const fields = [...WARDS, 'friday'].flatMap(ward => [`${ward}Enabled`, `${ward}Hour`, `${ward}Minute`]);
  requireKeys(record, fields);
  const result = {} as Record<string, boolean | number>;
  for (const ward of [...WARDS, 'friday']) {
    if (typeof record[`${ward}Enabled`] !== 'boolean') fail();
    const hour = record[`${ward}Hour`];
    const minute = record[`${ward}Minute`];
    if (!Number.isInteger(hour) || (hour as number) < 0 || (hour as number) > 23) fail();
    if (!Number.isInteger(minute) || (minute as number) < 0 || (minute as number) > 59) fail();
    result[`${ward}Enabled`] = record[`${ward}Enabled`] as boolean;
    result[`${ward}Hour`] = hour as number;
    result[`${ward}Minute`] = minute as number;
  }
  return result as unknown as NotificationSettings;
}

function rebuildReminderTypes(value: unknown): SettingsBackup['reminderTypes'] {
  const record = requireObject(value);
  requireKeys(record, WARDS, []);
  const result: Record<string, string> = {};
  for (const ward of WARDS) {
    if (record[ward] === undefined) continue;
    if (record[ward] !== 'quiet' && record[ward] !== 'alarm') fail();
    result[ward] = record[ward] as string;
  }
  return result as SettingsBackup['reminderTypes'];
}

function rebuildMomentWindows(value: unknown): MomentWindows {
  const record = requireObject(value);
  requireKeys(record, MOMENTS);
  const windows = {} as Record<string, [string, string]>;
  for (const moment of MOMENTS) {
    const window = record[moment];
    if (!Array.isArray(window) || window.length !== 2) fail();
    const [start, end] = window as unknown[];
    if (typeof start !== 'string' || !TIME_PATTERN.test(start)) fail();
    if (typeof end !== 'string' || !TIME_PATTERN.test(end)) fail();
    if (start === end) fail();
    windows[moment] = [start, end];
  }
  // Match setMomentWindows: one continuous, non-overlapping 24-hour chain.
  const sorted = MOMENTS.map(moment => windows[moment]).sort(([a], [b]) => a.localeCompare(b));
  const continuous = new Set(sorted.map(([start]) => start)).size === 4 &&
    sorted.every((window, index) => window[1] === sorted[(index + 1) % sorted.length][0]);
  if (!continuous) fail();
  return windows as MomentWindows;
}

function rebuildSettings(value: unknown): BackupV2['settings'] {
  const record = requireObject(value);
  requireKeys(record, ['notifications', 'reminderTypes', 'athkarFontSize', 'themeMode', 'momentWindows', 'nightModeOverride', 'showAfterPrayerShortcut'],
    ['notifications', 'reminderTypes', 'athkarFontSize', 'themeMode', 'momentWindows', 'nightModeOverride']);
  if (record.themeMode !== 'dark' && record.themeMode !== 'light') fail();
  if (!Number.isInteger(record.athkarFontSize) ||
      (record.athkarFontSize as number) < 16 || (record.athkarFontSize as number) > 60) fail();
  if (record.nightModeOverride !== null && typeof record.nightModeOverride !== 'boolean') fail();
  if (record.showAfterPrayerShortcut !== undefined && typeof record.showAfterPrayerShortcut !== 'boolean') fail();
  return {
    notifications: rebuildNotifications(record.notifications),
    reminderTypes: rebuildReminderTypes(record.reminderTypes),
    athkarFontSize: record.athkarFontSize as number,
    themeMode: record.themeMode,
    momentWindows: rebuildMomentWindows(record.momentWindows),
    nightModeOverride: record.nightModeOverride as boolean | null,
    // Older v2 backups predate the shortcut; importing one restores its default.
    showAfterPrayerShortcut: record.showAfterPrayerShortcut ?? true,
  };
}

function rebuildStreak(value: unknown): StreakBackup {
  const record = requireObject(value);
  requireKeys(record, [
    'currentStreak', 'longestStreak', 'lastCompletedDate', 'firstUseDate',
    'completionHistory', 'graceUsedDates', 'repairedYesterdayDates', 'totalAthkarCount',
  ]);
  const boundedInt = (entry: unknown, maximum: number): number => {
    if (!Number.isSafeInteger(entry) || (entry as number) < 0 || (entry as number) > maximum) fail();
    return entry as number;
  };
  const nullableDate = (entry: unknown): string | null =>
    entry === null ? null : requireDate(entry);
  return {
    currentStreak: boundedInt(record.currentStreak, 100_000),
    longestStreak: boundedInt(record.longestStreak, 100_000),
    lastCompletedDate: nullableDate(record.lastCompletedDate),
    firstUseDate: nullableDate(record.firstUseDate),
    completionHistory: rebuildRecord(record.completionHistory, MAX_HISTORY_DAYS, validDate, entry => {
      const day = requireObject(entry);
      requireKeys(day, WARDS);
      const result = {} as Record<ReminderWard, boolean>;
      for (const ward of WARDS) {
        if (typeof day[ward] !== 'boolean') fail();
        result[ward] = day[ward] as boolean;
      }
      return result;
    }),
    graceUsedDates: rebuildDateList(record.graceUsedDates),
    repairedYesterdayDates: rebuildDateList(record.repairedYesterdayDates),
    totalAthkarCount: boundedInt(record.totalAthkarCount, Number.MAX_SAFE_INTEGER),
  };
}

function rebuildProgress(value: unknown): BackupV2['progress'] {
  const record = requireObject(value);
  requireKeys(record, ['dailyProgress', 'lastResetDate', 'completedToday', 'categoryVisits', 'lastEntryTimestamp', 'streak']);
  const boundedRecord = (entry: unknown, maximum: number) =>
    rebuildRecord(entry, MAX_CATEGORIES, key => safeKey(key) && boundedString(key, 500), count => {
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || count > maximum) fail();
      return count;
    });
  return {
    dailyProgress: rebuildIdRecord(record.dailyProgress, count => {
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || count > 1_000_000) fail();
      return count;
    }),
    lastResetDate: requireDate(record.lastResetDate),
    completedToday: rebuildIdList(record.completedToday),
    categoryVisits: boundedRecord(record.categoryVisits, Number.MAX_SAFE_INTEGER),
    lastEntryTimestamp: boundedRecord(record.lastEntryTimestamp, 8_640_000_000_000_000),
    streak: rebuildStreak(record.streak),
  };
}

function rebuildWardMap<T>(value: unknown, rebuildEntry: (entry: unknown) => T): Partial<Record<ReminderWard, T>> {
  const record = requireObject(value);
  requireKeys(record, WARDS, []);
  const result: Partial<Record<ReminderWard, T>> = {};
  for (const ward of WARDS) {
    if (record[ward] !== undefined) result[ward] = rebuildEntry(record[ward]);
  }
  return result;
}

function rebuildNotificationState(value: unknown): NotificationStateBackup {
  const record = requireObject(value);
  requireKeys(record, ['ignores', 'pausedUntil', 'lastCountedDate', 'bannerDismissed']);
  if (typeof record.bannerDismissed !== 'boolean') fail();
  return {
    ignores: rebuildWardMap(record.ignores, entry => {
      if (!Number.isSafeInteger(entry) || (entry as number) < 0 || (entry as number) > 1_000) fail();
      return entry as number;
    }),
    pausedUntil: rebuildWardMap(record.pausedUntil, entry => {
      if (typeof entry !== 'number' || !Number.isFinite(entry) || entry < 0 || entry > 8_640_000_000_000_000) fail();
      return entry;
    }),
    lastCountedDate: rebuildWardMap(record.lastCountedDate, requireDate),
    bannerDismissed: record.bannerDismissed,
  };
}

function rebuildSearchHistory(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_SEARCH_HISTORY) fail();
  return value.map(term => requireString(term, 500));
}

/**
 * Parse and fully validate before any store mutation. V1 accepts the actual old
 * schema (including its permissive `text` alias and `deletedAthkar: false`),
 * but every value still passes the same validation v2 gets.
 */
export function parseBackup(text: string): ParsedBackup {
  if (typeof text !== 'string' || text.length > MAX_INPUT_CHARS) fail();
  const value: unknown = JSON.parse(text);
  const record = requireObject(value);
  if (record.version !== 1 && record.version !== 2) fail();

  if (record.version === 1) {
    requireKeys(
      record,
      ['version', 'exportedAt', 'customAthkar', 'editedAthkar', 'deletedAthkar', 'favorites'],
      ['version', 'customAthkar', 'editedAthkar', 'deletedAthkar', 'favorites'],
    );
    if (record.exportedAt !== undefined && !validExportedAt(record.exportedAt)) fail();
    return {
      version: 1,
      ...(record.exportedAt !== undefined ? { exportedAt: record.exportedAt as string } : {}),
      ...rebuildCustomizations(record, true),
    };
  }

  requireKeys(
    record,
    ['version', 'exportedAt', 'customAthkar', 'editedAthkar', 'deletedAthkar', 'favorites',
      'localFontOverrides', 'customOrders', 'settings', 'progress', 'searchHistory', 'notificationState'],
    ['version', 'exportedAt', 'customAthkar', 'editedAthkar', 'deletedAthkar', 'favorites',
      'localFontOverrides', 'customOrders', 'settings', 'progress', 'searchHistory'],
  );
  if (!validExportedAt(record.exportedAt)) fail();
  return {
    version: 2,
    exportedAt: record.exportedAt,
    ...rebuildCustomizations(record, false),
    localFontOverrides: rebuildIdRecord(record.localFontOverrides, size => {
      if (typeof size !== 'number' || !Number.isInteger(size) || size < 16 || size > 60) fail();
      return size;
    }),
    customOrders: rebuildCustomOrders(record.customOrders),
    settings: rebuildSettings(record.settings),
    progress: rebuildProgress(record.progress),
    searchHistory: rebuildSearchHistory(record.searchHistory),
    ...(record.notificationState !== undefined
      ? { notificationState: rebuildNotificationState(record.notificationState) }
      : {}),
  };
}

export function makeBackup(input: Omit<BackupV2, 'version' | 'exportedAt'>): BackupV2 {
  return { version: 2, exportedAt: new Date().toISOString(), ...input };
}
