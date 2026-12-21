// دمج تقدّم/بيانات الضيف المحلية في دلو الحساب عند أول دخول بعد فترة ضيف.
// Pure storage logic: no React Native imports, so behavior is unit-testable.
//
// Contract (Hussein, 2026-12-21): a week as guest followed by sign-in must
// not erase what the user did. Merge is loss-free and duplication-free:
// - completion history OR per ward; daily counts take the higher state;
// - lifetime total adds the guest taps exactly once (epoch receipt);
// - favorites/custom athkar/groups/reader/search are unioned;
// - after a successful merge the guest bucket is cleared, so the same
//   guest period cannot merge again or leak into a different account.
//   The data itself lives on in the account bucket (and streak syncs).
// - if merge fails before completion, the guest bucket is retained and a
//   journal lets the next sign-in/app-open finish without double-adding.

import { mergeStreakProgress } from './streakMerge.ts';

export interface MergeStorage {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
  remove: (key: string) => void;
}

export interface GuestMergeStorages {
  auth: MergeStorage;
  streak: MergeStorage;
  tasbeeh: MergeStorage;
  preferences: MergeStorage;
  customZekr: MergeStorage;
  customGroups: MergeStorage;
  reader: MergeStorage;
  searchHistory: MergeStorage;
}

type StorageName = Exclude<keyof GuestMergeStorages, 'auth'>;
type Snapshot = Record<StorageName, Record<string, unknown>>;

export type GuestMergeStatus =
  | 'merged'
  | 'recovered'
  | 'already-merged'
  | 'no-guest-data'
  | 'blocked-other-account';

export interface GuestMergeResult {
  status: GuestMergeStatus;
  userId: string;
  epochId: string | null;
}

export class GuestMergeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GuestMergeError';
  }
}

const JOURNAL_KEY = 'guestProgressMergeJournal';
const CONSUMED_KEY = 'guestProgressMergeConsumed';
export const GUEST_CLOUD_DELTA_KEY = 'guestMergeCloudDelta';
export const GUEST_EPOCH_KEY = 'guestEpochId';

const KEY_SPECS: Record<StorageName, Record<string, 'object' | 'array' | 'string'>> = {
  streak: { streakData: 'object' },
  tasbeeh: {
    dailyProgress: 'object',
    lastResetDate: 'string',
    completedToday: 'array',
    categoryVisits: 'object',
    lastEntryTimestamp: 'object',
  },
  preferences: { favorites: 'array', customOrders: 'object' },
  customZekr: {
    customAthkar: 'object',
    editedAthkar: 'object',
    deletedAthkar: 'object',
    localFontOverrides: 'object',
  },
  customGroups: {
    customGroups: 'array',
    customCategories: 'array',
    builtinGroupRefs: 'object',
  },
  reader: { modeByWard: 'object', anchorByCategory: 'object' },
  searchHistory: { searchHistory: 'array' },
};

const STORAGE_NAMES = Object.keys(KEY_SPECS) as StorageName[];

const ownerKey = (owner: string, key: string) => `owner:${owner}:${key}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const cleanCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

const cleanNumber = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (value: unknown): string | null => {
  if (typeof value !== 'string' || !DAY_RE.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
};

const stringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? Array.from(new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0)))
    : [];

const recordOf = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

/** Map-based record build: '__proto__' keys stay data, never pollute. */
const fromMap = <T>(map: Map<string, T>): Record<string, T> => Object.fromEntries(map);

const normalizeTitle = (title: string): string =>
  title
    .trim()
    .replace(/[​-‏ـ]/g, '')
    .replace(/[‪-‮⁦-⁩]/g, '')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/[ً-ٟ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .toLowerCase();

interface ReadBucket {
  snapshot: Snapshot;
  raw: Record<string, string>;
  present: boolean;
}

const defaultFor = (kind: 'object' | 'array' | 'string'): unknown =>
  kind === 'array' ? [] : kind === 'string' ? '' : {};

const readBucket = (
  storages: GuestMergeStorages,
  owner: string,
  includeLegacyBare: boolean,
): ReadBucket => {
  const snapshot = {} as Snapshot;
  const raw: Record<string, string> = {};
  let present = false;
  for (const storageName of STORAGE_NAMES) {
    snapshot[storageName] = {};
    for (const [key, kind] of Object.entries(KEY_SPECS[storageName])) {
      const storage = storages[storageName];
      let value = storage.getString(ownerKey(owner, key));
      let rawKey = `${storageName}:${ownerKey(owner, key)}`;
      if (value === undefined && includeLegacyBare) {
        value = storage.getString(key);
        rawKey = `${storageName}:${key}`;
      }
      if (value === undefined) {
        snapshot[storageName][key] = defaultFor(kind);
        continue;
      }
      present = true;
      raw[rawKey] = value;
      if (kind === 'string') {
        snapshot[storageName][key] = value;
        continue;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(value);
      } catch {
        throw new GuestMergeError(`Corrupt ${owner} data at ${storageName}/${key}; guest bucket retained.`);
      }
      if (kind === 'array' && !Array.isArray(parsed)) {
        throw new GuestMergeError(`Invalid ${owner} data at ${storageName}/${key}; guest bucket retained.`);
      }
      if (kind === 'object' && !isRecord(parsed)) {
        throw new GuestMergeError(`Invalid ${owner} data at ${storageName}/${key}; guest bucket retained.`);
      }
      snapshot[storageName][key] = parsed;
    }
  }
  return { snapshot, raw, present };
};

const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
};

const fingerprintOf = (raw: Record<string, string>): string => {
  const text = stableStringify(raw);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${text.length}:${(hash >>> 0).toString(16)}`;
};

