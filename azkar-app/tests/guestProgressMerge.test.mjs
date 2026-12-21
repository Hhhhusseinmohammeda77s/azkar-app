// Guest progress inheritance (Hussein, 2026-12-21): a week as guest then
// sign-in must not erase what the user did; merge once per guest epoch,
// no loss, no duplication, guest bucket cleared after successful merge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const { GUEST_EPOCH_KEY, GuestMergeError, mergeGuestProgressIntoAccount } =
  await import('../utils/guestProgressMerge.ts');

const TODAY = '2026-12-21';

class FakeStorage {
  constructor() { this.map = new Map(); }
  getString(key) { return this.map.get(key); }
  set(key, value) { this.map.set(key, value); }
  remove(key) { this.map.delete(key); }
}

const makeStorages = () => ({
  auth: new FakeStorage(),
  streak: new FakeStorage(),
  tasbeeh: new FakeStorage(),
  preferences: new FakeStorage(),
  customZekr: new FakeStorage(),
  customGroups: new FakeStorage(),
  reader: new FakeStorage(),
  searchHistory: new FakeStorage(),
});

const seed = (storages, storageName, owner, key, value) => {
  storages[storageName].set(
    `owner:${owner}:${key}`,
    typeof value === 'string' ? value : JSON.stringify(value),
  );
};

const readAccount = (storages, storageName, userId, key) =>
  JSON.parse(storages[storageName].getString(`owner:${userId}:${key}`));

const guestKeys = (storages) =>
  Object.entries(storages).flatMap(([name, storage]) =>
    [...storage.map.keys()].filter((key) => key.startsWith('owner:guest:')).map((key) => `${name}:${key}`));

const weekHistory = Object.fromEntries(
  ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21']
    .map((date) => [date, { morning: true, evening: true, sleep: true }]),
);

const seedGuestWeek = (storages) => {
  seed(storages, 'streak', 'guest', 'streakData', {
    currentStreak: 7, longestStreak: 7, lastCompletedDate: TODAY,
    firstUseDate: '2026-12-15', completionHistory: weekHistory,
    graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 374,
  });
  seed(storages, 'tasbeeh', 'guest', 'dailyProgress', { 'json-morning-0': 3, 'custom-1': 2 });
  seed(storages, 'tasbeeh', 'guest', 'lastResetDate', TODAY);
  seed(storages, 'tasbeeh', 'guest', 'completedToday', ['json-morning-0']);
  seed(storages, 'tasbeeh', 'guest', 'categoryVisits', { 'أذكار الصباح': 7 });
  seed(storages, 'tasbeeh', 'guest', 'lastEntryTimestamp', { 'أذكار الصباح': 1000 });
  seed(storages, 'preferences', 'guest', 'favorites', ['json-morning-0', 'custom-1']);
  seed(storages, 'customZekr', 'guest', 'customAthkar', {
    'custom-1': { category: 'فئتي', zekr: 'ذكر خاص', description: '', count: 3, reference: '', search: 'فئتي' },
  });
  seed(storages, 'customGroups', 'guest', 'customGroups', [
    { id: 'group-g1', title: 'مجموعتي', categoryRefs: ['أذكار الصباح'], createdAt: '2026-12-15T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' },
  ]);
  seed(storages, 'customGroups', 'guest', 'customCategories', [
    { id: 'cat-g1', title: 'فئتي', parentGroupId: 'group-g1', createdAt: '2026-12-15T00:00:00.000Z' },
  ]);
  seed(storages, 'reader', 'guest', 'modeByWard', { 'ward:daily': 'sabha' });
  seed(storages, 'searchHistory', 'guest', 'searchHistory', ['الكرسي']);
  storages.auth.set(GUEST_EPOCH_KEY, 'epoch-week');
};

