// GLM50 confirmed-fix behavior tests (49-3, 38-2, 01-2, 43-2, 43-3,
// home-button 48dp, password eye/lock RTL order). Pure logic is exercised
// directly; wiring that needs native modules is guarded structurally.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const { mergeStreakProgress, mergeCompletionHistory, cloudRowToProgress } =
  await import('../utils/streakMerge.ts');
const { isSupabaseConfigured, SUPABASE_NOT_CONFIGURED_MESSAGE } =
  await import('../utils/supabaseConfig.ts');
const { createSecureStoreAdapter } = await import('../utils/secureStoreAdapter.ts');
const { createScheduleQueue } = await import('../utils/scheduleQueue.ts');
const { cancelScheduledExceptSnoozes, snoozeIdentifier, snoozeWardOf } =
  await import('../utils/snoozeScheduling.ts');
const { formatPercentArabic } = await import('../utils/arabicNumbers.ts');
const { darkColors, lightColors } = await import('../constants/theme.ts');
const { parseBackup, makeBackup, initializeBuiltinDataForTests } =
  await import('../utils/backup.ts');
await initializeBuiltinDataForTests();

// ─── 49-3 streak merge ────────────────────────────────────────────────

const progress = (over = {}) => ({
  totalAthkarCount: 0, currentStreak: 0, longestStreak: 0,
  lastCompletedDate: null, completionHistory: {}, graceUsedDates: [],
  ...over,
});

test('49-3: same-day two devices — larger streak wins, sleep OR-ed', () => {
  const cloud = progress({
    totalAthkarCount: 500, currentStreak: 40, longestStreak: 40,
    lastCompletedDate: '2026-12-20',
    completionHistory: { '2026-12-20': { morning: true, evening: true, sleep: true } },
  });
  const staleLocal = progress({
    totalAthkarCount: 120, currentStreak: 2, longestStreak: 9,
    lastCompletedDate: '2026-12-20',
    completionHistory: { '2026-12-20': { morning: true, evening: true, sleep: false } },
  });
  const merged = mergeStreakProgress(staleLocal, cloud, '2026-12-21');
  assert.equal(merged.currentStreak, 40);
  assert.equal(merged.completionHistory['2026-12-20'].sleep, true);
  assert.equal(merged.totalAthkarCount, 500);
  assert.equal(merged.longestStreak, 40);
});

test('49-3: per-ward OR across devices and dates; nothing is erased', () => {
  const merged = mergeCompletionHistory(
    { '2026-12-20': { morning: true, evening: false, sleep: false } },
    {
      '2026-12-20': { morning: false, evening: true, sleep: true },
      '2026-12-19': { morning: true, evening: true, sleep: false },
    },
  );
  assert.deepEqual(merged['2026-12-20'], { morning: true, evening: true, sleep: true });
  assert.deepEqual(merged['2026-12-19'], { morning: true, evening: true, sleep: false });
});

test('49-3: newer last-completed date wins regardless of argument order', () => {
  const older = progress({ currentStreak: 30, lastCompletedDate: '2026-12-18' });
  const newer = progress({ currentStreak: 3, lastCompletedDate: '2026-12-20' });
  assert.equal(mergeStreakProgress(older, newer, '2026-12-21').currentStreak, 3);
  assert.equal(mergeStreakProgress(newer, older, '2026-12-21').currentStreak, 3);
  assert.equal(mergeStreakProgress(newer, older, '2026-12-21').lastCompletedDate, '2026-12-20');
});

test('49-3: cloud row conversion derives last completed day; null row is null', () => {
  assert.equal(cloudRowToProgress(null), null);
  const cloud = cloudRowToProgress({
    total_athkar_count: 10, current_streak: 5, longest_streak: 8,
    completion_history: {
      '2026-12-19': { morning: true, evening: true, sleep: false },
      '2026-12-20': { morning: true, evening: false, sleep: true },
    },
    grace_used_dates: ['2026-12-01'],
  });
  assert.equal(cloud.lastCompletedDate, '2026-12-19');
  const merged = mergeStreakProgress(progress({ graceUsedDates: ['2026-12-02'] }), cloud, '2026-12-21');
  assert.deepEqual(new Set(merged.graceUsedDates), new Set(['2026-12-01', '2026-12-02']));
});