const hasMeaningfulGuestData = (snapshot: Snapshot): boolean => {
  const streak = recordOf(snapshot.streak.streakData);
  if (cleanCount(streak.totalAthkarCount) > 0) return true;
  if (cleanCount(streak.currentStreak) > 0 || cleanCount(streak.longestStreak) > 0) return true;
  if (validDay(streak.lastCompletedDate) || validDay(streak.firstUseDate)) return true;
  if (validDay(streak.graceNoticeFor)) return true;
  if (Object.keys(recordOf(streak.completionHistory)).length > 0) return true;
  if (stringArray(streak.graceUsedDates).length > 0) return true;
  if (stringArray(streak.repairedYesterdayDates).length > 0) return true;
  const tasbeeh = snapshot.tasbeeh;
  if (Object.keys(recordOf(tasbeeh.dailyProgress)).length > 0) return true;
  if (stringArray(tasbeeh.completedToday).length > 0) return true;
  if (Object.keys(recordOf(tasbeeh.categoryVisits)).length > 0) return true;
  if (Object.keys(recordOf(tasbeeh.lastEntryTimestamp)).length > 0) return true;
  if (stringArray(snapshot.preferences.favorites).length > 0) return true;
  if (Object.keys(recordOf(snapshot.preferences.customOrders)).length > 0) return true;
  for (const key of Object.keys(KEY_SPECS.customZekr)) {
    if (Object.keys(recordOf(snapshot.customZekr[key])).length > 0) return true;
  }
  if (Array.isArray(snapshot.customGroups.customGroups) && snapshot.customGroups.customGroups.length > 0) return true;
  if (Array.isArray(snapshot.customGroups.customCategories) && snapshot.customGroups.customCategories.length > 0) return true;
  if (Object.keys(recordOf(snapshot.customGroups.builtinGroupRefs)).length > 0) return true;
  if (Object.keys(recordOf(snapshot.reader.modeByWard)).length > 0) return true;
  if (Object.keys(recordOf(snapshot.reader.anchorByCategory)).length > 0) return true;
  if (stringArray(snapshot.searchHistory.searchHistory).length > 0) return true;
  return false;
};

// ─── Per-section merges ────────────────────────────────────────────────────

const mergeStreak = (
  accountRaw: unknown,
  guestRaw: unknown,
  today: string,
  receiptId: string,
  guestTotalDelta: number | null,
): Record<string, unknown> => {
  const account = recordOf(accountRaw);
  const guest = recordOf(guestRaw);
  const toProgress = (data: Record<string, unknown>) => ({
    totalAthkarCount: cleanCount(data.totalAthkarCount),
    currentStreak: cleanCount(data.currentStreak),
    longestStreak: cleanCount(data.longestStreak),
    lastCompletedDate: validDay(data.lastCompletedDate),
    completionHistory: recordOf(data.completionHistory) as Record<string, { morning: boolean; evening: boolean; sleep: boolean }>,
    graceUsedDates: stringArray(data.graceUsedDates),
  });
  const merged = mergeStreakProgress(toProgress(account), toProgress(guest), today);
  const receipts = stringArray(account.guestMergeReceipts);
  const alreadyCounted = receipts.includes(receiptId);
  const guestTotal = guestTotalDelta ?? cleanCount(guest.totalAthkarCount);
  const firstUseCandidates = [validDay(account.firstUseDate), validDay(guest.firstUseDate)]
    .filter((day): day is string => day !== null)
    .sort();
  return {
    ...merged,
    // Lifetime taps are distinct events: add guest taps once per epoch.
    totalAthkarCount: cleanCount(account.totalAthkarCount) + (alreadyCounted ? 0 : Math.max(0, guestTotal)),
    firstUseDate: firstUseCandidates[0] ?? today,
    graceNoticeFor: validDay(guest.graceNoticeFor) ?? validDay(account.graceNoticeFor),
    repairedYesterdayDates: Array.from(new Set([
      ...stringArray(account.repairedYesterdayDates),
      ...stringArray(guest.repairedYesterdayDates),
    ])).sort(),
    guestMergeReceipts: alreadyCounted ? receipts : [...receipts, receiptId],
  };
};

