// utils/readerMode.ts — عقد الواجهات الثلاث المشترك + منطق نقي قابل للاختبار
// (عدّ/إيصال تراجع، مرساة بتاريخ، حماية سبحة، جلسة مالك، تنقية حالة محفوظة)
import { toArabicDigits } from './arabicNumbers.ts';
export type ReaderMode = 'safha' | 'mihrab' | 'sabha';

export interface ReadingAnchor {
  dhikrId: string;
  scrollRatio: number; // 0..1 داخل الذكر نفسه
  updatedAt: number;
  day: string; // YYYY-MM-DD محلي — مرساة أمس لا تفتح ورد اليوم
  seq?: number; // تسلسل رتيب داخل الجلسة: كتابة قديمة لا تتغلب على جديدة
}

export const READER_MODES: readonly {
  id: ReaderMode;
  name: string;
  behavior: string;
  icon: string;
}[] = [
  { id: 'safha', name: 'الصفحة', behavior: 'قائمة متصلة ككتاب، والعدّ من شريط أسفل كل ذكر', icon: 'list-outline' },
  { id: 'mihrab', name: 'المِحراب', behavior: 'ذكر واحد يملأ الشاشة، والعدّ من زر ثابت أسفلها', icon: 'scan-outline' },
  { id: 'sabha', name: 'السُّبحة', behavior: 'المس الشاشة للعدّ في التكرار القصير، والنص الطويل محمي', icon: 'hand-left-outline' },
];

/**
 * نوع الورد: الصباح والمساء يتشاركان مفتاحًا واحدًا (ward:daily) فالواجهة
 * المفضلة في الصباح هي نفسها في المساء — طلب صريح من شخصية الأم؛ النوم
 * وبعد الصلاة مستقلان، وما عداها لكل فئة.
 */
export const wardKeyForCategory = (category: string): string => {
  if (category === 'أذكار الصباح' || category === 'أذكار المساء') return 'ward:daily';
  if (category === 'أذكار النوم') return 'ward:sleep';
  if (category.includes('بعد السلام') || category.includes('بعد الصلاة')) return 'ward:postPrayer';
  return `category:${category}`;
};

/**
 * حلّ الوضع المحفوظ لفئة: المفتاح الحالي أولًا، ثم مفاتيح الصباح/المساء
 * القديمة (قبل التوحيد) حتى لا يفقد مستخدم قديم واجهته المفضلة؛ عند
 * اختلاف القديمين يفوز الصباح لأنه أول وردَي اليوم.
 */
export const resolveReaderMode = (
  modeByWard: Record<string, ReaderMode>,
  category: string,
): ReaderMode => {
  const current = modeByWard[wardKeyForCategory(category)];
  if (isReaderMode(current)) return current;
  if (category === 'أذكار الصباح' || category === 'أذكار المساء') {
    const legacy = modeByWard['ward:morning'] ?? modeByWard['ward:evening'];
    if (isReaderMode(legacy)) return legacy;
  }
  return 'safha';
};

/** ورد السلسلة المقابل للفئة إن وجد. */
export const streakWardForCategory = (
  category: string,
): 'morning' | 'evening' | 'sleep' | null =>
  category === 'أذكار الصباح' ? 'morning'
    : category === 'أذكار المساء' ? 'evening'
      : category === 'أذكار النوم' ? 'sleep' : null;

export { toArabicDigits };

/** صيغة عدّ غير ملتبسة بصرياً في RTL: «٢ من ٣» بدل كسر قد يُقرأ معكوساً. */
export const formatCountArabic = (current: number, target: number, known: boolean): string =>
  known ? `${toArabicDigits(current)} من ${toArabicDigits(target)}` : 'العدد غير محدد';

/** الهدف للعدّ: العدد المعروف، وإلا 1 (العداد الناقص خطته مستقلة — لا يُلمس). */
export const targetOf = (count: number | undefined): number =>
  typeof count === 'number' && Number.isFinite(count) && count > 0 ? count : 1;

export const isKnownCount = (count: number | undefined): boolean =>
  typeof count === 'number' && Number.isFinite(count) && count > 0;

export const clampRatio = (ratio: number): number =>
  Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;