test('49-3 wiring: no blind-write path remains; cloud read precedes upsert', () => {
  const src = read('store/useAuthStore.ts');
  assert.ok(!src.includes('merge: boolean'), 'merge flag removed');
  assert.ok(!/queueSync\([^)]*,/.test(src), 'queueSync takes no merge argument');
  const readIdx = src.indexOf(".from('user_progress')\n      .select('*')");
  const upsertIdx = src.indexOf(".from('user_progress').upsert(");
  assert.ok(readIdx > -1 && upsertIdx > readIdx, 'select before upsert in the only sync path');
});

// ─── 38-2 backup ref canonicalization ─────────────────────────────────

const baseBackup = () => JSON.parse(JSON.stringify(makeBackup({
  customAthkar: {}, editedAthkar: {}, deletedAthkar: {}, favorites: [],
  localFontOverrides: {}, customOrders: {},
  settings: {
    notifications: {
      morningEnabled: true, morningHour: 5, morningMinute: 30,
      eveningEnabled: false, eveningHour: 17, eveningMinute: 0,
      sleepEnabled: true, sleepHour: 22, sleepMinute: 15,
      fridayEnabled: false, fridayHour: 9, fridayMinute: 0,
    },
    reminderTypes: {}, athkarFontSize: 28, themeMode: 'light',
    showAfterPrayerShortcut: true,
    momentWindows: {
      morning: ['04:00', '11:00'], day: ['11:00', '15:30'],
      evening: ['15:30', '21:00'], night: ['21:00', '04:00'],
    },
    nightModeOverride: null,
  },
  progress: {
    dailyProgress: {}, lastResetDate: '2026-06-18', completedToday: [],
    categoryVisits: {}, lastEntryTimestamp: {},
    streak: {
      currentStreak: 0, longestStreak: 0, lastCompletedDate: null,
      firstUseDate: null, completionHistory: {}, graceUsedDates: [],
      repairedYesterdayDates: [], totalAthkarCount: 0,
    },
  },
  searchHistory: [],
  customGroups: { groups: [], categories: [], builtinGroupRefs: {} },
})));

const withRefs = (mutate) => {
  const copy = baseBackup();
  mutate(copy.customGroups);
  return JSON.stringify(copy);
};
const groupWithRefs = (refs) => ({
  groups: [{
    id: 'group-test-1', title: 'مجموعة اختبار', categoryRefs: refs,
    createdAt: '2026-06-18T10:00:00.000Z', updatedAt: '2026-06-18T10:00:00.000Z',
  }],
  categories: [], builtinGroupRefs: {},
});

test('38-2: vocalized + plain duplicate refs are rejected as one duplicate', () => {
  assert.throws(
    () => parseBackup(withRefs((cg) => Object.assign(cg, groupWithRefs(['أَذْكَار الصباح', 'أذكار الصباح'])))),
    /Invalid backup/,
  );
});

test('38-2: bidi-control ref is stored as the canonical title, not verbatim', () => {
  const parsed = parseBackup(withRefs((cg) =>
    Object.assign(cg, groupWithRefs(['أذكار الصباح\u202E']))));
  assert.deepEqual(parsed.customGroups.groups[0].categoryRefs, ['أذكار الصباح']);
});

test('38-2: hamza-variant ref canonicalizes to the builtin title', () => {
  const parsed = parseBackup(withRefs((cg) =>
    Object.assign(cg, groupWithRefs(['اذكار الصباح']))));
  assert.deepEqual(parsed.customGroups.groups[0].categoryRefs, ['أذكار الصباح']);
});

test('38-2: builtinGroupRefs cannot smuggle a duplicate of the group itself', () => {
  assert.throws(
    () => parseBackup(withRefs((cg) => { cg.builtinGroupRefs = { daily: ['أَذْكَار الصباح'] }; })),
    /Invalid backup/,
  );
  const parsed = parseBackup(withRefs((cg) => { cg.builtinGroupRefs = { daily: ['دُعَاء الاستفتاح'] }; }));
  assert.deepEqual(parsed.customGroups.builtinGroupRefs, { daily: ['دعاء الاستفتاح'] });
});

