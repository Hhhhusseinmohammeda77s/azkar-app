// Node's built-in test runner; no native modules or test dependencies required.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, makeBackup } from '../utils/backup.ts';

const zekr = {
  category: 'custom', zekr: 'user-authored test text', description: 'test',
  count: 3, reference: 'test', search: 'custom',
};
const v1 = {
  version: 1,
  customAthkar: { 'custom-123-abc': zekr },
  editedAthkar: { 'json-test-0': { count: 5 } },
  deletedAthkar: { 'json-test-1': true, 'json-test-2': false },
  favorites: ['custom-123-abc'],
};
const v2 = makeBackup({
  customAthkar: v1.customAthkar, editedAthkar: v1.editedAthkar,
  deletedAthkar: v1.deletedAthkar, favorites: v1.favorites,
  localFontOverrides: { 'custom-123-abc': 32 },
  customOrders: { custom: ['custom-123-abc'] },
  settings: {
    notifications: {
      morningEnabled: true, morningHour: 5, morningMinute: 30,
      eveningEnabled: false, eveningHour: 17, eveningMinute: 0,
      sleepEnabled: true, sleepHour: 22, sleepMinute: 15,
      fridayEnabled: false, fridayHour: 9, fridayMinute: 0,
    },
    reminderTypes: { morning: 'quiet', evening: 'alarm', sleep: 'quiet' },
    athkarFontSize: 28, themeMode: 'light', showAfterPrayerShortcut: false,
    momentWindows: {
      morning: ['04:00', '11:00'], day: ['11:00', '15:30'],
      evening: ['15:30', '21:00'], night: ['21:00', '04:00'],
    },
    nightModeOverride: true,
  },
  progress: {
    dailyProgress: { 'custom-123-abc': 2 }, lastResetDate: '2026-06-18',
    completedToday: ['custom-123-abc'], categoryVisits: { custom: 4 },
    lastEntryTimestamp: { custom: 1_780_000_000_000 },
    streak: {
      currentStreak: 3, longestStreak: 7, lastCompletedDate: '2026-06-17', firstUseDate: '2026-06-01',
      completionHistory: { '2026-06-17': { morning: true, evening: true, sleep: false } },
      graceUsedDates: ['2026-06-10'], repairedYesterdayDates: ['2026-06-11'], totalAthkarCount: 120,
    },
  },
  searchHistory: ['test search'],
});

test('complete v2 round trip preserves every section', () => {
  const parsed = parseBackup(JSON.stringify(v2));
  assert.equal(parsed.version, 2);
  assert.deepEqual(parsed, v2);
});

test('after-prayer shortcut visibility round-trips and old v2 defaults to shown', () => {
  const parsed = parseBackup(JSON.stringify(v2));
  assert.equal(parsed.settings.showAfterPrayerShortcut, false);
  const visible = injected(v2, c => { c.settings.showAfterPrayerShortcut = true; });
  assert.equal(parseBackup(visible).settings.showAfterPrayerShortcut, true);
  const withoutShortcut = injected(v2, c => { delete c.settings.showAfterPrayerShortcut; });
  assert.equal(parseBackup(withoutShortcut).settings.showAfterPrayerShortcut, true);
});

test('v1 imports and retains custom IDs', () => {
  const parsed = parseBackup(JSON.stringify(v1));
  assert.equal(parsed.version, 1);
  assert.deepEqual(Object.keys(parsed.customAthkar), ['custom-123-abc']);
  assert.equal(parsed.deletedAthkar['json-test-2'], false);
});

test('legacy v1 text-only custom entry remains importable', () => {
  const parsed = parseBackup(JSON.stringify({
    ...v1,
    customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy user text', count: 2 } },
  }));
  assert.equal(parsed.customAthkar['custom-123-abc'].zekr, 'legacy user text');
  assert.equal(parsed.customAthkar['custom-123-abc'].description, '');
  assert.equal(parsed.customAthkar['custom-123-abc'].search, 'custom');
});

test('prototype-key ids are rejected before custom records are built', () => {
  assert.throws(() => parseBackup('{"version":1,"customAthkar":{"__proto__":{"category":"c","text":"t"}},"editedAthkar":{},"deletedAthkar":{},"favorites":[]}'), /Invalid backup/);
});

const invalidCases = [
  null, [], {}, '{broken', 'null', '[]',
  { ...v2, version: 3 },
  { ...v2, settings: { ...v2.settings, themeMode: 'blue' } },
  { ...v2, settings: { ...v2.settings, athkarFontSize: 100 } },
  { ...v2, settings: { ...v2.settings, showAfterPrayerShortcut: 'true' } },
  { ...v2, settings: { ...v2.settings, momentWindows: { ...v2.settings.momentWindows, morning: ['04:00', '04:00'] } } },
  { ...v2, settings: { ...v2.settings, notifications: { ...v2.settings.notifications, morningHour: 24 } } },
  { ...v2, progress: { ...v2.progress, lastResetDate: '2026-02-30' } },
  { ...v2, progress: { ...v2.progress, dailyProgress: { 'custom-123-abc': -1 } } },
  { ...v2, progress: { ...v2.progress, streak: { ...v2.progress.streak, currentStreak: -1 } } },
  { ...v2, customOrders: { custom: ['custom-123-abc', 'custom-123-abc'] } },
  { ...v2, localFontOverrides: { 'custom-123-abc': 12 } },
  { ...v2, searchHistory: [42] },
  { ...v2, customAthkar: { 'custom-123-abc': { ...zekr, zekr: 42 } } },
  { ...v2, editedAthkar: { 'json-test-0': { unknown: 'not in schema' } } },
];
for (const [index, value] of invalidCases.entries()) {
  test(`invalid input ${index + 1} is rejected`, () => {
    assert.throws(() => parseBackup(typeof value === 'string' ? value : JSON.stringify(value)), /Invalid backup|JSON/);
  });
}