const mergeCountRecord = (
  accountRaw: unknown,
  guestRaw: unknown,
  mode: 'max' | 'sum',
  remapGuestKey: (key: string) => string,
  guestBaselineRaw?: unknown,
): Record<string, number> => {
  const out = new Map<string, number>();
  for (const [key, value] of Object.entries(recordOf(accountRaw))) {
    const count = cleanCount(value);
    if (count > 0) out.set(key, count);
  }
  const baseline = recordOf(guestBaselineRaw);
  for (const [key, value] of Object.entries(recordOf(guestRaw))) {
    const mapped = remapGuestKey(key);
    let count = cleanCount(value);
    if (guestBaselineRaw !== undefined) {
      count = Math.max(0, count - cleanCount(baseline[key]));
    }
    if (count <= 0) continue;
    out.set(mapped, mode === 'sum' ? (out.get(mapped) ?? 0) + count : Math.max(out.get(mapped) ?? 0, count));
  }
  return fromMap(out);
};

interface GroupLike {
  id: string;
  title: string;
  categoryRefs: string[];
  createdAt?: string;
  updatedAt?: string;
}

interface CategoryLike {
  id: string;
  title: string;
  parentGroupId: string;
  createdAt?: string;
}

const BUILTIN_GROUP_IDS = new Set([
  'daily', 'prayer', 'travel', 'hardships', 'health',
  'nature', 'social', 'occasions', 'tasbih',
]);

const asGroups = (value: unknown): GroupLike[] =>
  (Array.isArray(value) ? value : []).filter(isRecord)
    .filter((g) => typeof g.id === 'string' && typeof g.title === 'string')
    .map((g) => ({
      id: g.id as string,
      title: g.title as string,
      categoryRefs: stringArray(g.categoryRefs),
      createdAt: typeof g.createdAt === 'string' ? g.createdAt : undefined,
      updatedAt: typeof g.updatedAt === 'string' ? g.updatedAt : undefined,
    }));

const asCategories = (value: unknown): CategoryLike[] =>
  (Array.isArray(value) ? value : []).filter(isRecord)
    .filter((c) => typeof c.id === 'string' && typeof c.title === 'string' && typeof c.parentGroupId === 'string')
    .map((c) => ({
      id: c.id as string,
      title: c.title as string,
      parentGroupId: c.parentGroupId as string,
      createdAt: typeof c.createdAt === 'string' ? c.createdAt : undefined,
    }));

/** Legacy categories pointing at builtin groups become builtin refs. */
const normalizeGroupsSection = (section: Record<string, unknown>) => {
  const groups = asGroups(section.customGroups);
  const builtinGroupRefs = new Map<string, string[]>();
  for (const [groupId, refs] of Object.entries(recordOf(section.builtinGroupRefs))) {
    const clean = stringArray(refs);
    if (clean.length > 0) builtinGroupRefs.set(groupId, clean);
  }
  const categories: CategoryLike[] = [];
  for (const category of asCategories(section.customCategories)) {
    if (BUILTIN_GROUP_IDS.has(category.parentGroupId)) {
      const refs = builtinGroupRefs.get(category.parentGroupId) ?? [];
      if (!refs.includes(category.title)) refs.push(category.title);
      builtinGroupRefs.set(category.parentGroupId, refs);
    } else {
      categories.push(category);
    }
  }
  return { groups, categories, builtinGroupRefs: fromMap(builtinGroupRefs) };
};

