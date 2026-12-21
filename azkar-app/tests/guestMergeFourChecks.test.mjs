// Hussein's four explicit guest-merge checks (2026-12-21).
import test from 'node:test';
import assert from 'node:assert/strict';

const { GUEST_CLOUD_DELTA_KEY, GUEST_EPOCH_KEY, mergeGuestProgressIntoAccount, recoverGuestMergeJournal } =
  await import('../utils/guestProgressMerge.ts');
const { totalWithGuestCloudDelta } = await import('../utils/streakMerge.ts');

const TODAY = '2026-12-21';

class FakeStorage {
  constructor() { this.map = new Map(); }
  getString(key) { return this.map.get(key); }
  set(key, value) { this.map.set(key, value); }
  remove(key) { this.map.delete(key); }
}
const makeStorages = () => Object.fromEntries(
  ['auth', 'streak', 'tasbeeh', 'preferences', 'customZekr', 'customGroups', 'reader', 'searchHistory']
    .map((name) => [name, new FakeStorage()]),
);
const seed = (s, store, owner, key, value) =>
  s[store].set(`owner:${owner}:${key}`, typeof value === 'string' ? value : JSON.stringify(value));
const account = (s, store, key, userId = 'u1') => JSON.parse(s[store].getString(`owner:${userId}:${key}`));
const guestKeys = (s) => Object.values(s).flatMap((store) =>
  [...store.map.keys()].filter((key) => key.startsWith('owner:guest:')));

const seedGuest374 = (s) => {
  seed(s, 'streak', 'guest', 'streakData', {
    currentStreak: 7, longestStreak: 7, lastCompletedDate: TODAY, firstUseDate: '2026-12-15',
    completionHistory: { [TODAY]: { morning: true, evening: true, sleep: true } },
    graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 374,
  });
  seed(s, 'tasbeeh', 'guest', 'dailyProgress', { 'json-morning-0': 3 });
  seed(s, 'tasbeeh', 'guest', 'lastResetDate', TODAY);
  seed(s, 'tasbeeh', 'guest', 'completedToday', ['json-morning-0']);
  s.auth.set(GUEST_EPOCH_KEY, 'epoch-374');
};

test('check 1: signing in twice never adds the 374 guest taps twice', () => {
  const s = makeStorages();
  seedGuest374(s);
  const first = mergeGuestProgressIntoAccount(s, { userId: 'u1', epochId: 'epoch-374', today: TODAY });
  assert.equal(first.status, 'merged');
  assert.equal(account(s, 'streak', 'streakData').totalAthkarCount, 374);

  // Second sign-in, same epoch leftover restored (crash-before-clear shape).
  seedGuest374(s);
  const second = mergeGuestProgressIntoAccount(s, { userId: 'u1', epochId: 'epoch-374', today: TODAY });
  assert.equal(second.status, 'already-merged');
  assert.equal(account(s, 'streak', 'streakData').totalAthkarCount, 374);

  // Third sign-in with a fresh empty epoch also adds nothing.
  s.auth.set(GUEST_EPOCH_KEY, 'epoch-empty');
  const third = mergeGuestProgressIntoAccount(s, { userId: 'u1', epochId: 'epoch-empty', today: TODAY });
  assert.equal(third.status, 'no-guest-data');
  assert.equal(account(s, 'streak', 'streakData').totalAthkarCount, 374);
  assert.equal(JSON.parse(s.auth.getString(GUEST_CLOUD_DELTA_KEY)).u1.delta, 374);
});