export const clampIndex = (index: number, length: number): number =>
  length <= 0 ? 0 : Math.min(Math.max(0, Math.floor(index) || 0), length - 1);

/** تاريخ محلي YYYY-MM-DD (نفس صيغة تقدم اليوم والسلسلة). */
export const localDayString = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// ─── السبحة: حدّ واحد للتكرار القصير وحماية قياس كامل المحتوى ───
export const SABHA_MAX_TEXT_CHARS = 220;
export const SABHA_MIN_TARGET = 3;
export const SABHA_MAX_FONT_SCALE = 1.6;
/** هامش أمان قرب الامتلاء: مساواة المحتوى للعرض ليست اتساعاً مريحاً. */
export const SABHA_FIT_MARGIN_DP = 16;

export const isReaderMode = (value: unknown): value is ReaderMode =>
  value === 'safha' || value === 'mihrab' || value === 'sabha';

/** تكرار قصير يجوز فيه لمس السطح الكامل: عدد معروف ≥3 ونص قصير؛ الفارغ لا يدخل أبداً. */
export const isShortRepetition = (count: number | undefined, textLength: number): boolean =>
  isKnownCount(count) && (count as number) >= SABHA_MIN_TARGET &&
  Number.isFinite(textLength) && textLength >= 0 && textLength <= SABHA_MAX_TEXT_CHARS;

/**
 * حماية القراءة: محمي حتى يثبت القياس أن كامل المحتوى المعروض
 * (نص + وصف + مرجع + عداد + تلميح + فجوات) يتسع في العرض المتاح.
 * قبل اكتمال القياس (أي بُعد صفر/غير صالح) لا لمس كامل أبداً.
 */
export const shouldUseProtectedReading = (input: {
  count: number | undefined;
  textLength: number;
  contentHeight: number; // ارتفاع كامل المحتوى المعروض، لا النص وحده
  viewportHeight: number;
  fontScale?: number;
}): boolean => {
  if (!isShortRepetition(input.count, input.textLength)) return true;
  if (typeof input.fontScale === 'number' && (!Number.isFinite(input.fontScale) || input.fontScale >= SABHA_MAX_FONT_SCALE)) return true;
  if (!Number.isFinite(input.contentHeight) || !Number.isFinite(input.viewportHeight)) return true;
  if (input.viewportHeight <= 0 || input.contentHeight <= 0) return true; // لم يُقَس بعد
  return input.contentHeight + SABHA_FIT_MARGIN_DP > input.viewportHeight;
};

export const scrollRatioFromOffset = (offsetY: number, contentHeight: number, viewportHeight: number): number => {
  if (!Number.isFinite(offsetY) || !Number.isFinite(contentHeight) || !Number.isFinite(viewportHeight)) return 0;
  const scrollable = contentHeight - viewportHeight;
  if (scrollable <= 0) return 0;
  return clampRatio(offsetY / scrollable);
};

/** إزاحة الاستعادة عكس دقيق للنسبة — بلا خصم سياقي يتراكم مع كل دخول. */
export const offsetFromScrollRatio = (ratio: number, contentHeight: number, viewportHeight: number): number => {
  if (!Number.isFinite(contentHeight) || !Number.isFinite(viewportHeight)) return 0;
  const scrollable = Math.max(0, contentHeight - viewportHeight);
  return clampRatio(ratio) * scrollable;
};

// ─── مرساة القراءة: تاريخ وانتهاء وتسليم بلا محو وبلا كتابة قديمة فوق جديدة ───
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const sanitizeAnchor = (value: unknown): ReadingAnchor | null => {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.dhikrId !== 'string' || !raw.dhikrId) return null;
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0;
  const day = typeof raw.day === 'string' && DAY_RE.test(raw.day)
    ? raw.day
    : updatedAt > 0 ? localDayString(new Date(updatedAt)) : '';
  if (!day) return null;
  return {
    dhikrId: raw.dhikrId,
    scrollRatio: clampRatio(typeof raw.scrollRatio === 'number' ? raw.scrollRatio : 0),
    updatedAt,
    day,
    ...(typeof raw.seq === 'number' && Number.isFinite(raw.seq) ? { seq: raw.seq } : {}),
  };
};