const mergeGroups = (accountSection: Record<string, unknown>, guestSection: Record<string, unknown>) => {
  const account = normalizeGroupsSection(accountSection);
  const guest = normalizeGroupsSection(guestSection);

  const groupsById = new Map(account.groups.map((g) => [g.id, { ...g, categoryRefs: [...g.categoryRefs] }]));
  const groupIdByTitle = new Map(account.groups.map((g) => [normalizeTitle(g.title), g.id]));
  const guestGroupIdMap = new Map<string, string>();

  for (const guestGroup of guest.groups) {
    const sameId = groupsById.get(guestGroup.id);
    const sameTitleId = groupIdByTitle.get(normalizeTitle(guestGroup.title));
    const targetId = sameId?.id ?? sameTitleId;
    if (targetId) {
      const target = groupsById.get(targetId)!;
      target.categoryRefs = Array.from(new Set([...target.categoryRefs, ...guestGroup.categoryRefs]));
      if ((guestGroup.updatedAt ?? '') > (target.updatedAt ?? '')) target.updatedAt = guestGroup.updatedAt;
      guestGroupIdMap.set(guestGroup.id, targetId);
    } else {
      groupsById.set(guestGroup.id, { ...guestGroup, categoryRefs: [...guestGroup.categoryRefs] });
      groupIdByTitle.set(normalizeTitle(guestGroup.title), guestGroup.id);
      guestGroupIdMap.set(guestGroup.id, guestGroup.id);
    }
  }

  const categoriesById = new Map(account.categories.map((c) => [c.id, { ...c }]));
  const categoryByTitle = new Map(account.categories.map((c) => [normalizeTitle(c.title), c]));
  const guestCategoryTitleMap = new Map<string, string>();

  for (const guestCategory of guest.categories) {
    const parentGroupId = guestGroupIdMap.get(guestCategory.parentGroupId) ?? guestCategory.parentGroupId;
    const sameId = categoriesById.get(guestCategory.id);
    const sameTitle = categoryByTitle.get(normalizeTitle(guestCategory.title));
    if (sameId) {
      guestCategoryTitleMap.set(guestCategory.title, sameId.title);
    } else if (sameTitle) {
      // Same category title already in the account: guest athkar under that
      // title land in the account category; no duplicate category is made.
      guestCategoryTitleMap.set(guestCategory.title, sameTitle.title);
    } else {
      const added = { ...guestCategory, parentGroupId };
      categoriesById.set(added.id, added);
      categoryByTitle.set(normalizeTitle(added.title), added);
      guestCategoryTitleMap.set(guestCategory.title, added.title);
    }
  }

  const builtinGroupRefs = new Map<string, string[]>();
  for (const source of [account.builtinGroupRefs, guest.builtinGroupRefs]) {
    for (const [groupId, refs] of Object.entries(source)) {
      builtinGroupRefs.set(groupId, Array.from(new Set([...(builtinGroupRefs.get(groupId) ?? []), ...refs])));
    }
  }

  return {
    section: {
      customGroups: Array.from(groupsById.values()),
      customCategories: Array.from(categoriesById.values()),
      builtinGroupRefs: fromMap(builtinGroupRefs),
    },
    remapCategoryTitle: (title: string) => guestCategoryTitleMap.get(title) ?? title,
  };
};

const mergeRecordGuestWins = (
  accountRaw: unknown,
  guestRaw: unknown,
  remapGuestValue?: (value: unknown) => unknown,
): Record<string, unknown> => {
  const out = new Map<string, unknown>(Object.entries(recordOf(accountRaw)));
  for (const [key, value] of Object.entries(recordOf(guestRaw))) {
    out.set(key, remapGuestValue ? remapGuestValue(value) : value);
  }
  return fromMap(out);
};

export interface MergeOptions {
  today: string;
  /** Epoch + guest-snapshot fingerprint: exact retries are blocked, while
   *  guest progress added after an interrupted merge can add its delta. */
  receiptId: string;
  /** Additive guest baseline already merged under this epoch (journal retry). */
  guestBaseline?: Snapshot | null;
}