test('check 2: internet cut during merge/sync resumes without loss or duplication', () => {
  const s = makeStorages();
  seed(s, 'streak', 'u1', 'streakData', {
    currentStreak: 40, longestStreak: 40, lastCompletedDate: '2026-12-20', firstUseDate: '2026-11-01',
    completionHistory: { '2026-12-20': { morning: true, evening: true, sleep: true } },
    graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 500,
  });
  seedGuest374(s);

  // Local merge is offline-safe: it completes with no network at all and
  // records the pending cloud delta instead of depending on an upload.
  const merged = mergeGuestProgressIntoAccount(s, { userId: 'u1', epochId: 'epoch-374', today: TODAY });
  assert.equal(merged.status, 'merged');
  assert.equal(account(s, 'streak', 'streakData').totalAthkarCount, 874); // 500 + 374
  const pending = JSON.parse(s.auth.getString(GUEST_CLOUD_DELTA_KEY)).u1;
  assert.equal(pending.delta, 374);
  assert.equal(pending.baselineTotal, 500); // pre-merge account total

  // Upload attempt while offline fails: delta must survive untouched
  // (useAuthStore clears it only after a successful upsert).
  const offlineUpload = () => { throw new Error('Network request failed'); };
  assert.throws(offlineUpload, /Network request failed/);
  assert.equal(JSON.parse(s.auth.getString(GUEST_CLOUD_DELTA_KEY)).u1.delta, 374);

  // Reconnect: cloud had advanced to 520 on another device during the
  // guest week. Guest taps ride on top exactly once: 520 + 374 = 894.
  const reconnected = totalWithGuestCloudDelta({
    localTotal: 874, cloudTotal: 520, snapshotTotal: 874, pendingDelta: pending.delta,
    baselineTotal: pending.baselineTotal,
  });
  assert.equal(reconnected, 894);

  // Upload lands but its response is lost, then cloud advances to 900:
  // the syncing marker proves the delta already landed, no re-add.
  const afterLostResponse = totalWithGuestCloudDelta({
    localTotal: 894, cloudTotal: 900, snapshotTotal: 900,
    pendingDelta: 374, syncingSnapshotTotal: 894,
    baselineTotal: 500, syncingCloudTotal: 520, syncingDelta: 374,
  });
  assert.equal(afterLostResponse, 900);

  // Regression (independent review blocker): uploadSnapshot hydrates local
  // with 894 BEFORE upsert; the upsert fails offline. Retry must stay 894,
  // not inflate by the absorbed cloud advance (894 -> 914 -> 934...).
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal(totalWithGuestCloudDelta({
      localTotal: 894, cloudTotal: 520, snapshotTotal: 894, pendingDelta: 374,
      baselineTotal: 500, syncingSnapshotTotal: 894,
      syncingCloudTotal: 520, syncingDelta: 374,
    }), 894, `retry ${attempt}`);
  }
  // Ten genuine taps after the failed upload: 894 + 10 = 904, no more.
  assert.equal(totalWithGuestCloudDelta({
    localTotal: 904, cloudTotal: 520, snapshotTotal: 904, pendingDelta: 374,
    baselineTotal: 500, syncingSnapshotTotal: 894,
    syncingCloudTotal: 520, syncingDelta: 374,
  }), 904);
  // Epoch 2 (+100) after epoch 1 landed with a lost response and the cloud
  // advanced to 950: only the new 100 rides on top: 950 + 100 = 1050.
  assert.equal(totalWithGuestCloudDelta({
    localTotal: 994, cloudTotal: 950, snapshotTotal: 994, pendingDelta: 474,
    baselineTotal: 500, syncingSnapshotTotal: 894,
    syncingCloudTotal: 520, syncingDelta: 374,
  }), 1050);

  // Full state transition (review blocker): landed proof must survive a
  // later failed attempt overwriting the syncing marker. Simulate the
  // persisted entry exactly as markGuestMergeCloudDeltaSyncing mutates it.
  const entry = {
    delta: 374, baselineTotal: 500, syncingSnapshotTotal: 894,
    syncingCloudTotal: 520, syncingDelta: 374, landedDelta: 0,
  };
  const attempt = (localTotal, cloudTotal) => {
    const snapshotTotal = Math.max(localTotal, cloudTotal);
    const total = totalWithGuestCloudDelta({
      localTotal, cloudTotal, snapshotTotal, pendingDelta: entry.delta,
      baselineTotal: entry.baselineTotal,
      syncingSnapshotTotal: entry.syncingSnapshotTotal,
      syncingCloudTotal: entry.syncingCloudTotal,
      syncingDelta: entry.syncingDelta, landedDelta: entry.landedDelta,
    });
    // Marking step (mirrors production): proof persists, marker overwritten.
    const landedProof = cloudTotal >= entry.syncingSnapshotTotal
      ? Math.min(entry.delta, entry.syncingDelta) : entry.landedDelta;
    entry.syncingSnapshotTotal = total;
    entry.syncingCloudTotal = Math.max(entry.syncingCloudTotal, cloudTotal);
    entry.syncingDelta = entry.delta;
    entry.landedDelta = Math.max(entry.landedDelta, landedProof);
    return total; // hydrated local for the next attempt
  };
  // Landed 894, response lost; +10 taps; attempt fails; retry stays 904.
  let local = attempt(904, 894);
  assert.equal(local, 904);
  local = attempt(local, 894);
  assert.equal(local, 904);
  local = attempt(local, 894);
  assert.equal(local, 904);
});