// ─── 01-2 schedule queue ──────────────────────────────────────────────

test('01-2: queue serializes — snooze enqueued after cancel-all runs after it', async () => {
  const enqueue = createScheduleQueue();
  const order = [];
  const slow = enqueue(async () => {
    await new Promise((r) => setTimeout(r, 20));
    order.push('cancel-all+reschedule');
  });
  const snooze = enqueue(async () => { order.push('snooze'); });
  await Promise.all([slow, snooze]);
  assert.deepEqual(order, ['cancel-all+reschedule', 'snooze']);
});

test('01-2: a failed operation rejects to its caller but does not jam the queue', async () => {
  const enqueue = createScheduleQueue();
  await assert.rejects(enqueue(async () => { throw new Error('boom'); }), /boom/);
  assert.equal(await enqueue(async () => 'next'), 'next');
});

test('01-2 wiring: snooze tagged + queued; reschedule cancels selectively; layout catches', () => {
  const hooks = read('hooks/useNotifications.ts');
  assert.ok(hooks.includes('identifier: snoozeIdentifier(ward)'));
  assert.ok(hooks.includes('data: { ...content.data, ward, snooze: true }'));
  assert.ok(hooks.includes('await cancelScheduledExceptSnoozes('));
  // cancelAll الشامل باقٍ في مسار رفض الصلاحية الصريح وحده، لا في إعادة الجدولة.
  const scheduleAll = hooks.slice(hooks.indexOf('const scheduleAllNow'), hooks.indexOf('// ─── إلغاء جميع الإشعارات'));
  assert.ok(!scheduleAll.includes('cancelAllScheduledNotificationsAsync'), 'no cancelAll in reschedule');
  const layout = read('app/_layout.tsx');
  assert.ok(layout.includes('handleNotificationAction(response).catch('));
});

// ─── 43-2 SecureStore adapter (narrow) ────────────────────────────────

test('43-2: success passes through; failure is logged and rethrown, never swallowed', async () => {
  const logs = [];
  const ok = createSecureStoreAdapter({
    getItemAsync: async () => 'v', setItemAsync: async () => {}, deleteItemAsync: async () => {},
  }, (m) => logs.push(m));
  assert.equal(await ok.getItem('k'), 'v');
  await ok.setItem('k', 'v');
  await ok.removeItem('k');
  assert.deepEqual(logs, []);

  const failing = createSecureStoreAdapter({
    getItemAsync: async () => { throw new Error('read fail'); },
    setItemAsync: async () => { throw new Error('write fail'); },
    deleteItemAsync: async () => { throw new Error('delete fail'); },
  }, (m) => logs.push(m));
  await assert.rejects(failing.getItem('k'), /read fail/);
  await assert.rejects(failing.setItem('k', 'v'), /write fail/);
  await assert.rejects(failing.removeItem('k'), /delete fail/);
  assert.equal(logs.length, 3);
});

// ─── 43-3 placeholder guard ───────────────────────────────────────────

test('43-3: placeholder/missing/malformed config is not configured; real config is', () => {
  assert.equal(isSupabaseConfigured(undefined, undefined), false);
  assert.equal(isSupabaseConfigured('', 'key'), false);
  assert.equal(isSupabaseConfigured('https://your-placeholder-supabase-url.supabase.co', 'your-placeholder-anon-key'), false);
  assert.equal(isSupabaseConfigured('not a url', 'key'), false);
  assert.equal(isSupabaseConfigured('https://example.supabase.co', 'anon-key'), true);
  assert.ok(SUPABASE_NOT_CONFIGURED_MESSAGE.includes('غير مُعدّ'));
});

test('43-3 wiring: auth actions and screens consult the guard', () => {
  assert.ok(read('store/useAuthStore.ts').includes('if (!supabaseConfigured) return { error: notConfiguredError() };'));
  for (const screen of ['app/auth/login.tsx', 'app/auth/signup.tsx', 'app/(tabs)/settings.tsx']) {
    assert.ok(read(screen).includes('SUPABASE_NOT_CONFIGURED_MESSAGE'), screen);
    assert.ok(read(screen).includes('supabaseConfigured'), screen);
  }
});