export const sanitizeAnchorByCategory = (value: unknown): Record<string, ReadingAnchor> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, ReadingAnchor> = {};
  for (const [category, anchor] of Object.entries(value as Record<string, unknown>)) {
    const clean = sanitizeAnchor(anchor);
    if (clean) out[category] = clean;
  }
  return out;
};

export const sanitizeModeByWard = (value: unknown): Record<string, ReaderMode> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, ReaderMode> = {};
  for (const [ward, mode] of Object.entries(value as Record<string, unknown>)) {
    if (isReaderMode(mode)) out[ward] = mode;
  }
  return out;
};

/** المرساة صالحة لليوم نفسه فقط؛ ورد الغد لا يفتح من نهاية أمس. */
export const isAnchorFresh = (anchor: ReadingAnchor | null | undefined, today: string): boolean =>
  !!anchor && anchor.day === today;

/**
 * مرساة لذكر بعينه: النسبة المحفوظة تبقى إن كان الذكر نفسه (تسليم بين
 * الواجهات بلا محو بصفر)، وتُصفَّر فقط عند الانتقال لذكر مختلف فعلاً.
 */
export const anchorForDhikr = (
  existing: ReadingAnchor | null | undefined,
  dhikrId: string,
  now: number,
  today: string,
  ratio?: number,
): ReadingAnchor => ({
  dhikrId,
  scrollRatio: clampRatio(
    ratio !== undefined ? ratio
      : existing && existing.dhikrId === dhikrId && isAnchorFresh(existing, today)
        ? existing.scrollRatio
        : 0,
  ),
  updatedAt: now,
  day: today,
});

/**
 * دمج كتابة مرساة: الأحدث (updatedAt ثم seq) يفوز؛ كتابة قديمة مؤجلة
 * (قياس/تمرير من جلسة سابقة) لا تكتب فوق مرساة أجدد.
 * يعيد المرساة الفائزة، أو null إن لم يتغير شيء يستحق الحفظ.
 */
export const mergeAnchor = (
  existing: ReadingAnchor | null | undefined,
  incoming: ReadingAnchor,
): ReadingAnchor | null => {
  const clean = sanitizeAnchor(incoming);
  if (!clean) return null;
  if (existing) {
    const existingSeq = existing.seq ?? 0;
    const incomingSeq = clean.seq ?? 0;
    if (clean.updatedAt < existing.updatedAt) return null;
    if (clean.updatedAt === existing.updatedAt && incomingSeq < existingSeq) return null;
    if (
      clean.dhikrId === existing.dhikrId &&
      clean.day === existing.day &&
      Math.abs(clean.scrollRatio - existing.scrollRatio) < 0.02
    ) return null; // اهتزاز نسبة صغير لا يستحق كتابة/رسم
  }
  return clean;
};

/** موضع البدء: تمييز بحث، وإلا مرساة اليوم إن وُجد ذكرها، وإلا أول غير مكتمل. */
export const resolveStartIndex = (input: {
  ids: readonly string[];
  targets: readonly number[];
  progress: Record<string, number>;
  anchor: ReadingAnchor | null | undefined;
  highlightIndex: number;
  today: string;
}): number => {
  const { ids, targets, progress, anchor, highlightIndex, today } = input;
  if (ids.length === 0) return 0;
  if (highlightIndex >= 0 && highlightIndex < ids.length) return highlightIndex;
  if (isAnchorFresh(anchor, today)) {
    const idx = ids.indexOf(anchor!.dhikrId);
    if (idx >= 0) return idx;
  }
  const first = ids.findIndex((id, i) => (progress[id] ?? 0) < (targets[i] ?? 1));
  return first >= 0 ? first : 0;
};

/**
 * هبوط تبديل الواجهة: إن كان الذكر النشط مكتملًا يهبط التبديل على أول
 * غير مكتمل بعده (لا على المكتمل نفسه فيلزم «التالي» يدويًا)، ويلتف
 * لأول غير مكتمل إن لم يوجد بعده؛ النشط غير المكتمل يبقى كما هو،
 * والورد كله مكتمل يبقى على النشط (لحظة الإتمام/المراجعة).
 */
