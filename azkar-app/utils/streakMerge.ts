// utils/streakMerge.ts — دمج تقدّم السلسلة بين جهازين (منطق نقي قابل للاختبار).
// 49-3: لا كتابة عمياء فوق السحابة؛ كل upsert يسبقه دمج مع الصف السحابي،
// والتاريخ يُدمج بـOR لكل ورد. السلسلة الحالية تُعاد حسابها من التاريخ
// المدمج والسماح المدمج (اكتمال يوم مقسوم بين جهازين لا ينقص ١)، مع
// إبقاء ادعاء كل جهاز حدًّا أدنى ما دامت الاستمرارية من تاريخه إلى اليوم
// ثابتة في التاريخ المدمج — فتاريخ مقلّم بعد ٣٦٥ يومًا لا يصغّر سلسلة
// أطول منه، وفجوة غير مسموحة تُسقط الادعاء فلا تضخيم ولا إحياء قديم.

export interface DayCompletionLike {
  morning: boolean;
  evening: boolean;
  sleep: boolean;
}

export interface StreakProgressLike {
  totalAthkarCount: number;
  currentStreak: number;
  longestStreak: number;
  lastCompletedDate: string | null;
  completionHistory: Record<string, DayCompletionLike>;
  graceUsedDates: string[];
}

export interface CloudProgressRow {
  total_athkar_count?: number | null;
  current_streak?: number | null;
  longest_streak?: number | null;
  completion_history?: Record<string, Partial<DayCompletionLike>> | null;
  grace_used_dates?: string[] | null;
}

/** OR لكل ورد على حدة: إكمال أي جهاز لأي ورد لا يمحوه جهاز آخر. */
export const mergeCompletionHistory = (
  a: Record<string, Partial<DayCompletionLike>> | null | undefined,
  b: Record<string, Partial<DayCompletionLike>> | null | undefined,
): Record<string, DayCompletionLike> => {
  const merged: Record<string, DayCompletionLike> = {};
  for (const source of [a, b]) {
    if (!source) continue;
    for (const [date, day] of Object.entries(source)) {
      const prev = merged[date] ?? { morning: false, evening: false, sleep: false };
      merged[date] = {
        morning: prev.morning || Boolean(day?.morning),
        evening: prev.evening || Boolean(day?.evening),
        sleep: prev.sleep || Boolean(day?.sleep),
      };
    }
  }
  return merged;
};

const isFullDay = (day: DayCompletionLike | undefined): boolean =>
  day?.morning === true && day?.evening === true;

const latestFullDay = (history: Record<string, DayCompletionLike>): string | null =>
  Object.keys(history)
    .filter((date) => isFullDay(history[date]))
    .sort()
    .pop() ?? null;