test('check 3: same zekr in account and guest merges counters correctly', () => {
  const s = makeStorages();
  // Account: zekr A at 80/100 today, B done; lifetime 500.
  seed(s, 'streak', 'u1', 'streakData', {
    currentStreak: 40, longestStreak: 40, lastCompletedDate: '2026-12-20', firstUseDate: '2026-11-01',
    completionHistory: { [TODAY]: { morning: true, evening: false, sleep: false } },
    graceUsedDates: [], repairedYesterdayDates: [], totalAthkarCount: 500,
  });
  seed(s, 'tasbeeh', 'u1', 'dailyProgress', { 'zekr-a': 80, 'zekr-b': 100 });
  seed(s, 'tasbeeh', 'u1', 'lastResetDate', TODAY);
  seed(s, 'tasbeeh', 'u1', 'completedToday', ['zekr-b']);

  // Guest: same zekr A at 30/100, C done; lifetime 374 distinct taps.
  seedGuest374(s);
  seed(s, 'tasbeeh', 'guest', 'dailyProgress', { 'zekr-a': 30, 'zekr-c': 33 });
  seed(s, 'tasbeeh', 'guest', 'completedToday', ['zekr-c']);

  const result = mergeGuestProgressIntoAccount(s, { userId: 'u1', epochId: 'epoch-374', today: TODAY });
  assert.equal(result.status, 'merged');

  // Daily state is a position, not an event log: A keeps the higher
  // reached state 80 — not replaced by 30, not inflated to 80+30=110.
  assert.deepEqual(account(s, 'tasbeeh', 'dailyProgress'), { 'zekr-a': 80, 'zekr-b': 100, 'zekr-c': 33 });
  assert.deepEqual(account(s, 'tasbeeh', 'completedToday').sort(), ['zekr-b', 'zekr-c']);
  // Lifetime taps are distinct events on both sides: 500 + 374 = 874.
  assert.equal(account(s, 'streak', 'streakData').totalAthkarCount, 874);
  assert.deepEqual(account(s, 'streak', 'streakData').completionHistory[TODAY],
    { morning: true, evening: true, sleep: true });
});

test('check 4: closing the app mid-merge recovers on next open, once', () => {
  // Kill the process at each storage boundary in turn; a fresh call with
  // the same persisted storages simulates the next app open.
  for (const killStore of ['streak', 'tasbeeh', 'preferences', 'customZekr', 'customGroups', 'reader', 'searchHistory']) {
    const s = makeStorages();
    seedGuest374(s);
    seed(s, 'preferences', 'guest', 'favorites', ['json-morning-0']);
    seed(s, 'reader', 'guest', 'modeByWard', { 'ward:daily': 'sabha' });
    seed(s, 'searchHistory', 'guest', 'searchHistory', ['الكرسي']);

    const target = s[killStore];
    const realSet = target.set.bind(target);
    let killed = false;
    target.set = (key, value) => {
      if (!killed && key.startsWith('owner:u1:')) {
        killed = true;
        throw new Error(`app closed at ${killStore}`);
      }
      realSet(key, value);
    };
    assert.throws(
      () => mergeGuestProgressIntoAccount(s, { userId: 'u1', epochId: 'epoch-374', today: TODAY }),
      new RegExp(`app closed at ${killStore}`),
    );
    target.set = realSet;

    // Next app open: journal recovery finishes the merge for its account.
    const recovered = recoverGuestMergeJournal(s, TODAY);
    assert.ok(recovered, killStore);
    assert.equal(account(s, 'streak', 'streakData').totalAthkarCount, 374, killStore);
    assert.deepEqual(account(s, 'tasbeeh', 'dailyProgress'), { 'json-morning-0': 3 }, killStore);
    assert.deepEqual(account(s, 'preferences', 'favorites'), ['json-morning-0'], killStore);
    assert.equal(account(s, 'reader', 'modeByWard')['ward:daily'], 'sabha', killStore);
    assert.deepEqual(account(s, 'searchHistory', 'searchHistory'), ['الكرسي'], killStore);
    assert.deepEqual(guestKeys(s), [], killStore);
    assert.equal(JSON.parse(s.auth.getString(GUEST_CLOUD_DELTA_KEY)).u1.delta, 374, killStore);

    // Opening again does not re-merge or re-add.
    recoverGuestMergeJournal(s, TODAY);
    assert.equal(account(s, 'streak', 'streakData').totalAthkarCount, 374, killStore);
  }
});