test('week as guest then sign-in: nothing erased, guest bucket cleared', () => {
  const storages = makeStorages();
  seedGuestWeek(storages);

  const result = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  });

  assert.equal(result.status, 'merged');
  const streak = readAccount(storages, 'streak', 'u1', 'streakData');
  assert.equal(streak.totalAthkarCount, 374);
  assert.equal(streak.currentStreak, 7);
  assert.equal(streak.longestStreak, 7);
  assert.equal(streak.firstUseDate, '2026-12-15');
  assert.deepEqual(Object.keys(streak.completionHistory).sort(), Object.keys(weekHistory).sort());
  assert.deepEqual(readAccount(storages, 'tasbeeh', 'u1', 'dailyProgress'), { 'json-morning-0': 3, 'custom-1': 2 });
  assert.deepEqual(readAccount(storages, 'tasbeeh', 'u1', 'completedToday'), ['json-morning-0']);
  assert.deepEqual(readAccount(storages, 'preferences', 'u1', 'favorites'), ['json-morning-0', 'custom-1']);
  assert.equal(readAccount(storages, 'customZekr', 'u1', 'customAthkar')['custom-1'].category, 'فئتي');
  assert.equal(readAccount(storages, 'customGroups', 'u1', 'customGroups')[0].title, 'مجموعتي');
  assert.equal(readAccount(storages, 'customGroups', 'u1', 'customCategories')[0].title, 'فئتي');
  assert.equal(readAccount(storages, 'reader', 'u1', 'modeByWard')['ward:daily'], 'sabha');
  assert.deepEqual(readAccount(storages, 'searchHistory', 'u1', 'searchHistory'), ['الكرسي']);
  // After success the guest bucket is cleared and the epoch retired, so the
  // same guest period cannot merge again or leak into another account.
  assert.deepEqual(guestKeys(storages), []);
  assert.equal(storages.auth.getString(GUEST_EPOCH_KEY), undefined);
});

test('same-day conflict: history OR, daily state max, lifetime taps add once', () => {
  const storages = makeStorages();
  // Account did morning today; guest did evening+sleep today.
  seed(storages, 'streak', 'u1', 'streakData', {
    currentStreak: 40, longestStreak: 40, lastCompletedDate: '2026-12-20',
    firstUseDate: '2026-11-01',
    completionHistory: { '2026-12-20': { morning: true, evening: true, sleep: false }, [TODAY]: { morning: true, evening: false, sleep: false } },
    graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 500,
  });
  seed(storages, 'tasbeeh', 'u1', 'dailyProgress', { a: 2, b: 1 });
  seed(storages, 'tasbeeh', 'u1', 'lastResetDate', TODAY);
  seed(storages, 'tasbeeh', 'u1', 'completedToday', []);
  seed(storages, 'preferences', 'u1', 'favorites', ['a']);
  seed(storages, 'customGroups', 'u1', 'customCategories', [
    { id: 'cat-a1', title: 'فئتي', parentGroupId: 'group-a1', createdAt: '2026-11-01T00:00:00.000Z' },
  ]);
  seed(storages, 'customGroups', 'u1', 'customGroups', [
    { id: 'group-a1', title: 'مجموعة الحساب', categoryRefs: [], createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z' },
  ]);

  seed(storages, 'streak', 'guest', 'streakData', {
    currentStreak: 0, longestStreak: 1, lastCompletedDate: null,
    firstUseDate: TODAY,
    completionHistory: { [TODAY]: { morning: false, evening: true, sleep: true } },
    graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 10,
  });
  seed(storages, 'tasbeeh', 'guest', 'dailyProgress', { a: 1, c: 3 });
  seed(storages, 'tasbeeh', 'guest', 'lastResetDate', TODAY);
  seed(storages, 'tasbeeh', 'guest', 'completedToday', ['c']);
  seed(storages, 'preferences', 'guest', 'favorites', ['c']);
  // Guest category title collides with the account category: no duplicate.
  seed(storages, 'customGroups', 'guest', 'customCategories', [
    { id: 'cat-g9', title: 'فئتي', parentGroupId: 'group-g9', createdAt: '2026-12-21T00:00:00.000Z' },
  ]);
  seed(storages, 'customZekr', 'guest', 'customAthkar', {
    'custom-9': { category: 'فئتي', zekr: 'ذكر', description: '', count: 1, reference: '', search: 'فئتي' },
  });
  storages.auth.set(GUEST_EPOCH_KEY, 'epoch-conflict');

  const result = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-conflict', today: TODAY,
  });

  assert.equal(result.status, 'merged');
  const streak = readAccount(storages, 'streak', 'u1', 'streakData');
  assert.deepEqual(streak.completionHistory[TODAY], { morning: true, evening: true, sleep: true });
  assert.equal(streak.totalAthkarCount, 510); // 500 account + 10 distinct guest taps
  assert.equal(streak.firstUseDate, '2026-11-01');
  // Daily progress is state, not an event log: higher count wins, no 2+1=3
  // inflation past what either side actually reached today.
  assert.deepEqual(readAccount(storages, 'tasbeeh', 'u1', 'dailyProgress'), { a: 2, b: 1, c: 3 });
  assert.deepEqual(readAccount(storages, 'tasbeeh', 'u1', 'completedToday'), ['c']);
  assert.deepEqual(readAccount(storages, 'preferences', 'u1', 'favorites'), ['a', 'c']);
  const categories = readAccount(storages, 'customGroups', 'u1', 'customCategories');
  assert.equal(categories.filter((c) => c.title === 'فئتي').length, 1);
  assert.equal(readAccount(storages, 'customZekr', 'u1', 'customAthkar')['custom-9'].category, 'فئتي');
});

