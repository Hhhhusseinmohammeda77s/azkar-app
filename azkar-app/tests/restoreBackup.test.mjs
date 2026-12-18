import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const mockedStores = {
  '@/store/useCustomZekrStore': ['useCustomZekrStore', 'custom'],
  '@/store/usePreferenceStore': ['usePreferenceStore', 'preferences'],
  '@/store/useSettingsStore': ['useSettingsStore', 'settings'],
  '@/store/useTasbeehStore': ['useTasbeehStore', 'progress'],
  '@/store/useStreakStore': ['useStreakStore', 'streak'],
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (mockedStores[specifier]) return { url: `mock:${specifier}`, shortCircuit: true };
    if (specifier === '@/utils/moments' || specifier === '@/utils/searchHistoryStorage' || specifier === '@/utils/notificationState') return { url: `mock:${specifier}`, shortCircuit: true };
    if (specifier.startsWith('@/')) {
      return { url: pathToFileURL(path.join(root, specifier.slice(2) + (specifier.endsWith('.ts') ? '' : '.ts'))).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('mock:@/store/')) {
      const specifier = url.slice(5);
      const [exportName, stateName] = mockedStores[specifier];
      return { format: 'module', shortCircuit: true, source: `
        const getState = () => {
          const container = globalThis.__backupTest;
          const state = container.${stateName};
          state.restoreFromBackup = (payload) => {
            container.calls.push('${stateName}');
            if (container.failStore === '${stateName}') {
              container.failStore = null;
              throw new Error('simulated storage failure');
            }
            if (container.failStorePersistent === '${stateName}') {
              throw new Error('simulated persistent storage failure');
            }
            Object.assign(state, payload);
          };
          state.rescheduleAllNotifications = async () => {
            container.calls.push('reschedule');
            if (container.failScheduling) throw new Error('simulated scheduling failure');
          };
          return state;
        };
        export const ${exportName} = { getState };
      ` };
    }
    if (url === 'mock:@/utils/moments') return { format: 'module', shortCircuit: true, source: `
      export const getMomentWindows = () => globalThis.__backupTest.momentWindows;
      export const getNightModeOverride = () => globalThis.__backupTest.nightModeOverride;
      export const setMomentWindows = (value) => { globalThis.__backupTest.momentWindows = value; globalThis.__backupTest.calls.push('windows'); };
      export const setNightModeOverride = (value) => { globalThis.__backupTest.nightModeOverride = value; globalThis.__backupTest.calls.push('night'); };
    ` };
    if (url === 'mock:@/utils/notificationState') return { format: 'module', shortCircuit: true, source: `
      export const readNotificationState = () => globalThis.__backupTest.notificationState;
      export const writeNotificationState = (value) => { globalThis.__backupTest.notificationState = value; globalThis.__backupTest.calls.push('notificationState'); };
      export const clearNotificationState = () => { globalThis.__backupTest.notificationState = { ignores: {}, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false }; globalThis.__backupTest.calls.push('clearNotificationState'); };
    ` };
    if (url === 'mock:@/utils/searchHistoryStorage') return { format: 'module', shortCircuit: true, source: `
      export const loadSearchHistory = () => globalThis.__backupTest.searchHistory;
      export const saveSearchHistory = (value) => { globalThis.__backupTest.searchHistory = value; globalThis.__backupTest.calls.push('search'); };
    ` };
    return nextLoad(url, context);
  },
});