export const mergeGuestSnapshot = (
  account: Snapshot,
  guest: Snapshot,
  { today, receiptId, guestBaseline }: MergeOptions,
): Snapshot => {
  const groups = mergeGroups(account.customGroups, guest.customGroups);
  const remap = groups.remapCategoryTitle;

  const guestTotalDelta = guestBaseline
    ? Math.max(0, cleanCount(recordOf(guest.streak.streakData).totalAthkarCount)
      - cleanCount(recordOf(guestBaseline.streak.streakData).totalAthkarCount))
    : null;

  // Tasbeeh daily state only merges within the same local day; a stale
  // bucket contributes its history (streak) but not yesterday's counts.
  const accountDay = validDay(account.tasbeeh.lastResetDate);
  const guestDay = validDay(guest.tasbeeh.lastResetDate);
  const accountToday = accountDay === today;
  const guestToday = guestDay === today;
  const dailyProgress = mergeCountRecord(
    accountToday ? account.tasbeeh.dailyProgress : {},
    guestToday ? guest.tasbeeh.dailyProgress : {},
    'max',
    (key) => key,
  );
  const completedToday = Array.from(new Set([
    ...(accountToday ? stringArray(account.tasbeeh.completedToday) : []),
    ...(guestToday ? stringArray(guest.tasbeeh.completedToday) : []),
  ]));

  const customOrders = new Map<string, string[]>();
  for (const [category, order] of Object.entries(recordOf(account.preferences.customOrders))) {
    customOrders.set(category, stringArray(order));
  }
  for (const [category, order] of Object.entries(recordOf(guest.preferences.customOrders))) {
    const mapped = remap(category);
    const guestOrder = stringArray(order);
    const accountOrder = customOrders.get(mapped) ?? [];
    // Guest order is the latest local choice; account-only ids append.
    customOrders.set(mapped, Array.from(new Set([...guestOrder, ...accountOrder])));
  }

  const anchors = new Map<string, unknown>(Object.entries(recordOf(account.reader.anchorByCategory)));
  for (const [category, anchor] of Object.entries(recordOf(guest.reader.anchorByCategory))) {
    const mapped = remap(category);
    const existing = recordOf(anchors.get(mapped));
    const incoming = recordOf(anchor);
    if (!anchors.has(mapped) || cleanNumber(incoming.updatedAt) >= cleanNumber(existing.updatedAt)) {
      anchors.set(mapped, anchor);
    }
  }

  return {
    streak: {
      streakData: mergeStreak(account.streak.streakData, guest.streak.streakData, today, receiptId, guestTotalDelta),
    },
    tasbeeh: {
      dailyProgress,
      lastResetDate: today,
      completedToday,
      categoryVisits: mergeCountRecord(
        account.tasbeeh.categoryVisits,
        guest.tasbeeh.categoryVisits,
        'sum',
        remap,
        guestBaseline?.tasbeeh.categoryVisits,
      ),
      lastEntryTimestamp: (() => {
        const out = new Map<string, number>();
        for (const [key, value] of Object.entries(recordOf(account.tasbeeh.lastEntryTimestamp))) {
          const ts = cleanNumber(value);
          if (ts > 0) out.set(key, ts);
        }
        for (const [key, value] of Object.entries(recordOf(guest.tasbeeh.lastEntryTimestamp))) {
          const mapped = remap(key);
          out.set(mapped, Math.max(out.get(mapped) ?? 0, cleanNumber(value)));
        }
        return fromMap(out);
      })(),
    },
    preferences: {
      favorites: Array.from(new Set([
        ...stringArray(account.preferences.favorites),
        ...stringArray(guest.preferences.favorites),
      ])),
      customOrders: fromMap(customOrders),
    },
    customZekr: {
      customAthkar: mergeRecordGuestWins(account.customZekr.customAthkar, guest.customZekr.customAthkar, (value) => {
        const zekr = recordOf(value);
        return typeof zekr.category === 'string' ? { ...zekr, category: remap(zekr.category) } : value;
      }),
      editedAthkar: (() => {
        const out = new Map<string, unknown>(Object.entries(recordOf(account.customZekr.editedAthkar)));
        for (const [id, changes] of Object.entries(recordOf(guest.customZekr.editedAthkar))) {
          out.set(id, { ...recordOf(out.get(id)), ...recordOf(changes) });
        }
        return fromMap(out);
      })(),
      deletedAthkar: (() => {
        const out = new Map<string, boolean>();
        for (const source of [account.customZekr.deletedAthkar, guest.customZekr.deletedAthkar]) {
          for (const [id, deleted] of Object.entries(recordOf(source))) {
            if (deleted === true) out.set(id, true);
          }
        }
        return fromMap(out);
      })(),
      localFontOverrides: mergeRecordGuestWins(
        account.customZekr.localFontOverrides,
        guest.customZekr.localFontOverrides,
      ),
    },
    customGroups: groups.section,
    reader: {
      modeByWard: mergeRecordGuestWins(account.reader.modeByWard, guest.reader.modeByWard),
      anchorByCategory: fromMap(anchors),
    },
    searchHistory: {
      searchHistory: Array.from(new Set([
        ...stringArray(guest.searchHistory.searchHistory),
        ...stringArray(account.searchHistory.searchHistory),
      ])).slice(0, 50),
    },
  };
};