test('re-sign-in does not repeat the merge; a new guest period merges its own delta', () => {
  const storages = makeStorages();
  seedGuestWeek(storages);
  mergeGuestProgressIntoAccount(storages, { userId: 'u1', epochId: 'epoch-week', today: TODAY });
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 374);

  // Immediate re-sign-in: guest bucket empty, nothing re-added.
  storages.auth.set(GUEST_EPOCH_KEY, 'epoch-empty');
  const again = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-empty', today: TODAY,
  });
  assert.equal(again.status, 'no-guest-data');
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 374);

  // Leftover of the consumed epoch (crash before clearing) cannot re-merge.
  seedGuestWeek(storages); // restores guest bucket + epoch-week
  const leftover = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  });
  assert.equal(leftover.status, 'already-merged');
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 374);
  assert.deepEqual(guestKeys(storages), []);

  // A genuinely new guest period (new epoch) merges only its own progress.
  seed(storages, 'streak', 'guest', 'streakData', {
    currentStreak: 7, longestStreak: 7, lastCompletedDate: TODAY,
    firstUseDate: TODAY,
    completionHistory: { [TODAY]: { morning: true, evening: true, sleep: true } },
    graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 5,
  });
  storages.auth.set(GUEST_EPOCH_KEY, 'epoch-second');
  const second = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-second', today: TODAY,
  });
  assert.equal(second.status, 'merged');
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 379);
});

test('interrupted merge recovers from journal without double-adding', () => {
  const storages = makeStorages();
  seedGuestWeek(storages);
  const realSet = storages.tasbeeh.set.bind(storages.tasbeeh);
  let failOnce = true;
  storages.tasbeeh.set = (key, value) => {
    if (failOnce && key === 'owner:u1:dailyProgress') {
      failOnce = false;
      throw new Error('disk full');
    }
    realSet(key, value);
  };

  assert.throws(
    () => mergeGuestProgressIntoAccount(storages, { userId: 'u1', epochId: 'epoch-week', today: TODAY }),
    /disk full/,
  );
  // Guest bucket retained for recovery; streak already applied once.
  assert.ok(guestKeys(storages).length > 0);
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 374);

  const recovered = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  });
  assert.equal(recovered.status, 'recovered');
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 374);
  assert.deepEqual(readAccount(storages, 'tasbeeh', 'u1', 'dailyProgress'), { 'json-morning-0': 3, 'custom-1': 2 });
  assert.deepEqual(guestKeys(storages), []);
});