const { createBackup, restoreBackup, RestoreFailedError } = await import('../utils/restoreBackup.ts');
const { makeBackup } = await import('../utils/backup.ts');
const zekr = { category: 'custom', zekr: 'user text', description: '', count: 3, reference: '', search: 'custom' };
const notifications = {
  morningEnabled: true, morningHour: 5, morningMinute: 30,
  eveningEnabled: true, eveningHour: 17, eveningMinute: 0,
  sleepEnabled: false, sleepHour: 22, sleepMinute: 0,
  fridayEnabled: true, fridayHour: 9, fridayMinute: 0,
};
const momentWindows = { morning: ['04:00', '11:00'], day: ['11:00', '15:30'], evening: ['15:30', '21:00'], night: ['21:00', '04:00'] };
const streak = { currentStreak: 3, longestStreak: 7, lastCompletedDate: '2026-06-17', firstUseDate: '2026-06-01', completionHistory: {}, graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 100 };
const makeInput = () => makeBackup({
  customAthkar: { 'custom-123-abc': zekr }, editedAthkar: { 'json-test-0': { count: 5 } },
  deletedAthkar: { 'json-test-1': true }, localFontOverrides: { 'custom-123-abc': 32 },
  favorites: ['custom-123-abc'], customOrders: { custom: ['custom-123-abc'] },
  settings: { notifications, reminderTypes: { morning: 'quiet' }, athkarFontSize: 28, themeMode: 'light', showAfterPrayerShortcut: false, momentWindows, nightModeOverride: true },
  progress: { dailyProgress: { 'custom-123-abc': 2 }, lastResetDate: '2026-06-18', completedToday: ['custom-123-abc'], categoryVisits: { custom: 4 }, lastEntryTimestamp: { custom: 1_780_000_000_000 }, streak },
  searchHistory: ['search'],
  notificationState: { ignores: { evening: 1 }, pausedUntil: {}, lastCountedDate: { evening: '2026-06-17' }, bannerDismissed: false },
});
function seed() {
  globalThis.__backupTest = {
    custom: { customAthkar: {}, editedAthkar: {}, deletedAthkar: {}, localFontOverrides: {} },
    preferences: { favorites: [], customOrders: {} },
    settings: { notifications, reminderTypes: {}, athkarFontSize: 24, themeMode: 'dark', showAfterPrayerShortcut: true },
    progress: { dailyProgress: {}, lastResetDate: '2026-06-18', completedToday: [], categoryVisits: {}, lastEntryTimestamp: {} },
    streak: { ...streak, currentStreak: 0, totalAthkarCount: 0 },
    momentWindows, nightModeOverride: null, searchHistory: [], calls: [], failStore: null, failStorePersistent: null, failScheduling: false,
    notificationState: { ignores: { morning: 2 }, pausedUntil: { morning: 9_999_999_999_999 }, lastCountedDate: {}, bannerDismissed: true },
  };
}

test('export reads all real store sections and no auth data', () => {
  seed();
  const result = createBackup();
  assert.equal(result.version, 2);
  assert.equal(result.settings.showAfterPrayerShortcut, true);
  assert.deepEqual(Object.keys(result).sort(), ['customAthkar', 'customOrders', 'deletedAthkar', 'editedAthkar', 'exportedAt', 'favorites', 'localFontOverrides', 'notificationState', 'progress', 'searchHistory', 'settings', 'version'].sort());
  assert.equal(JSON.stringify(result).includes('session'), false);
  assert.equal(JSON.stringify(result).includes('password'), false);
});

test('v2 restores settings, progress, stats, moments, and search; reschedules reminders', async () => {
  seed();
  const input = makeInput();
  assert.equal(await restoreBackup(JSON.stringify(input)), true);
  assert.deepEqual(globalThis.__backupTest.custom.customAthkar, input.customAthkar);
  assert.deepEqual(globalThis.__backupTest.preferences.customOrders, input.customOrders);
  assert.equal(globalThis.__backupTest.settings.athkarFontSize, 28);
  assert.equal(globalThis.__backupTest.settings.showAfterPrayerShortcut, false);
  assert.equal(globalThis.__backupTest.progress.dailyProgress['custom-123-abc'], 2);
  assert.equal(globalThis.__backupTest.streak.totalAthkarCount, 100);
  assert.equal(globalThis.__backupTest.nightModeOverride, true);
  assert.deepEqual(globalThis.__backupTest.searchHistory, ['search']);
  assert.ok(globalThis.__backupTest.calls.includes('reschedule'));
});