// ─── Journal / consumed / clearing ─────────────────────────────────────────

interface Journal {
  version: 1;
  userId: string;
  epochId: string;
  fingerprint: string;
  guestSnapshot: Snapshot;
  /** Additive baseline already merged before this journal (delta merges).
   *  Saved in the journal so interrupting a delta merge cannot re-add it. */
  baselineSnapshot?: Snapshot | null;
  /** Deterministic categoryVisits result: recovery rewrites this exact
   *  value instead of summing guest visits a second time. */
  mergedCategoryVisits?: Record<string, number>;
  accountCategoryVisits?: Record<string, number>;
  cloudDelta?: number;
  appliedStorages: StorageName[];
}

const readJson = <T>(storage: MergeStorage, key: string): T | null => {
  const raw = storage.getString(key);
  if (raw === undefined) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new GuestMergeError(`Corrupt guest-merge journal at ${key}; guest bucket retained.`);
  }
};

export const readGuestMergeJournal = (auth: MergeStorage): Journal | null => {
  const journal = readJson<Journal>(auth, JOURNAL_KEY);
  if (!journal || journal.version !== 1 || typeof journal.userId !== 'string'
    || typeof journal.epochId !== 'string' || !isRecord(journal.guestSnapshot)) {
    return null;
  }
  return journal;
};

const writeSnapshot = (
  storages: GuestMergeStorages,
  userId: string,
  snapshot: Snapshot,
  journal: Journal | null,
  skipApplied: boolean,
): void => {
  for (const storageName of STORAGE_NAMES) {
    if (skipApplied && journal?.appliedStorages.includes(storageName)) continue;
    for (const key of Object.keys(KEY_SPECS[storageName])) {
      const value = snapshot[storageName][key];
      storages[storageName].set(
        ownerKey(userId, key),
        typeof value === 'string' ? value : JSON.stringify(value ?? defaultFor(KEY_SPECS[storageName][key])),
      );
    }
    if (journal && !journal.appliedStorages.includes(storageName)) {
      journal.appliedStorages.push(storageName);
      storages.auth.set(JOURNAL_KEY, JSON.stringify(journal));
    }
  }
};

const clearGuestBucket = (
  storages: GuestMergeStorages,
  consumedRaw?: Record<string, string>,
): void => {
  for (const storageName of STORAGE_NAMES) {
    for (const key of Object.keys(KEY_SPECS[storageName])) {
      storages[storageName].remove(ownerKey('guest', key));
      // Only legacy bare keys actually read as guest data are cleared;
      // an unread bare key may still belong to the account bucket.
      if (consumedRaw && `${storageName}:${key}` in consumedRaw) {
        storages[storageName].remove(key);
      }
    }
  }
};

interface CloudDeltaEntry {
  delta: number;
  receiptIds: string[];
  syncingSnapshotTotal?: number;
  baselineTotal?: number;
  syncingCloudTotal?: number;
  syncingDelta?: number;
  landedDelta?: number;
}

/**
 * Record the pending cloud delta BEFORE any account write, keyed by the
 * merge receipt, so killing the process mid-merge cannot lose it and a
 * retry cannot record it twice.
 */