test('journaled merge cannot be rerouted to a different account', () => {
  const storages = makeStorages();
  seedGuestWeek(storages);
  const realSet = storages.tasbeeh.set.bind(storages.tasbeeh);
  storages.tasbeeh.set = (key, value) => {
    if (key === 'owner:u1:dailyProgress') throw new Error('disk full');
    realSet(key, value);
  };
  assert.throws(() => mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  }));

  const blocked = mergeGuestProgressIntoAccount(storages, {
    userId: 'u2', epochId: 'epoch-week', today: TODAY,
  });
  assert.equal(blocked.status, 'blocked-other-account');
  assert.equal(storages.streak.getString('owner:u2:streakData'), undefined);
  assert.ok(guestKeys(storages).length > 0);
});

test('corrupt guest data aborts merge and retains the guest bucket', () => {
  const storages = makeStorages();
  storages.streak.set('owner:guest:streakData', '{not json');
  storages.auth.set(GUEST_EPOCH_KEY, 'epoch-corrupt');
  assert.throws(
    () => mergeGuestProgressIntoAccount(storages, { userId: 'u1', epochId: 'epoch-corrupt', today: TODAY }),
    GuestMergeError,
  );
  assert.equal(storages.streak.getString('owner:guest:streakData'), '{not json');
  assert.equal(storages.streak.getString('owner:u1:streakData'), undefined);
});

test('wiring: sign-in merges before owner activation and cloud sync', () => {
  const auth = read('store/useAuthStore.ts');
  assert.ok(auth.includes('mergeGuestProgressForSignIn'));
  assert.ok(auth.includes('mergeGuestProgress: (id) =>'));
  assert.ok(auth.includes('recoverGuestProgressMerge()'));
  assert.ok(auth.includes('ensureGuestEpoch()'));
  // Pending cloud delta must not clear while a merge journal is pending,
  // or recovery would re-record it and double-count guest taps.
  assert.ok(auth.includes('guestDeltaValid && !hasGuestMergeJournal()'));
  const guestSession = read('utils/guestSession.ts');
  const mergeAt = guestSession.indexOf('deps.mergeGuestProgress?.(userId)');
  const clearAt = guestSession.indexOf('deps.clearSkipped()');
  const ownerAt = guestSession.indexOf('deps.activateOwner(userId)');
  const syncAt = guestSession.indexOf('deps.queueMergeSync(userId)');
  assert.ok(mergeAt !== -1 && mergeAt < clearAt && clearAt < ownerAt && ownerAt < syncAt);
});

test('guest progress added after an interrupted merge adds only its delta', () => {
  const storages = makeStorages();
  seedGuestWeek(storages);
  const realSet = storages.tasbeeh.set.bind(storages.tasbeeh);
  let failOnce = true;
  storages.tasbeeh.set = (key, value) => {
    if (failOnce && key === 'owner:u1:dailyProgress') {
      failOnce = false;
      throw new Error('disk full');
    }
    realSet(key, value);
  };
  assert.throws(() => mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  }));
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 374);

  // Guest keeps counting before the next sign-in: +5 taps, visits 7 -> 9.
  const guestStreak = JSON.parse(storages.streak.getString('owner:guest:streakData'));
  guestStreak.totalAthkarCount = 379;
  storages.streak.set('owner:guest:streakData', JSON.stringify(guestStreak));
  seed(storages, 'tasbeeh', 'guest', 'categoryVisits', { 'أذكار الصباح': 9 });

  const recovered = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  });
  assert.equal(recovered.status, 'recovered');
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 379);
  assert.equal(readAccount(storages, 'tasbeeh', 'u1', 'categoryVisits')['أذكار الصباح'], 9);
  assert.deepEqual(guestKeys(storages), []);
});

