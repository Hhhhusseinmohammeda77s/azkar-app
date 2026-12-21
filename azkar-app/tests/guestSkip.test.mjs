// Guest Skip — Hussein's three conditions (2026-12-21), behavior-tested.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const { authEventAction, performGuestSkip, performSignInRestore, shouldSync } =
  await import('../utils/guestSession.ts');
const { mergeStreakProgress } = await import('../utils/streakMerge.ts');

test('condition 1: skip signs out local-scope only, other devices untouched', async () => {
  const calls = [];
  await performGuestSkip({
    signOut: async (options) => { calls.push(['signOut', options]); return { error: null }; },
    cancelSync: () => calls.push(['cancelSync']),
    activateGuestOwner: () => calls.push(['guestOwner']),
    applyGuestState: () => calls.push(['guestState']),
  });
  const signOut = calls.find(([name]) => name === 'signOut');
  assert.deepEqual(signOut[1], { scope: 'local' });
  // Local state cleared before the network call, so no sync can race it.
  assert.deepEqual(calls.map(([n]) => n), ['cancelSync', 'guestOwner', 'guestState', 'signOut']);
});

test('condition 1b: failed local sign-out still leaves guest mode, no throw', async () => {
  let guest = false;
  await performGuestSkip({
    signOut: async () => { throw new Error('offline'); },
    cancelSync: () => {},
    activateGuestOwner: () => {},
    applyGuestState: () => { guest = true; },
    logError: () => {},
  });
  assert.equal(guest, true);
});

test('condition 2: no account sync in guest mode on any path gate', () => {
  // Guest with leftover ids still never syncs.
  assert.equal(shouldSync({ skipped: true, userId: 'u1', activeSyncUserId: 'u1' }), false);
  assert.equal(shouldSync({ skipped: true, userId: null, activeSyncUserId: null }), false);
  // Signed-in same account syncs; a different/stale account does not.
  assert.equal(shouldSync({ skipped: false, userId: 'u1', activeSyncUserId: 'u1' }), true);
  assert.equal(shouldSync({ skipped: false, userId: 'u1', activeSyncUserId: 'u2' }), false);
  assert.equal(shouldSync({ skipped: false, userId: null, activeSyncUserId: null }), false);
});

test('condition 3: re-login clears skipped, restores owner, merge-sync restores cloud', () => {
  const calls = [];
  performSignInRestore('u1', {
    mergeGuestProgress: (id) => calls.push(`guestMerge:${id}`),
    clearSkipped: () => calls.push('clearSkipped'),
    activateOwner: (id) => calls.push(`owner:${id}`),
    queueMergeSync: (id) => calls.push(`sync:${id}`),
  });
  // Guest progress merges into the account bucket before owner activation
  // and before the cloud merge-sync (Hussein, 2026-12-21).
  assert.deepEqual(calls, ['guestMerge:u1', 'clearSkipped', 'owner:u1', 'sync:u1']);
  const guestLocal = {
    totalAthkarCount: 10, currentStreak: 1, longestStreak: 1,
    lastCompletedDate: '2026-12-21',
    completionHistory: { '2026-12-21': { morning: true, evening: false, sleep: false } },
    graceUsedDates: [],
  };
  const cloud = {
    totalAthkarCount: 500, currentStreak: 40, longestStreak: 40,
    lastCompletedDate: '2026-12-20',
    completionHistory: { '2026-12-20': { morning: true, evening: true, sleep: true } },
    graceUsedDates: [],
  };
  const merged = mergeStreakProgress(guestLocal, cloud, '2026-12-21');
  assert.equal(merged.longestStreak, 40);
  assert.equal(merged.completionHistory['2026-12-20'].sleep, true);
  assert.equal(shouldSync({ skipped: false, userId: 'u1', activeSyncUserId: 'u1' }), true);
});

test('wiring: store uses local scope, gates every sync path, no PKCE', () => {
  const auth = read('store/useAuthStore.ts');
  assert.ok(auth.includes('performGuestSkip'));
  assert.ok(auth.includes("signOut({ scope: 'local' })")); // legacy initialize path
  assert.ok(!auth.includes("flowType: 'pkce'") && !auth.includes('flowType: "pkce"'));
  // scheduleSync, retrySync, AppState all pass the guest gate.
  assert.ok((auth.match(/shouldSync\(/g) ?? []).length >= 3);
  // Guest state clears user/session, not just the skipped flag.
  assert.ok(auth.includes('user: null, session: null, skipped: true'));
});

test('blocker: leftover-session events cannot resurrect account in guest mode', () => {
  assert.equal(authEventAction(true, 'INITIAL_SESSION', true), 'suppress-guest');
  assert.equal(authEventAction(true, 'TOKEN_REFRESHED', true), 'suppress-guest');
  assert.equal(authEventAction(true, 'SIGNED_IN', true), 'restore');
  assert.equal(authEventAction(true, 'SIGNED_OUT', false), 'normal');
  assert.equal(authEventAction(false, 'TOKEN_REFRESHED', true), 'normal');
  const auth = read('store/useAuthStore.ts');
  assert.ok(auth.includes("authEventAction(get().skipped, event, !!newSession) === 'suppress-guest'"));
  // Central gate inside queueSync itself, not only at callers.
  assert.ok(auth.includes('Central guest gate'));
  // Explicit sign-out while guest: local scope, no queued sync.
  assert.ok(auth.includes('Guest mode: never queue account sync, never global sign-out.'));
});