// ─── home button + eye/lock RTL order ─────────────────────────────────

test('home button: minHeight 48 + centered in both group screens', () => {
  for (const screen of ['app/group/[groupId].tsx', 'app/custom-group/[groupId].tsx']) {
    const src = read(screen);
    const block = src.slice(src.indexOf('homeButton: {'), src.indexOf('homeButtonText: {'));
    assert.ok(block.includes('minHeight: 48'), screen);
    assert.ok(block.includes("justifyContent: 'center'"), screen);
  }
});

test('password field RTL: lock first (leading/right), eye last (trailing/left)', () => {
  for (const screen of ['app/auth/login.tsx', 'app/auth/signup.tsx']) {
    const src = read(screen);
    const lockIdx = src.indexOf('lock-closed-outline');
    const inputIdx = src.indexOf('secureTextEntry={secureText}');
    const eyeIdx = src.indexOf('eye-off-outline');
    assert.ok(lockIdx > -1 && lockIdx < inputIdx && inputIdx < eyeIdx,
      `${screen}: DOM order lock < input < eye`);
  }
});

// ─── جولة إصلاح ثانية: 01-2 كاملًا + سلسلة مدمجة + ملحوظتا الجولة ─────

// مجدول وهمي بسلوك المجدول الحقيقي: مجموعة طلبات، إلغاء بالمعرّف.
const fakeScheduler = (initial = []) => {
  const scheduled = new Map(initial.map((r) => [r.identifier, r]));
  return {
    scheduled,
    failCancels: new Set(),
    async getAllScheduledNotificationsAsync() { return [...scheduled.values()]; },
    async cancelScheduledNotificationAsync(identifier) {
      if (this.failCancels.has(identifier)) throw new Error(`cancel failed: ${identifier}`);
      scheduled.delete(identifier);
    },
    async schedule(request) { scheduled.set(request.identifier, request); },
  };
};
const regular = (id, ward) => ({ identifier: id, content: { data: { ward, url: '/x' } } });
const snoozeReq = (ward) => ({
  identifier: snoozeIdentifier(ward),
  content: { data: { ward, url: '/x', snooze: true } },
});

test('01-2 round2: snooze first, then reschedule — snooze survives, regulars replaced', async () => {
  const enqueue = createScheduleQueue();
  const scheduler = fakeScheduler([regular('old-morning', 'morning'), regular('old-friday', undefined)]);
  // ترتيب المراجعة الحاسم: التأجيل أولًا ثم إعادة جدولة شاملة.
  const snooze = enqueue(() => scheduler.schedule(snoozeReq('morning')));
  const reschedule = enqueue(async () => {
    await cancelScheduledExceptSnoozes(scheduler, ['morning', 'evening', 'sleep']);
    await scheduler.schedule(regular('new-morning', 'morning'));
  });
  await Promise.all([snooze, reschedule]);
  assert.deepEqual([...scheduler.scheduled.keys()].sort(),
    [snoozeIdentifier('morning'), 'new-morning'].sort());
});

test('01-2 round2: reschedule first, then snooze — both survive (other order)', async () => {
  const enqueue = createScheduleQueue();
  const scheduler = fakeScheduler([regular('old-morning', 'morning')]);
  const reschedule = enqueue(async () => {
    await cancelScheduledExceptSnoozes(scheduler, ['morning']);
    await scheduler.schedule(regular('new-morning', 'morning'));
  });
  const snooze = enqueue(() => scheduler.schedule(snoozeReq('morning')));
  await Promise.all([reschedule, snooze]);
  assert.deepEqual([...scheduler.scheduled.keys()].sort(),
    [snoozeIdentifier('morning'), 'new-morning'].sort());
});

test('01-2 round2: disabling a ward drops its snooze; other wards keep theirs', async () => {
  const scheduler = fakeScheduler([snoozeReq('morning'), snoozeReq('evening'), regular('old', 'sleep')]);
  const { preserved, cancelled } =
    await cancelScheduledExceptSnoozes(scheduler, ['evening', 'sleep']);
  assert.deepEqual(preserved, [snoozeIdentifier('evening')]);
  assert.deepEqual(cancelled.sort(), ['old', snoozeIdentifier('morning')].sort());
  assert.deepEqual([...scheduler.scheduled.keys()], [snoozeIdentifier('evening')]);
});