test('interrupting the delta merge itself does not re-add the baseline', () => {
  for (const failAt of ['streak', 'tasbeeh']) {
    const storages = makeStorages();
    seed(storages, 'streak', 'guest', 'streakData', {
      currentStreak: 1, longestStreak: 1, lastCompletedDate: TODAY, firstUseDate: TODAY,
      completionHistory: { [TODAY]: { morning: true, evening: true, sleep: false } },
      graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 100,
    });
    seed(storages, 'tasbeeh', 'guest', 'categoryVisits', { 'أذكار الصباح': 7 });
    seed(storages, 'tasbeeh', 'guest', 'lastResetDate', TODAY);
    storages.auth.set(GUEST_EPOCH_KEY, 'epoch-delta');
    mergeGuestProgressIntoAccount(storages, { userId: 'u1', epochId: 'epoch-delta', today: TODAY });
    assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 100);

    // Guest evolves after the merge: 100 -> 105 taps, 7 -> 9 visits.
    seed(storages, 'streak', 'guest', 'streakData', {
      currentStreak: 1, longestStreak: 1, lastCompletedDate: TODAY, firstUseDate: TODAY,
      completionHistory: { [TODAY]: { morning: true, evening: true, sleep: true } },
      graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 105,
    });
    seed(storages, 'tasbeeh', 'guest', 'categoryVisits', { 'أذكار الصباح': 9 });
    seed(storages, 'tasbeeh', 'guest', 'lastResetDate', TODAY);
    storages.auth.set(GUEST_EPOCH_KEY, 'epoch-delta');

    const target = storages[failAt];
    const realSet = target.set.bind(target);
    let failOnce = true;
    target.set = (key, value) => {
      if (failOnce && key.startsWith('owner:u1:')) {
        failOnce = false;
        throw new Error(`crash at ${failAt}`);
      }
      realSet(key, value);
    };
    assert.throws(() => mergeGuestProgressIntoAccount(storages, {
      userId: 'u1', epochId: 'epoch-delta', today: TODAY,
    }), new RegExp(`crash at ${failAt}`));
    target.set = realSet;

    const recovered = mergeGuestProgressIntoAccount(storages, {
      userId: 'u1', epochId: 'epoch-delta', today: TODAY,
    });
    assert.equal(recovered.status, 'recovered', failAt);
    assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 105, failAt);
    assert.equal(readAccount(storages, 'tasbeeh', 'u1', 'categoryVisits')['أذكار الصباح'], 9, failAt);
    assert.deepEqual(guestKeys(storages), [], failAt);
  }
});

test('crash after categoryVisits write, before journal update, does not double visits', () => {
  const storages = makeStorages();
  seedGuestWeek(storages);
  const realAuthSet = storages.auth.set.bind(storages.auth);
  let failOnce = true;
  storages.auth.set = (key, value) => {
    if (failOnce && key === 'guestProgressMergeJournal'
      && JSON.parse(value).appliedStorages.includes('tasbeeh')) {
      failOnce = false;
      throw new Error('crash after visits');
    }
    realAuthSet(key, value);
  };
  assert.throws(() => mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  }), /crash after visits/);
  storages.auth.set = realAuthSet;
  assert.equal(readAccount(storages, 'tasbeeh', 'u1', 'categoryVisits')['أذكار الصباح'], 7);

  const recovered = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  });
  assert.equal(recovered.status, 'recovered');
  assert.equal(readAccount(storages, 'tasbeeh', 'u1', 'categoryVisits')['أذكار الصباح'], 7);
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').totalAthkarCount, 374);
});

test('longest-streak-only guest remnant is meaningful and merges', () => {
  const storages = makeStorages();
  seed(storages, 'streak', 'guest', 'streakData', {
    currentStreak: 0, longestStreak: 30, lastCompletedDate: null, firstUseDate: '2026-11-01',
    completionHistory: {}, graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 0,
  });
  storages.auth.set(GUEST_EPOCH_KEY, 'epoch-longest');
  const result = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-longest', today: TODAY,
  });
  assert.equal(result.status, 'merged');
  assert.equal(readAccount(storages, 'streak', 'u1', 'streakData').longestStreak, 30);
});