export const indexAfterModeSwitch = (input: {
  ids: readonly string[];
  targets: readonly number[];
  progress: Record<string, number>;
  currentIndex: number;
}): number => {
  const { ids, targets, progress } = input;
  if (ids.length === 0) return 0;
  const current = clampIndex(input.currentIndex, ids.length);
  const incomplete = (i: number) => (progress[ids[i]!] ?? 0) < (targets[i] ?? 1);
  if (incomplete(current)) return current;
  for (let i = current + 1; i < ids.length; i++) if (incomplete(i)) return i;
  for (let i = 0; i < current; i++) if (incomplete(i)) return i;
  return current;
};

/**
 * إزاحة تمرير دقيقة لبطاقة الصفحة من ارتفاعات مقاسة فعلًا: قمة البطاقة
 * ناقص حشوة علوية للتنفس. يعيد null إن نقص قياس أي بطاقة سابقة، فلا
 * يُخمَّن موضع ذكر بحث مقصوص الرأس (نجمة البطاقة التالية ظاهرة وحدها).
 */
export const pageScrollOffsetForIndex = (
  measuredHeights: readonly (number | undefined)[],
  index: number,
  paddingTop: number,
  gap: number,
): number | null => {
  if (!Number.isInteger(index) || index < 0) return null;
  if (!Number.isFinite(paddingTop) || !Number.isFinite(gap)) return null;
  let top = paddingTop;
  for (let i = 0; i < index; i++) {
    const height = measuredHeights[i];
    if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) return null;
    top += height + gap;
  }
  return Math.max(0, top - paddingTop);
};

/**
 * عتبة ظهور بطاقة الصفحة كنسبة من منطقة العرض لا من البطاقة:
 * بطاقة أطول من الشاشة تغطي المنطقة كلها فتصبح نشطة، وشريحة عابرة
 * أعلى الشاشة لا تخطف النشاط من الذكر المقروء فعلاً.
 */
/**
 * تصحيح هبوط بحث من قياس فعلي بعد الرسم: موضع رأس البطاقة المرسومة
 * فعلًا في النافذة مقابل قمة منفذ القائمة. لا يحتاج قياس السابقات،
 * فيعمل لهدف عميق لم تُرسم وسائطه، ويُكرَّر حتى تستقر قراءات متتالية
 * (خط يُحمَّل/حدّ تمييز يغيّر الارتفاع بعد أول قياس). settled حين رأس
 * البطاقة عند الفجوة المطلوبة ضمن تسامح ٢dp؛ وإلا الإزاحة المصححة.
 */
export const PAGE_LANDING_TOLERANCE_DP = 2;
export const PAGE_LANDING_STABLE_READINGS = 3;
export const PAGE_LANDING_MAX_ATTEMPTS = 40;

export const pageLandingCorrection = (input: {
  cardTop: number;
  viewportTop: number;
  currentOffset: number;
  desiredGap: number;
}): { settled: boolean; offset: number } | null => {
  const { cardTop, viewportTop, currentOffset, desiredGap } = input;
  if (![cardTop, viewportTop, currentOffset, desiredGap].every(Number.isFinite)) return null;
  const delta = cardTop - viewportTop - desiredGap;
  if (Math.abs(delta) <= PAGE_LANDING_TOLERANCE_DP) {
    return { settled: true, offset: currentOffset };
  }
  return { settled: false, offset: Math.max(0, currentOffset + delta) };
};

export const VIEW_AREA_COVERAGE_THRESHOLD = 10;

export const isCardViewable = (visibleHeight: number, viewportHeight: number): boolean =>
  Number.isFinite(visibleHeight) && Number.isFinite(viewportHeight) && viewportHeight > 0 &&
  (visibleHeight / viewportHeight) * 100 >= VIEW_AREA_COVERAGE_THRESHOLD;

// ─── العدّ وإيصال التراجع: قبول واحد، اهتزاز واحد، استهلاك واحد ───
export interface CountTransition {
  accepted: boolean;
  countBefore: number;
  countAfter: number;
  becameComplete: boolean;
  becameIncomplete: boolean;
}

const safeCount = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