const recordPendingCloudDelta = (
  storages: GuestMergeStorages,
  userId: string,
  receiptId: string,
  delta: number,
  baselineTotal: number,
): void => {
  if (delta <= 0) return;
  let map: Record<string, CloudDeltaEntry> = {};
  try {
    const raw = storages.auth.getString(GUEST_CLOUD_DELTA_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (isRecord(parsed)) map = parsed as Record<string, CloudDeltaEntry>;
  } catch { map = {}; }
  const existing = map[userId];
  if (existing?.receiptIds?.includes(receiptId)) return;
  map[userId] = {
    delta: cleanCount(existing?.delta) + delta,
    receiptIds: Array.from(new Set([...(existing?.receiptIds ?? []), receiptId])),
    ...(existing?.syncingSnapshotTotal !== undefined
      ? { syncingSnapshotTotal: existing.syncingSnapshotTotal }
      : {}),
    ...(existing?.syncingCloudTotal !== undefined
      ? { syncingCloudTotal: existing.syncingCloudTotal }
      : {}),
    ...(existing?.syncingDelta !== undefined
      ? { syncingDelta: existing.syncingDelta }
      : {}),
    ...(existing?.landedDelta !== undefined
      ? { landedDelta: existing.landedDelta }
      : {}),
    // Earliest pre-merge account total wins: later epochs accumulate delta
    // on top of the same baseline until a sync clears the entry.
    baselineTotal: existing?.baselineTotal !== undefined
      ? cleanCount(existing.baselineTotal)
      : cleanCount(baselineTotal),
  };
  storages.auth.set(GUEST_CLOUD_DELTA_KEY, JSON.stringify(map));
};

const applyMerge = (
  storages: GuestMergeStorages,
  userId: string,
  epochId: string,
  guestSnapshot: Snapshot,
  fingerprint: string,
  today: string,
  guestBaseline: Snapshot | null,
  existingJournal: Journal | null,
): void => {
  const account = readBucket(storages, userId, false).snapshot;
  const effectiveBaseline = existingJournal?.baselineSnapshot ?? guestBaseline;
  const receiptId = `${epochId}:${fingerprint}`;
  const merged = mergeGuestSnapshot(account, guestSnapshot, {
    today,
    receiptId,
    guestBaseline: effectiveBaseline,
  });
  if (existingJournal?.mergedCategoryVisits
    && !existingJournal.appliedStorages.includes('tasbeeh')) {
    // Deterministic visits result, plus any account visits added while the
    // journal was pending (current beyond the journal's account start,
    // unless the deterministic value itself already landed).
    const deterministic = existingJournal.mergedCategoryVisits;
    const start = existingJournal.accountCategoryVisits ?? {};
    const current = recordOf(account.tasbeeh.categoryVisits);
    const visits = new Map<string, number>();
    for (const category of new Set([
      ...Object.keys(deterministic), ...Object.keys(current),
    ])) {
      const target = cleanCount(deterministic[category]);
      const now = cleanCount(current[category]);
      const interim = now < target ? Math.max(0, now - cleanCount(start[category])) : 0;
      visits.set(category, Math.max(target, now) + interim);
    }
    merged.tasbeeh.categoryVisits = fromMap(visits);
  }
  const accountReceipts = stringArray(recordOf(account.streak.streakData).guestMergeReceipts);
  const cloudDelta = accountReceipts.includes(receiptId)
    ? 0
    : Math.max(0, effectiveBaseline
      ? cleanCount(recordOf(guestSnapshot.streak.streakData).totalAthkarCount)
        - cleanCount(recordOf(effectiveBaseline.streak.streakData).totalAthkarCount)
      : cleanCount(recordOf(guestSnapshot.streak.streakData).totalAthkarCount));
  const journal: Journal = existingJournal ?? {
    version: 1,
    userId,
    epochId,
    fingerprint,
    guestSnapshot,
    baselineSnapshot: guestBaseline,
    mergedCategoryVisits: merged.tasbeeh.categoryVisits as Record<string, number>,
    accountCategoryVisits: mergeCountRecord(account.tasbeeh.categoryVisits, {}, 'max', (key) => key),
    cloudDelta,
    appliedStorages: [],
  };
  // Pending cloud delta first: a kill anywhere after this cannot lose it.
  recordPendingCloudDelta(storages, userId, receiptId, existingJournal?.cloudDelta ?? cloudDelta,
    cleanCount(recordOf(account.streak.streakData).totalAthkarCount));
  if (!existingJournal) storages.auth.set(JOURNAL_KEY, JSON.stringify(journal));
  writeSnapshot(storages, userId, merged, journal, existingJournal !== null);
  storages.auth.set(CONSUMED_KEY, JSON.stringify({
    userId,
    epochId,
    fingerprint,
    at: new Date().toISOString(),
    // Baseline for a guest bucket that somehow evolved after this merge:
    // only the delta beyond these totals may merge on a later sign-in.
    baselineTotalAthkarCount: cleanCount(recordOf(guestSnapshot.streak.streakData).totalAthkarCount),
    baselineCategoryVisits: recordOf(guestSnapshot.tasbeeh.categoryVisits),
  }));
  storages.auth.remove(JOURNAL_KEY);
};

export interface MergeGuestArgs {
  userId: string;
  epochId: string;
  today: string;
}

/**
 * Merge the current guest bucket into `userId`'s bucket exactly once per
 * guest epoch. Throws GuestMergeError on corrupt data (guest retained).
 */
export const mergeGuestProgressIntoAccount = (
  storages: GuestMergeStorages,
  { userId, epochId, today }: MergeGuestArgs,
): GuestMergeResult => {
  if (!userId || userId === 'guest') {
    throw new GuestMergeError('Guest merge requires a real account id.');
  }

  const journal = readGuestMergeJournal(storages.auth);
  let recovered = false;
  let baseline: Snapshot | null = null;

  if (journal) {
    if (journal.userId !== userId) {
      // A half-finished merge belongs to its account; never reroute it.
      return { status: 'blocked-other-account', userId, epochId: journal.epochId };
    }
    // Finish the interrupted merge from its journaled guest snapshot.
    // Merge rules are idempotent and the streak receipt blocks re-adding
    // lifetime taps, so re-applying over current account data is safe.
    applyMerge(storages, userId, journal.epochId, journal.guestSnapshot, journal.fingerprint, today, journal.baselineSnapshot ?? null, journal);
    recovered = true;
    baseline = journal.guestSnapshot;
    if (journal.epochId !== epochId) {
      // Current guest bucket is a newer epoch: fall through and merge it too.
      baseline = null;
    }
  }

  const guest = readBucket(storages, 'guest', true);
  const fingerprint = fingerprintOf(guest.raw);

  if (recovered && journal && fingerprint === journal.fingerprint) {
    clearGuestBucket(storages, guest.raw);
    storages.auth.remove(GUEST_EPOCH_KEY);
    return { status: 'recovered', userId, epochId: journal.epochId };
  }

  const consumed = readJson<{
    userId: string;
    epochId: string;
    fingerprint?: string;
    baselineTotalAthkarCount?: number;
    baselineCategoryVisits?: Record<string, unknown>;
  }>(storages.auth, CONSUMED_KEY);
  if (consumed && consumed.epochId === epochId && consumed.fingerprint === fingerprint) {
    // Leftover of an already-merged epoch (crash before clearing): clear
    // it so it cannot merge again or leak into another account.
    clearGuestBucket(storages, guest.raw);
    storages.auth.remove(GUEST_EPOCH_KEY);
    return { status: 'already-merged', userId, epochId };
  }
  if (consumed && consumed.epochId === epochId && consumed.fingerprint !== fingerprint) {
    if (consumed.userId !== userId) {
      // Guest progress evolved after merging into another account: retain
      // it for that account rather than rerouting it.
      return { status: 'blocked-other-account', userId, epochId };
    }
    if (!baseline) {
      baseline = {
        streak: { streakData: { totalAthkarCount: cleanCount(consumed.baselineTotalAthkarCount) } },
        tasbeeh: { categoryVisits: recordOf(consumed.baselineCategoryVisits) },
      } as unknown as Snapshot;
    }
  }

  if (!guest.present || !hasMeaningfulGuestData(guest.snapshot)) {
    clearGuestBucket(storages, guest.raw);
    storages.auth.remove(GUEST_EPOCH_KEY);
    return { status: recovered ? 'recovered' : 'no-guest-data', userId, epochId };
  }

  applyMerge(storages, userId, epochId, guest.snapshot, fingerprint, today, baseline, null);
  clearGuestBucket(storages, guest.raw);
  storages.auth.remove(GUEST_EPOCH_KEY);
  return { status: recovered ? 'recovered' : 'merged', userId, epochId };
};

/**
 * Crash after consumed-marker but before guest clearing: clear the leftover
 * at app-open / guest entry, before new guest progress can mix into the
 * already-merged epoch. Returns true when a leftover was cleared.
 */
export const reconcileConsumedGuestEpoch = (storages: GuestMergeStorages): boolean => {
  if (readGuestMergeJournal(storages.auth)) return false;
  const epochId = storages.auth.getString(GUEST_EPOCH_KEY);
  if (!epochId) return false;
  const consumed = readJson<{ userId: string; epochId: string; fingerprint?: string }>(storages.auth, CONSUMED_KEY);
  if (!consumed || consumed.epochId !== epochId) return false;
  const guest = readBucket(storages, 'guest', true);
  // Only an exact leftover clears here. An evolved guest bucket keeps its
  // epoch so the delta beyond the consumed baseline merges at sign-in.
  if (consumed.fingerprint !== fingerprintOf(guest.raw)) return false;
  clearGuestBucket(storages, guest.raw);
  storages.auth.remove(GUEST_EPOCH_KEY);
  return true;
};

/** Finish a journaled merge for its own account (app-open recovery). */
export const recoverGuestMergeJournal = (
  storages: GuestMergeStorages,
  today: string,
): GuestMergeResult | null => {
  const journal = readGuestMergeJournal(storages.auth);
  if (!journal) return null;
  return mergeGuestProgressIntoAccount(storages, {
    userId: journal.userId,
    epochId: journal.epochId,
    today,
  });
};