test('cloud total advanced during guest period does not swallow guest taps', async () => {
  const { totalWithGuestCloudDelta } = await import('../utils/streakMerge.ts');
  // Local 500 + guest 10 = 510; cloud advanced to 520 on another device.
  assert.equal(totalWithGuestCloudDelta({
    localTotal: 510, cloudTotal: 520, snapshotTotal: 520, pendingDelta: 10,
  }), 530);
  // Local already ahead: guest taps already inside, nothing added twice.
  assert.equal(totalWithGuestCloudDelta({
    localTotal: 530, cloudTotal: 520, snapshotTotal: 530, pendingDelta: 10,
  }), 530);
  assert.equal(totalWithGuestCloudDelta({
    localTotal: 510, cloudTotal: null, snapshotTotal: 510, pendingDelta: 10,
  }), 510);
});

test('pending cloud delta is recorded before streak write, so a kill cannot lose it', () => {
  const storages = makeStorages();
  seedGuestWeek(storages);
  const realSet = storages.streak.set.bind(storages.streak);
  let failOnce = true;
  storages.streak.set = (key, value) => {
    if (failOnce && key === 'owner:u1:streakData') {
      failOnce = false;
      throw new Error('killed mid-merge');
    }
    realSet(key, value);
  };
  assert.throws(() => mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  }), /killed mid-merge/);
  const pending = JSON.parse(storages.auth.getString('guestMergeCloudDelta'));
  assert.equal(pending.u1.delta, 374);
  assert.equal(pending.u1.receiptIds.length, 1);

  storages.streak.set = realSet;
  const recovered = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  });
  assert.equal(recovered.status, 'recovered');
  // Recovery does not record the same delta twice.
  assert.equal(JSON.parse(storages.auth.getString('guestMergeCloudDelta')).u1.delta, 374);
});

test('account visits added while journal pending survive recovery', () => {
  const storages = makeStorages();
  seed(storages, 'tasbeeh', 'u1', 'categoryVisits', { 'أذكار الصباح': 7 });
  seed(storages, 'tasbeeh', 'u1', 'lastResetDate', TODAY);
  seedGuestWeek(storages); // guest visits 7, deterministic merged = 14
  const realSet = storages.tasbeeh.set.bind(storages.tasbeeh);
  let failOnce = true;
  storages.tasbeeh.set = (key, value) => {
    if (failOnce && key === 'owner:u1:dailyProgress') {
      failOnce = false;
      throw new Error('crash before tasbeeh');
    }
    realSet(key, value);
  };
  assert.throws(() => mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  }), /crash before tasbeeh/);
  storages.tasbeeh.set = realSet;
  // Account used meanwhile: visits 7 -> 8.
  seed(storages, 'tasbeeh', 'u1', 'categoryVisits', { 'أذكار الصباح': 8 });

  const recovered = mergeGuestProgressIntoAccount(storages, {
    userId: 'u1', epochId: 'epoch-week', today: TODAY,
  });
  assert.equal(recovered.status, 'recovered');
  assert.equal(readAccount(storages, 'tasbeeh', 'u1', 'categoryVisits')['أذكار الصباح'], 15);
});

test('cloud delta already uploaded is not re-added after a lost response', async () => {
  const { totalWithGuestCloudDelta } = await import('../utils/streakMerge.ts');
  // Upload of snapshot 530 landed, response/clear lost, cloud advanced to 540.
  assert.equal(totalWithGuestCloudDelta({
    localTotal: 530, cloudTotal: 540, snapshotTotal: 540,
    pendingDelta: 10, syncingSnapshotTotal: 530,
  }), 540);
  // Upload never landed (cloud 525 < snapshot 530): delta still rides on top.
  assert.equal(totalWithGuestCloudDelta({
    localTotal: 510, cloudTotal: 525, snapshotTotal: 525,
    pendingDelta: 10, syncingSnapshotTotal: 530,
  }), 535);
});