// حساب تواريخ تقويمية بـUTC فقط: لا منطقة زمنية تزحزح يومًا مخزّنًا.
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const parseDay = (value: string | null | undefined): number | null => {
  const match = value ? DAY_PATTERN.exec(value) : null;
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (
    date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;
  return time;
};

const formatDay = (time: number): string => new Date(time).toISOString().slice(0, 10);

const DAY_MS = 24 * 60 * 60 * 1000;

const localToday = (): string => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

const cleanCount = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

/**
 * سلسلة التاريخ المدمج نفسه بنفس قواعد المخزن: اليوم الجاري غير
 * المكتمل لا يكسرها، ويوم السماح يحمي ولا يُحسب، وأول فجوة غير
 * مسموحة توقف العدّ — فلا إحياء ليوم مكتمل قديم خلف فجوة.
 */
const historyRun = (
  history: Record<string, DayCompletionLike>,
  grace: ReadonlySet<string>,
  todayTime: number,
): { count: number; lastCompletedDate: string | null } => {
  let count = 0;
  let lastCompletedDate: string | null = null;
  for (let i = 0; i <= 365; i++) {
    const date = formatDay(todayTime - i * DAY_MS);
    if (isFullDay(history[date])) {
      lastCompletedDate ??= date;
      count++;
      continue;
    }
    if (i === 0) continue;
    if (grace.has(date)) continue;
    break;
  }
  return { count, lastCompletedDate };
};

/**
 * ادعاء جهاز (سلسلة منتهية بتاريخ) حدٌّ أدنى صالح إن ثبتت الاستمرارية
 * منه إلى اليوم في التاريخ المدمج: كل يوم بينهما مكتمل أو سماح، واليوم
 * المكتمل في الدمج يضيف ١ فوق الادعاء (حالة الاكتمال المقسوم)، واليوم
 * الجاري غير المكتمل لا ينقصه. فجوة واحدة غير مسموحة تُسقط الادعاء.
 */
const claimValue = (
  claim: StreakProgressLike,
  history: Record<string, DayCompletionLike>,
  grace: ReadonlySet<string>,
  today: string,
  todayTime: number,
): { count: number; lastCompletedDate: string } | null => {
  const claimed = cleanCount(claim.currentStreak);
  const claimTime = parseDay(claim.lastCompletedDate);
  if (claimed === 0 || claimTime === null || !claim.lastCompletedDate) return null;
  // اليوم نفسه أو تاريخ مستقبلي (ساعة جهاز آخر متقدمة): كما ادُّعي.
  if (claimTime >= todayTime) {
    return { count: claimed, lastCompletedDate: claim.lastCompletedDate };
  }

  let added = 0;
  let lastCompletedDate = claim.lastCompletedDate;
  // سقف حماية من تاريخ ادعاء شاذ بعيد؛ التاريخ المحتفظ به ٣٦٥ يومًا
  // فالفجوة تظهر قبل هذا بكثير في أي بيانات حقيقية.
  for (let time = claimTime + DAY_MS, steps = 0; steps <= 5000; time += DAY_MS, steps++) {
    const date = formatDay(time);
    if (date === today) {
      if (isFullDay(history[date])) {
        added++;
        lastCompletedDate = date;
      }
      return { count: claimed + added, lastCompletedDate };
    }
    if (isFullDay(history[date])) {
      added++;
      lastCompletedDate = date;
    } else if (!grace.has(date)) {
      return null;
    }
  }
  return null;
};

/**
 * يدمج لقطتين (محلية/سحابية أو مدمجة/أحدث محلية) دون فقدان:
 * - المجموع والأطول: الأكبر.
 * - التاريخ: OR لكل ورد، والسماح اتحاد مرتّب.
 * - السلسلة الحالية: الأكبر من (أ) إعادة حسابها من التاريخ المدمج
 *   والسماح، و(ب) ادعاء كل جهاز ممتدًا بالأيام المكتملة في الدمج بعد
 *   تاريخه ما دامت الاستمرارية ثابتة. لا نقص ١ عند اكتمال مقسوم،
 *   ولا تضخيم عبر فجوة، ولا إحياء سلسلة منكسرة.
 */
export const mergeStreakProgress = (
  local: StreakProgressLike,
  other: StreakProgressLike,
  today: string = localToday(),
): StreakProgressLike => {
  const completionHistory = mergeCompletionHistory(local.completionHistory, other.completionHistory);
  const graceUsedDates = Array.from(
    new Set([...local.graceUsedDates, ...other.graceUsedDates].filter((date) => parseDay(date) !== null)),
  ).sort();
  const grace = new Set(graceUsedDates);
  const todayTime = parseDay(today) ?? parseDay(localToday())!;

  const run = historyRun(completionHistory, grace, todayTime);
  const claims = [local, other]
    .map((claim) => claimValue(claim, completionHistory, grace, formatDay(todayTime), todayTime))
    .filter((claim): claim is { count: number; lastCompletedDate: string } => claim !== null);

  const currentStreak = Math.max(run.count, ...claims.map((claim) => claim.count), 0);
  const lastCandidates = [
    ...(run.lastCompletedDate ? [run.lastCompletedDate] : []),
    ...claims.map((claim) => claim.lastCompletedDate),
  ].sort();
  const lastCompletedDate = currentStreak === 0
    ? null
    : lastCandidates[lastCandidates.length - 1] ?? null;

  return {
    totalAthkarCount: Math.max(cleanCount(local.totalAthkarCount), cleanCount(other.totalAthkarCount)),
    currentStreak,
    longestStreak: Math.max(
      cleanCount(local.longestStreak), cleanCount(other.longestStreak), currentStreak,
    ),
    lastCompletedDate,
    completionHistory,
    graceUsedDates,
  };
};

/** يحوّل صف السحابة إلى لقطة قابلة للدمج؛ غياب الصف = لا شيء يُدمج. */
export const cloudRowToProgress = (row: CloudProgressRow | null | undefined): StreakProgressLike | null => {
  if (!row) return null;
  const completionHistory = mergeCompletionHistory(row.completion_history, null);
  return {
    totalAthkarCount: row.total_athkar_count || 0,
    currentStreak: row.current_streak || 0,
    longestStreak: row.longest_streak || 0,
    lastCompletedDate: latestFullDay(completionHistory),
    completionHistory,
    graceUsedDates: [...(row.grace_used_dates || [])],
  };
};


/**
 * Guest taps merged locally must survive a cloud total that advanced on
 * another device during the guest period. When the cloud is ahead of the
 * local total, the pending guest delta rides on top of the cloud total;
 * when local is already ahead it already contains the guest taps, so
 * nothing is added twice.
 */
export const totalWithGuestCloudDelta = ({
  localTotal,
  cloudTotal,
  snapshotTotal,
  pendingDelta,
  syncingSnapshotTotal,
  baselineTotal,
  syncingCloudTotal,
  syncingDelta,
  landedDelta: landedDeltaField,
}: {
  localTotal: number;
  cloudTotal: number | null;
  snapshotTotal: number;
  pendingDelta: number;
  syncingSnapshotTotal?: number;
  baselineTotal?: number;
  syncingCloudTotal?: number;
  syncingDelta?: number;
  landedDelta?: number;
}): number => {
  const delta = cleanCount(pendingDelta);
  if (delta === 0 || cloudTotal === null) return snapshotTotal;
  const cloud = cleanCount(cloudTotal);
  const local = cleanCount(localTotal);
  // Compare the cloud against the account total BEFORE the guest merge,
  // not the merged local total: a large guest delta (374) would otherwise
  // swallow a smaller cloud advance (500 -> 520) made on another device.
  const baseline = baselineTotal !== undefined ? cleanCount(baselineTotal) : Math.max(0, local - delta);
  if (cloud <= baseline) return snapshotTotal;
  // A previous upload attempt hydrated local with cloud+delta before its
  // upsert; if that upsert failed, the cloud advance is already absorbed
  // into local and must not be counted again as post-merge gain on retry
  // (894 -> 914 inflation). syncingCloudTotal records what was absorbed.
  const absorbed = syncingCloudTotal !== undefined
    ? Math.max(0, cleanCount(syncingCloudTotal) - baseline)
    : 0;
  // Delta already proven landed by a previous snapshot: only any newer
  // epoch delta beyond it still rides on top of the cloud.
  // Landed proof is persistent: once a snapshot is proven in the cloud,
  // later sync attempts must never overwrite that proof and re-add the
  // landed delta after a failed retry (904 -> 1268 inflation).
  const derivedLanded = syncingSnapshotTotal !== undefined && cloud >= syncingSnapshotTotal
    ? Math.min(delta, syncingDelta !== undefined ? cleanCount(syncingDelta) : delta)
    : 0;
  const landedDelta = Math.min(delta, Math.max(derivedLanded, cleanCount(landedDeltaField ?? 0)));
  const remainingDelta = delta - landedDelta;
  const postMergeGain = Math.max(0, local - baseline - delta - absorbed);
  return Math.max(snapshotTotal, cloud + remainingDelta + postMergeGain);
};