test('01-2 round2: identifier alone identifies a snooze; untagged legacy is cancelled', async () => {
  const byIdOnly = { identifier: snoozeIdentifier('sleep'), content: { data: {} } };
  assert.equal(snoozeWardOf(byIdOnly), 'sleep');
  const legacy = regular('random-id', 'morning'); // تأجيل بناء أقدم بلا وسم
  assert.equal(snoozeWardOf(legacy), null);
  const scheduler = fakeScheduler([byIdOnly, legacy]);
  await cancelScheduledExceptSnoozes(scheduler, ['morning', 'sleep']);
  assert.deepEqual([...scheduler.scheduled.keys()], [snoozeIdentifier('sleep')]);
});

test('01-2 round2: a failed cancel rejects, others still attempted, snooze untouched', async () => {
  const scheduler = fakeScheduler([snoozeReq('morning'), regular('a', 'evening'), regular('b', 'sleep')]);
  scheduler.failCancels.add('a');
  await assert.rejects(
    cancelScheduledExceptSnoozes(scheduler, ['morning', 'evening', 'sleep']),
    /cancel failed: a/,
  );
  // b أُلغي رغم فشل a، والتأجيل لم يُمسّ، وa الناجي يمنع الجدولة فوقه.
  assert.deepEqual([...scheduler.scheduled.keys()].sort(),
    ['a', snoozeIdentifier('morning')].sort());
});

// ─── سلسلة: إعادة حساب من التاريخ المدمج ─────────────────────────────

const fullDay = { morning: true, evening: true, sleep: false };
const historyOf = (dates, day = fullDay) =>
  Object.fromEntries(dates.map((d) => [d, { ...day }]));