// ─── Round-4 review regression tests ────────────────────────────────────────
// Allow-list rebuild: undeclared keys, prototype keys and store action names
// must be rejected at every nesting level before any store write.
function injected(base, mutate) {
  const copy = JSON.parse(JSON.stringify(base));
  mutate(copy);
  return JSON.stringify(copy);
}
function defineKey(object, key, value) {
  Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true });
}

const injectionCases = [
  ['top-level extra key', c => { c.extra = 1; }],
  ['top-level __proto__', c => defineKey(c, '__proto__', { polluted: true })],
  ['streak __proto__', c => defineKey(c.progress.streak, '__proto__', { polluted: true })],
  ['streak action name', c => { c.progress.streak.getTodayCompletion = null; }],
  ['streak restoreFromBackup', c => { c.progress.streak.restoreFromBackup = null; }],
  ['settings extra key', c => { c.settings.extra = 1; }],
  ['notifications extra key', c => { c.settings.notifications.extra = 1; }],
  ['notifications constructor', c => defineKey(c.settings.notifications, 'constructor', {})],
  ['momentWindows extra moment', c => { c.settings.momentWindows.extra = ['00:00', '01:00']; }],
  ['completionHistory record extra key', c => { c.progress.streak.completionHistory['2026-06-17'].extra = true; }],
  ['completionHistory record __proto__', c => defineKey(c.progress.streak.completionHistory['2026-06-17'], '__proto__', {})],
  ['progress extra key', c => { c.progress.extra = 1; }],
  ['custom zekr extra key', c => { c.customAthkar['custom-123-abc'].extra = 1; }],
  ['custom zekr prototype', c => defineKey(c.customAthkar['custom-123-abc'], 'prototype', {})],
  ['reminderTypes unknown ward', c => { c.settings.reminderTypes.friday = 'quiet'; }],
  ['notificationState extra key', c => { c.notificationState = { ignores: {}, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false, extra: 1 }; }],
  ['notificationState ignores __proto__', c => { c.notificationState = { ignores: {}, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false }; defineKey(c.notificationState.ignores, '__proto__', 1); }],
];
for (const [name, mutate] of injectionCases) {
  test(`injection rejected: ${name}`, () => {
    assert.throws(() => parseBackup(injected(v2, mutate)), /Invalid backup/);
    assert.equal({}.polluted, undefined);
  });
}

test('parsed sections are rebuilt, not retained input objects', () => {
  const parsed = parseBackup(JSON.stringify(v2));
  assert.notEqual(parsed.settings, v2.settings);
  assert.notEqual(parsed.progress.streak, v2.progress.streak);
  assert.deepEqual(Object.keys(parsed.progress.streak).sort(),
    ['completionHistory', 'currentStreak', 'firstUseDate', 'graceUsedDates', 'lastCompletedDate', 'longestStreak', 'repairedYesterdayDates', 'totalAthkarCount']);
});

for (const badCount of [null, -1, 0, 1.5, '3', 1_000_001]) {
  test(`v1 malformed count ${JSON.stringify(badCount)} is rejected`, () => {
    assert.throws(() => parseBackup(JSON.stringify({
      ...v1,
      customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy', count: badCount } },
    })), /Invalid backup/);
  });
}

test('v1 missing count defaults to empty; malformed optional fields rejected', () => {
  const parsed = parseBackup(JSON.stringify({
    ...v1,
    customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy' } },
  }));
  assert.equal(parsed.customAthkar['custom-123-abc'].count, '');
  assert.throws(() => parseBackup(JSON.stringify({
    ...v1,
    customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy', description: 42 } },
  })), /Invalid backup/);
  assert.throws(() => parseBackup(JSON.stringify({
    ...v1,
    customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy', extra: 1 } },
  })), /Invalid backup/);
});

test('oversized input and invalid exportedAt are rejected', () => {
  assert.throws(() => parseBackup(' '.repeat(5_000_001)), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => { c.exportedAt = 'x'.repeat(10_000); })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => { c.exportedAt = 'not-a-date'; })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => { delete c.exportedAt; })), /Invalid backup/);
});

test('collection limits are enforced', () => {
  assert.throws(() => parseBackup(injected(v2, c => {
    c.searchHistory = Array.from({ length: 101 }, (_, i) => `term-${i}`);
  })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => {
    c.favorites = Array.from({ length: 10_001 }, (_, i) => `custom-${i}-x`);
  })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => {
    c.progress.streak.completionHistory = Object.fromEntries(
      Array.from({ length: 3_651 }, (_, i) => [`20${String(i).padStart(2, '0')}-01-01`, { morning: true, evening: true, sleep: true }]));
  })), /Invalid backup/);
});

test('notificationState round-trips and validates ward maps', () => {
  const withState = injected(v2, c => {
    c.notificationState = {
      ignores: { morning: 2 }, pausedUntil: { evening: 1_780_000_000_000 },
      lastCountedDate: { sleep: '2026-06-17' }, bannerDismissed: true,
    };
  });
  const parsed = parseBackup(withState);
  assert.deepEqual(parsed.notificationState, {
    ignores: { morning: 2 }, pausedUntil: { evening: 1_780_000_000_000 },
    lastCountedDate: { sleep: '2026-06-17' }, bannerDismissed: true,
  });
  assert.throws(() => parseBackup(injected(v2, c => {
    c.notificationState = { ignores: { friday: 1 }, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false };
  })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => {
    c.notificationState = { ignores: { morning: -1 }, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false };
  })), /Invalid backup/);
});