/** انتقال عدّة واحدة من الحالة الحيّة؛ نقرة ثانية عند الهدف تُرفض. */
export const applyIncrement = (currentCount: number, target: number): CountTransition => {
  const before = safeCount(currentCount);
  const goal = Math.max(1, safeCount(target) || 1);
  if (before >= goal) {
    return { accepted: false, countBefore: before, countAfter: before, becameComplete: false, becameIncomplete: false };
  }
  const after = before + 1;
  return {
    accepted: true,
    countBefore: before,
    countAfter: after,
    becameComplete: after >= goal,
    becameIncomplete: false,
  };
};

export const applyDecrement = (currentCount: number, target: number): CountTransition => {
  const before = safeCount(currentCount);
  const goal = Math.max(1, safeCount(target) || 1);
  if (before <= 0) {
    return { accepted: false, countBefore: before, countAfter: before, becameComplete: false, becameIncomplete: false };
  }
  const after = before - 1;
  return {
    accepted: true,
    countBefore: before,
    countAfter: after,
    becameComplete: false,
    becameIncomplete: before >= goal && after < goal,
  };
};

/** إيصال عدّة مقبولة بعينها؛ التراجع يستهلكه مرة واحدة فقط. */
export interface CountReceipt {
  operationId: string;
  generation: number; // جيل القارئ المركّب لحظة العدّة (مالك + حقبة)
  owner: string;
  day: string;
  category: string;
  id: string;
  target: number;
  countAfter: number;
}

export interface ReceiptContext {
  generation?: number;
  owner: string;
  day: string;
  currentTarget: number | null; // null = الذكر لم يعد موجوداً
  currentCount: number;
}

/** صلاحية الإيصال لحظة التنفيذ: نفس المالك واليوم والهدف، وعدّ قائم. */
export const isReceiptValid = (receipt: CountReceipt, ctx: ReceiptContext): boolean =>
  (ctx.generation === undefined || receipt.generation === ctx.generation) &&
  receipt.owner === ctx.owner &&
  receipt.day === ctx.day &&
  ctx.currentTarget !== null &&
  receipt.target === ctx.currentTarget &&
  safeCount(ctx.currentCount) > 0 &&
  // عدّ تغيّر بمسار آخر (إشعار/تصفير) يُبطل إيصال عدّة لم تعد آخر عدّة
  receipt.countAfter === safeCount(ctx.currentCount);

/**
 * استهلاك الإيصال: يطابق operationId المطلوب، يُفرَّغ دائماً عند المحاولة
 * (حتى لو بطلت صلاحيته)، ولا ينجح مرتين ولو بقي closure قديم حياً.
 */
export const consumeReceipt = (
  stored: CountReceipt | null,
  operationId: string | null | undefined,
  ctx: ReceiptContext,
): { nextStored: CountReceipt | null; receipt: CountReceipt | null } => {
  if (!stored || !operationId || stored.operationId !== operationId) {
    return { nextStored: stored, receipt: null };
  }
  return { nextStored: null, receipt: isReceiptValid(stored, ctx) ? stored : null };
};

/** وسم إتمام الفئة يتبع انتقال الاكتمال داخل الجلسة ذهاباً وإياباً. */
export const categoryMarkTransition = (
  previousAllCompleted: boolean | null,
  allCompleted: boolean,
): 'mark' | 'unmark' | 'none' => {
  if (allCompleted && previousAllCompleted !== true) return 'mark';
  if (!allCompleted && previousAllCompleted === true) return 'unmark';
  return 'none';
};

// ─── حدّ جلسة المالك: أفعال مؤجلة من جلسة سابقة لا تُنفَّذ ───
export interface OwnerSession {
  owner: string;
  generation: number;
}

export const isSessionCurrent = (
  captured: OwnerSession,
  current: OwnerSession,
): boolean => captured.owner === current.owner && captured.generation === current.generation;

/** إعلان TalkBack لعدّة مقبولة: الرقم الجديد، والإكمال وحده عند الهدف (لا ازدواج). */
export const countAnnouncement = (
  transition: CountTransition,
  target: number,
  known: boolean,
): string | null => {
  if (!transition.accepted) return null;
  if (transition.becameComplete) return 'اكتمل الذكر';
  return formatCountArabic(transition.countAfter, target, known);
};