const dayRange = (endIso, count) => {
  const end = Date.parse(`${endIso}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) =>
    new Date(end - (count - 1 - i) * 86400000).toISOString().slice(0, 10));
};

test('streak round2: split completion today (morning/evening across devices) is 41, not 40', () => {
  const past = historyOf(dayRange('2026-12-20', 40)); // 40 يومًا حتى أمس
  const deviceA = progress({
    currentStreak: 40, longestStreak: 40, lastCompletedDate: '2026-12-20',
    completionHistory: { ...past, '2026-12-21': { morning: true, evening: false, sleep: false } },
  });
  const deviceB = progress({
    currentStreak: 40, longestStreak: 40, lastCompletedDate: '2026-12-20',
    completionHistory: { ...past, '2026-12-21': { morning: false, evening: true, sleep: false } },
  });
  for (const merged of [
    mergeStreakProgress(deviceA, deviceB, '2026-12-21'),
    mergeStreakProgress(deviceB, deviceA, '2026-12-21'),
  ]) {
    assert.equal(merged.currentStreak, 41);
    assert.equal(merged.longestStreak, 41);
    assert.equal(merged.lastCompletedDate, '2026-12-21');
  }
});

test('streak round2: split completion with sparse history still extends the claim to 41', () => {
  const a = progress({
    currentStreak: 40, lastCompletedDate: '2026-12-20',
    completionHistory: { '2026-12-21': { morning: true, evening: false, sleep: false } },
  });
  const b = progress({
    currentStreak: 40, lastCompletedDate: '2026-12-20',
    completionHistory: { '2026-12-21': { morning: false, evening: true, sleep: false } },
  });
  assert.equal(mergeStreakProgress(a, b, '2026-12-21').currentStreak, 41);
});

test('streak round2: gap yesterday + split today restarts at 1 (no inflation to 30)', () => {
  const past = historyOf(dayRange('2026-12-19', 30));
  const a = progress({
    currentStreak: 30, longestStreak: 30, lastCompletedDate: '2026-12-19',
    completionHistory: { ...past, '2026-12-21': { morning: true, evening: false, sleep: false } },
  });
  const b = progress({
    currentStreak: 30, longestStreak: 30, lastCompletedDate: '2026-12-19',
    completionHistory: { ...past, '2026-12-21': { morning: false, evening: true, sleep: false } },
  });
  const merged = mergeStreakProgress(a, b, '2026-12-21');
  assert.equal(merged.currentStreak, 1);
  assert.equal(merged.longestStreak, 30);
  assert.equal(merged.lastCompletedDate, '2026-12-21');
});

test('streak round2: grace yesterday bridges a split completion to 41', () => {
  const a = progress({
    currentStreak: 40, lastCompletedDate: '2026-12-19', graceUsedDates: ['2026-12-20'],
    completionHistory: { '2026-12-21': { morning: true, evening: false, sleep: false } },
  });
  const b = progress({
    currentStreak: 40, lastCompletedDate: '2026-12-19',
    completionHistory: { '2026-12-21': { morning: false, evening: true, sleep: false } },
  });
  const merged = mergeStreakProgress(a, b, '2026-12-21');
  assert.equal(merged.currentStreak, 41);
  assert.deepEqual(merged.graceUsedDates, ['2026-12-20']);
});

test('streak round2: broken streak is not revived by an old full day in history', () => {
  const a = progress({ completionHistory: historyOf(['2026-12-11']) });
  const b = progress({ completionHistory: historyOf(['2026-12-11']) });
  const merged = mergeStreakProgress(a, b, '2026-12-21');
  assert.equal(merged.currentStreak, 0);
  assert.equal(merged.lastCompletedDate, null);
});

test('streak round2: today incomplete keeps yesterday streak; broken claim drops to 0', () => {
  const alive = mergeStreakProgress(
    progress({ currentStreak: 7, lastCompletedDate: '2026-12-20', completionHistory: historyOf(dayRange('2026-12-20', 7)) }),
    progress({}),
    '2026-12-21',
  );
  assert.equal(alive.currentStreak, 7);
  assert.equal(alive.lastCompletedDate, '2026-12-20');

  const broken = mergeStreakProgress(
    progress({ currentStreak: 30, longestStreak: 30, lastCompletedDate: '2026-12-18', completionHistory: historyOf(dayRange('2026-12-18', 30)) }),
    progress({}),
    '2026-12-21',
  );
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.lastCompletedDate, null);
  assert.equal(broken.longestStreak, 30);
});

test('streak round2: grace union is sorted/deduped; auth store passes one today', () => {
  const merged = mergeStreakProgress(
    progress({ graceUsedDates: ['2026-12-02', '2026-11-01'] }),
    progress({ graceUsedDates: ['2026-12-02'] }),
    '2026-12-21',
  );
  assert.deepEqual(merged.graceUsedDates, ['2026-11-01', '2026-12-02']);
  const auth = read('store/useAuthStore.ts');
  assert.ok(auth.includes('mergeStreakProgress(local, cloud, today)'));
  assert.ok(auth.includes('}, today);'));
});

// ─── ملحوظتا الجولة ───────────────────────────────────────────────────

test('tour round2: zero percent is a word, not a dot-like ٠ glyph', () => {
  assert.equal(formatPercentArabic(0), 'صفر بالمئة');
  assert.equal(formatPercentArabic(0.4), 'صفر بالمئة');
  assert.equal(formatPercentArabic(57), '٥٧ بالمئة');
  assert.equal(formatPercentArabic(100), '١٠٠ بالمئة');
});

test('tour round2: completion card is opaque in both palettes, not translucent surface', () => {
  for (const palette of [darkColors, lightColors]) {
    assert.match(palette.dialogBackground, /^#[0-9A-Fa-f]{6}$/, 'dialogBackground opaque hex');
  }
  // سبب العيب الأصلي مؤكد: سطح الداكن شبه شفاف فعلًا.
  assert.match(darkColors.secondarySurface, /^rgba\(.*0\.12\)$/);
  const src = read('app/athkar/[category].tsx');
  const block = src.slice(src.indexOf('completionCard: {'), src.indexOf('completionTitle: {'));
  assert.ok(block.includes('backgroundColor: colors.dialogBackground'));
  assert.ok(!block.includes('backgroundColor: colors.secondarySurface'));
});