test('backup and restore preserve a hidden shortcut, and rollback preserves its previous value', async () => {
  seed();
  const input = makeInput();
  assert.equal(await restoreBackup(JSON.stringify(input)), true);
  assert.equal(createBackup().settings.showAfterPrayerShortcut, false);

  seed();
  globalThis.__backupTest.settings.showAfterPrayerShortcut = true;
  globalThis.__backupTest.failStore = 'settings';
  await assert.rejects(() => restoreBackup(JSON.stringify(input)), /simulated storage failure/);
  assert.equal(globalThis.__backupTest.settings.showAfterPrayerShortcut, true);
});

test('older v2 without shortcut preference restores its visible default', async () => {
  seed();
  const input = makeInput();
  delete input.settings.showAfterPrayerShortcut;
  assert.equal(await restoreBackup(JSON.stringify(input)), true);
  assert.equal(globalThis.__backupTest.settings.showAfterPrayerShortcut, true);
});

test('v1 merges only legacy fields and preserves custom IDs and current settings', async () => {
  seed();
  const input = makeInput();
  const legacy = { version: 1, customAthkar: input.customAthkar, editedAthkar: input.editedAthkar, deletedAthkar: input.deletedAthkar, favorites: input.favorites };
  assert.equal(await restoreBackup(JSON.stringify(legacy)), true);
  assert.deepEqual(globalThis.__backupTest.custom.customAthkar, input.customAthkar);
  assert.equal(globalThis.__backupTest.settings.athkarFontSize, 24);
  assert.equal(globalThis.__backupTest.settings.showAfterPrayerShortcut, true);
  assert.equal(globalThis.__backupTest.streak.totalAthkarCount, 0);
  assert.deepEqual(globalThis.__backupTest.searchHistory, []);
});

test('invalid input performs no writes', async () => {
  seed();
  await assert.rejects(() => restoreBackup('not JSON'));
  assert.deepEqual(globalThis.__backupTest.calls, []);
});

test('a storage failure triggers rollback to the pre-import snapshot', async () => {
  seed();
  globalThis.__backupTest.failStore = 'settings';
  const input = makeInput();
  await assert.rejects(() => restoreBackup(JSON.stringify(input)), /simulated storage failure/);
  assert.deepEqual(globalThis.__backupTest.custom.customAthkar, {});
  assert.equal(globalThis.__backupTest.settings.athkarFontSize, 24);
  assert.deepEqual(globalThis.__backupTest.searchHistory, []);
});

test('notification failure reports warning without rejecting restored data', async () => {
  seed();
  globalThis.__backupTest.failScheduling = true;
  const input = makeInput();
  assert.equal(await restoreBackup(JSON.stringify(input)), false);
  assert.equal(globalThis.__backupTest.settings.athkarFontSize, 28);
});

test('v2 restores notification ignore/pause/banner state', async () => {
  seed();
  const input = makeInput();
  assert.equal(await restoreBackup(JSON.stringify(input)), true);
  assert.deepEqual(globalThis.__backupTest.notificationState, input.notificationState);
});

test('older v2 without notificationState clears stale pause and banner', async () => {
  seed();
  const input = makeInput();
  delete input.notificationState;
  assert.equal(await restoreBackup(JSON.stringify(input)), true);
  assert.deepEqual(globalThis.__backupTest.notificationState,
    { ignores: {}, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false });
  assert.ok(globalThis.__backupTest.calls.includes('clearNotificationState'));
});

test('transient failure rolls back and reports rollbackFailed=false', async () => {
  seed();
  globalThis.__backupTest.failStore = 'settings';
  const input = makeInput();
  await assert.rejects(
    () => restoreBackup(JSON.stringify(input)),
    (error) => error instanceof RestoreFailedError && error.rollbackFailed === false,
  );
  assert.deepEqual(globalThis.__backupTest.notificationState.pausedUntil, { morning: 9_999_999_999_999 });
});

test('persistent failure surfaces rollbackFailed=true instead of claiming atomicity', async () => {
  seed();
  globalThis.__backupTest.failStorePersistent = 'settings';
  const input = makeInput();
  await assert.rejects(
    () => restoreBackup(JSON.stringify(input)),
    (error) => error instanceof RestoreFailedError && error.rollbackFailed === true,
  );
});