/** نسبة بدء المحراب/السبحة: مرساة اليوم لنفس الذكر فقط؛ نسبة أمس لا تُطبق اليوم. */
export const initialRatioForAnchor = (
  anchor: ReadingAnchor | null | undefined,
  dhikrId: string | null | undefined,
  today: string,
): number =>
  anchor && dhikrId && anchor.dhikrId === dhikrId && isAnchorFresh(anchor, today)
    ? clampRatio(anchor.scrollRatio)
    : 0;

/**
 * قرار إعادة محاولة تمرير الصفحة: حد فعلي عبر المحاولات كلها،
 * وحدث فشل من جيل/هدف قديم (بعد سحب المستخدم) لا يعيد التمرير ضده.
 */
export const MAX_PAGE_SCROLL_RETRIES = 3;
export const shouldRetryPageScroll = (input: {
  attempts: number;
  eventGeneration: number;
  requestGeneration: number;
  eventIndex: number;
  restoringIndex: number | null;
}): boolean =>
  input.attempts < MAX_PAGE_SCROLL_RETRIES &&
  input.eventGeneration === input.requestGeneration &&
  input.restoringIndex !== null &&
  input.eventIndex === input.restoringIndex;

/** فهرس الإبلاغ عند وصول الاستعادة: الهدف نفسه لا أول بطاقة ظاهرة معه. */
export const pageReportIndex = (
  viewableIndexes: readonly number[],
  restoringIndex: number | null,
): number | null => {
  if (restoringIndex !== null) {
    return viewableIndexes.includes(restoringIndex) ? restoringIndex : null;
  }
  return viewableIndexes.length > 0 ? viewableIndexes[0]! : null;
};

// ─── جولة إصلاح ثالثة: جيل منشئ، Dock، نقطة قراءة، مؤقتات يومية ───

/** جيل القارئ المركّب: تبديل مالك أو استيراد/تهيئة يغيّره دائماً. */
export const readerGenerationOf = (ownerGeneration: number, readerEpoch: number): number =>
  ownerGeneration * 100000 + readerEpoch;

/** كتابة مؤجلة (وضع/مرساة) لا تُقبل إلا من الجيل الذي أنشأها. */
export const canWriteForGeneration = (captured: number, current: number): boolean =>
  Number.isFinite(captured) && captured === current;

/**
 * ارتفاع Dock فوق الحافة السفلية: سطرا حالة محجوزان دائماً من أول رسم
 * (لا نمو لحظة الالتفاف فلا قفز)، وينمو مع خط الكروم حتى سقفه 1.3.
 * يشمل حشوة علوية 4 + زر تراجع 48 + سطرَي حالة (22 لكل سطر قبل التكبير).
 */
export const CHROME_FONT_CAP = 1.3;
export const dockStatusMinHeight = (fontScale: number): number => {
  const scale = Number.isFinite(fontScale) && fontScale > 0
    ? Math.min(fontScale, CHROME_FONT_CAP) : 1;
  return Math.ceil(44 * scale);
};
export const dockContentHeight = (fontScale: number): number =>
  4 + 48 + dockStatusMinHeight(fontScale);

export interface PageCardGeometry { id: string; top: number; height: number }

/**
 * بطاقة نقطة القراءة خارج الاستعادة: البطاقة التي يعبرها خط قراءة عند
 * خُمس منطقة العرض، لا أول بطاقة مؤهلة للظهور. في فجوة بين بطاقتين
 * تُختار الأقرب للخط. لا بطاقة متقاطعة مع العرض = لا إبلاغ.
 */
export const pageReadingCardId = (
  cards: readonly PageCardGeometry[],
  scrollOffset: number,
  viewportHeight: number,
): string | null => {
  if (!Number.isFinite(scrollOffset) || !Number.isFinite(viewportHeight) || viewportHeight <= 0) return null;
  const line = scrollOffset + viewportHeight * 0.2;
  const visible = cards.filter((c) =>
    Number.isFinite(c.top) && Number.isFinite(c.height) && c.height > 0 &&
    c.top < scrollOffset + viewportHeight && c.top + c.height > scrollOffset);
  if (visible.length === 0) return null;
  const containing = visible.find((c) => line >= c.top && line < c.top + c.height);
  if (containing) return containing.id;
  let best: PageCardGeometry | null = null;
  let bestDistance = Infinity;
  for (const card of visible) {
    const distance = line < card.top ? card.top - line : line - (card.top + card.height);
    if (distance < bestDistance) { best = card; bestDistance = distance; }
  }
  return best?.id ?? null;
};

