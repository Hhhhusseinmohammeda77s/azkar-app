// MMKV adapter for guest-progress merge (pure logic in guestProgressMerge.ts).
import { createMMKV } from 'react-native-mmkv';
import {
  GUEST_EPOCH_KEY,
  mergeGuestProgressIntoAccount,
  readGuestMergeJournal,
  reconcileConsumedGuestEpoch,
  recoverGuestMergeJournal,
  type GuestMergeResult,
  type GuestMergeStorages,
} from '@/utils/guestProgressMerge';

const storages = (): GuestMergeStorages => ({
  auth: createMMKV({ id: 'auth-storage' }),
  streak: createMMKV({ id: 'streak-storage' }),
  tasbeeh: createMMKV({ id: 'tasbeeh-storage' }),
  preferences: createMMKV({ id: 'preferences-storage' }),
  customZekr: createMMKV({ id: 'custom-zekr-storage' }),
  customGroups: createMMKV({ id: 'custom-groups-storage' }),
  reader: createMMKV({ id: 'reader-storage' }),
  searchHistory: createMMKV({ id: 'search-history-storage' }),
});

import { GUEST_CLOUD_DELTA_KEY as CLOUD_DELTA_KEY } from '@/utils/guestProgressMerge';

export interface GuestMergeCloudDelta {
  delta: number;
  receiptIds: string[];
  syncingSnapshotTotal?: number;
  baselineTotal?: number;
  syncingCloudTotal?: number;
  syncingDelta?: number;
  landedDelta?: number;
}

type CloudDeltaMap = Record<string, GuestMergeCloudDelta>;

const readCloudDeltaMap = (auth: GuestMergeStorages['auth']): CloudDeltaMap => {
  try {
    const raw = auth.getString(CLOUD_DELTA_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

export const readGuestMergeCloudDelta = (userId: string): GuestMergeCloudDelta | null => {
  const entry = readCloudDeltaMap(storages().auth)[userId];
  if (!entry || typeof entry.delta !== 'number' || entry.delta <= 0) return null;
  return {
    delta: Math.floor(entry.delta),
    receiptIds: Array.isArray(entry.receiptIds)
      ? entry.receiptIds.filter((id): id is string => typeof id === 'string')
      : [],
    ...(typeof entry.syncingSnapshotTotal === 'number'
      ? { syncingSnapshotTotal: entry.syncingSnapshotTotal }
      : {}),
    ...(typeof entry.baselineTotal === 'number'
      ? { baselineTotal: Math.floor(entry.baselineTotal) }
      : {}),
    ...(typeof entry.syncingCloudTotal === 'number'
      ? { syncingCloudTotal: Math.floor(entry.syncingCloudTotal) }
      : {}),
    ...(typeof entry.syncingDelta === 'number'
      ? { syncingDelta: Math.floor(entry.syncingDelta) }
      : {}),
    ...(typeof entry.landedDelta === 'number'
      ? { landedDelta: Math.floor(entry.landedDelta) }
      : {}),
  };
};

export const clearGuestMergeCloudDelta = (userId: string): void => {
  const all = storages();
  const map = readCloudDeltaMap(all.auth);
  if (!(userId in map)) return;
  delete map[userId];
  all.auth.set(CLOUD_DELTA_KEY, JSON.stringify(map));
};


const todayString = (): string => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

/**
 * Current guest epoch, creating one when a guest period starts. A leftover
 * already-merged epoch is reconciled (cleared) first so new guest progress
 * always starts a fresh epoch and can merge again later.
 */
export const ensureGuestEpoch = (): string => {
  const all = storages();
  reconcileConsumedGuestEpoch(all);
  const existing = all.auth.getString(GUEST_EPOCH_KEY);
  if (existing) return existing;
  const epochId = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  all.auth.set(GUEST_EPOCH_KEY, epochId);
  return epochId;
};

export const hasGuestMergeJournal = (): boolean =>
  readGuestMergeJournal(storages().auth) !== null;

/** Merge guest bucket into the signing-in account. Throws on corrupt data. */
export const mergeGuestProgressForSignIn = (userId: string): GuestMergeResult =>
  mergeGuestProgressIntoAccount(storages(), {
    userId,
    epochId: ensureGuestEpoch(),
    today: todayString(),
  });

/**
 * App-open recovery: finish a journaled merge for its own account and clear
 * any consumed-epoch leftover before guest/account use resumes.
 */
export const recoverGuestProgressMerge = (): GuestMergeResult | null => {
  const all = storages();
  const recovered = recoverGuestMergeJournal(all, todayString());
  reconcileConsumedGuestEpoch(all);
  return recovered;
};


/**
 * Mark that a sync snapshot containing the pending delta is being uploaded.
 * If the process dies after the upsert but before clearing, a cloud total
 * at/above this snapshot proves the delta already landed.
 */
export const markGuestMergeCloudDeltaSyncing = (
  userId: string,
  snapshotTotal: number,
  cloudTotal: number | null,
  delta: number,
  landedDelta: number,
): void => {
  const all = storages();
  const map = readCloudDeltaMap(all.auth);
  const entry = map[userId];
  if (!entry) return;
  map[userId] = {
    ...entry,
    syncingSnapshotTotal: snapshotTotal,
    // Absorbed cloud advance only ever grows; a regressed cloud read must
    // not un-absorb what local already contains.
    syncingCloudTotal: Math.max(entry.syncingCloudTotal ?? 0, cloudTotal ?? entry.baselineTotal ?? 0),
    syncingDelta: delta,
    landedDelta: Math.max(entry.landedDelta ?? 0, landedDelta),
  };
  all.auth.set(CLOUD_DELTA_KEY, JSON.stringify(map));
};