/**
 * fallback نقطة القراءة عند انقطاع الهندسة ببطاقة غير مقاسة (قفزة بعيدة):
 * البطاقات الظاهرة فعلاً هي الدليل الوحيد، وخط القراءة عند خُمس العرض
 * يقع غالباً في ثاني بطاقة ظاهرة لأن الأولى مقصوصة من أعلى عادة.
 */
export const pageFallbackReadingId = (
  viewableIds: readonly string[],
): string | null => viewableIds[1] ?? viewableIds[0] ?? null;

/** ثبات إزاحة التمرير: الاستقرار لا يُثبَّت وسط حركة التنقل المتحرك. */
export const isScrollOffsetStable = (
  previous: number, current: number, threshold = 2,
): boolean => Number.isFinite(previous) && Number.isFinite(current) &&
  Math.abs(current - previous) <= threshold;

/** محاولات هبوط تركيز TalkBack: الهدف قد لا يكون مركّباً بعد أول محاولة. */
export const FOCUS_RETRY_DELAYS_MS: readonly number[] = [400, 900, 1600];

/** طلب تمرير مؤجل بالمعرّف: يُحلّ فهرسه لحظة التنفيذ، والمحذوف لا يُمرَّر إليه. */
export const resolveDeferredScrollIndex = (
  ids: readonly string[],
  targetId: string | null | undefined,
): number => (targetId ? ids.indexOf(targetId) : -1);

/**
 * إعلان فعل العدّ: السبحة صامتة هنا كلياً (رقمها liveRegion يعلن حتى
 * الإكمال)، والصفحة/المحراب يعلنان كل عدّة مقبولة.
 */
export const shouldAnnounceCountAction = (
  announceViaAction: boolean,
  transition: CountTransition,
): boolean => announceViaAction && transition.accepted;

/** زر التراجع مفعّل فقط إن كان الإيصال صالحاً الآن فعلاً (عدداً وجيلاً). */
export const canUndoReceipt = (
  receipt: CountReceipt | null | undefined,
  ctx: ReceiptContext & { category: string; generation: number },
): boolean => !!receipt && receipt.category === ctx.category && isReceiptValid(receipt, ctx);

/**
 * إعلان إتمام الورد عند انتقال الاكتمال بالعدّ فقط؛ حذف آخر ذكر غير
 * مكتمل (انكماش القائمة) لا يُعلن إتماماً لم يحدث بالعدّ.
 */
export const shouldAnnounceWardCompletion = (
  previousAllCompleted: boolean | null,
  allCompleted: boolean,
  previousItemCount: number,
  itemCount: number,
): boolean => previousAllCompleted === false && allCompleted && itemCount >= previousItemCount;

/** مللي ثانية حتى منتصف الليل المحلي التالي. */
export const msUntilNextLocalDay = (now: Date): number => {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(0, next.getTime() - now.getTime());
};

/** مؤقت حذف/تراجع لا يعبر اليوم: مدته مقصوصة عند منتصف الليل. */
export const cappedTimerMs = (durationMs: number, now: Date): number =>
  Math.max(0, Math.min(durationMs, msUntilNextLocalDay(now)));

/** تقدّم ذكر محذوف أمس لا يُستعاد منسوباً لليوم. */
export const shouldRestoreDeletedProgress = (
  snapshotDay: string | null | undefined,
  today: string,
): boolean => !!snapshotDay && snapshotDay === today;

/**
 * مفتاح قياس السبحة: تغيّر العرض أو الخط (نظام/عام/محلي) أو الذكر/الجيل
 * يُبطل القياس القديم فوراً في الرسم، قبل وصول onLayout الجديد.
 */
export const sabhaMeasureKey = (parts: {
  itemId: string;
  sessionGeneration: number;
  width: number;
  fontScale: number;
  globalFontSize: number;
  localFontSize?: number;
  contentSignature: number;
}): string => [
  parts.itemId, parts.sessionGeneration, Math.round(parts.width),
  parts.fontScale, parts.globalFontSize, parts.localFontSize ?? '',
  parts.contentSignature,
].join('|');
