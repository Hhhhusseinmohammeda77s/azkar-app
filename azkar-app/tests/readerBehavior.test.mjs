// اختبارات سلوك للواجهات الثلاث: إيصال/تراجع/وسم، مرساة وتاريخ، حماية سبحة،
// جلسة مالك، تنقية حالة — نتائج يراها المستخدم، لا مطابقة نصوص مصدر.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  anchorForDhikr,
  applyDecrement,
  applyIncrement,
  categoryMarkTransition,
  consumeReceipt,
  formatCountArabic,
  isAnchorFresh,
  isCardViewable,
  isSessionCurrent,
  localDayString,
  mergeAnchor,
  resolveStartIndex,
  sanitizeAnchorByCategory,
  sanitizeModeByWard,
  shouldUseProtectedReading,
} from '../utils/readerMode.ts';

const TODAY = '2026-12-20';
const YESTERDAY = '2026-12-19';

test('double tap at target: one acceptance, one completion signal', () => {
  // نقرتان بنفس لقطة الرسم (2 من 3): الأولى تُقبل وتُكمل، الثانية تُرفض
  let count = 2;
  const first = applyIncrement(count, 3);
  count = first.countAfter;
  const second = applyIncrement(count, 3);
  assert.equal(first.accepted, true);
  assert.equal(first.becameComplete, true);
  assert.equal(second.accepted, false);
  assert.equal(second.becameComplete, false);
  assert.equal(second.countAfter, 3);
});

test('receipt is consumed exactly once, stale closure cannot undo twice', () => {
  const receipt = {
    operationId: 'op-1', generation: 7, owner: 'guest', day: TODAY,
    category: 'أذكار الصباح', id: 'z1', target: 3, countAfter: 3,
  };
  const ctx = { owner: 'guest', day: TODAY, currentTarget: 3, currentCount: 3 };
  const first = consumeReceipt(receipt, 'op-1', ctx);
  assert.equal(first.receipt?.id, 'z1');
  assert.equal(first.nextStored, null);
  // نفس النداء القديم مرة ثانية: لا شيء
  const second = consumeReceipt(first.nextStored, 'op-1', { ...ctx, currentCount: 2 });
  assert.equal(second.receipt, null);
  // إيصال أحدث لا يُستهلك بمعرّف قديم
  const newer = { ...receipt, operationId: 'op-2' };
  const stale = consumeReceipt(newer, 'op-1', ctx);
  assert.equal(stale.receipt, null);
  assert.equal(stale.nextStored?.operationId, 'op-2');
});

test('receipt dies on owner switch, new day, target edit, or deleted zekr', () => {
  const receipt = {
    operationId: 'op-1', generation: 7, owner: 'user-a', day: TODAY,
    category: 'أذكار الصباح', id: 'z1', target: 3, countAfter: 1,
  };
  const base = { owner: 'user-a', day: TODAY, currentTarget: 3, currentCount: 1 };
  assert.ok(consumeReceipt(receipt, 'op-1', base).receipt);
  assert.equal(consumeReceipt(receipt, 'op-1', { ...base, owner: 'user-b' }).receipt, null);
  assert.equal(consumeReceipt(receipt, 'op-1', { ...base, day: '2026-12-21' }).receipt, null);
  assert.equal(consumeReceipt(receipt, 'op-1', { ...base, currentTarget: 33 }).receipt, null);
  assert.equal(consumeReceipt(receipt, 'op-1', { ...base, currentTarget: null }).receipt, null);
  assert.equal(consumeReceipt(receipt, 'op-1', { ...base, currentCount: 0 }).receipt, null);
});

test('complete -> undo -> complete drives category mark both ways', () => {
  // محاكاة ورد بذكر واحد هدفه 1 ووسم سلسلة
  let count = 0;
  let marked = false;
  let previousAll = null;
  const syncMark = () => {
    const all = count >= 1;
    const transition = categoryMarkTransition(previousAll, all);
    if (transition === 'mark') marked = true;
    if (transition === 'unmark') marked = false;
    previousAll = all;
  };
  syncMark();
  assert.equal(marked, false);
  count = applyIncrement(count, 1).countAfter;
  syncMark();
  assert.equal(marked, true);
  const undo = applyDecrement(count, 1);
  assert.equal(undo.becameIncomplete, true);
  count = undo.countAfter;
  syncMark();
  assert.equal(marked, false); // الوسم سُحب عند التراجع
  count = applyIncrement(count, 1).countAfter;
  syncMark();
  assert.equal(marked, true); // إعادة الإكمال تعمل
});

test('mark from cloud sync is not pulled by merely opening incomplete ward', () => {
  // أول مشاهدة في الجلسة غير مكتملة: لا سحب (previous=null)
  assert.equal(categoryMarkTransition(null, false), 'none');
  assert.equal(categoryMarkTransition(null, true), 'mark');
  assert.equal(categoryMarkTransition(true, true), 'none');
  assert.equal(categoryMarkTransition(false, false), 'none');
});

test('anchor: yesterday ward does not open at yesterday end', () => {
  const ids = ['a', 'b', 'c'];
  const targets = [1, 1, 1];
  const stale = { dhikrId: 'c', scrollRatio: 0.9, updatedAt: 1, day: YESTERDAY };
  assert.equal(isAnchorFresh(stale, TODAY), false);
  // تقدم اليوم مصفّر: يبدأ أول غير مكتمل لا آخر أمس
  assert.equal(resolveStartIndex({
    ids, targets, progress: {}, anchor: stale, highlightIndex: -1, today: TODAY,
  }), 0);
  // مرساة اليوم تُستأنف، ولو لذكر مكتمل
  const fresh = { ...stale, day: TODAY };
  assert.equal(resolveStartIndex({
    ids, targets, progress: { a: 1, b: 1 }, anchor: fresh, highlightIndex: -1, today: TODAY,
  }), 2);
  // مرساة لذكر محذوف: أول غير مكتمل لا الصفر الأعمى
  assert.equal(resolveStartIndex({
    ids, targets, progress: { a: 1 }, anchor: { ...fresh, dhikrId: 'gone' },
    highlightIndex: -1, today: TODAY,
  }), 1);
  // تمييز البحث يتقدم على المرساة
  assert.equal(resolveStartIndex({
    ids, targets, progress: {}, anchor: fresh, highlightIndex: 1, today: TODAY,
  }), 1);
});

test('anchor handoff between modes preserves ratio for same dhikr', () => {
  const inMihrab = { dhikrId: 'kursi', scrollRatio: 0.5, updatedAt: 100, day: TODAY };
  // زيارة الصفحة لنفس الذكر لا تمحو النسبة بصفر
  const viaPage = anchorForDhikr(inMihrab, 'kursi', 200, TODAY);
  assert.equal(viaPage.scrollRatio, 0.5);
  // الانتقال لذكر مختلف يبدأ من أوله
  assert.equal(anchorForDhikr(inMihrab, 'ikhlas', 200, TODAY).scrollRatio, 0);
  // نسبة صريحة من تمرير المحراب/السبحة تُحفظ مقصوصة لحدودها
  assert.equal(anchorForDhikr(inMihrab, 'kursi', 200, TODAY, 1.7).scrollRatio, 1);
  assert.equal(anchorForDhikr(inMihrab, 'kursi', 200, TODAY, NaN).scrollRatio, 0);
});

test('old anchor write never overwrites a newer one', () => {
  const newer = { dhikrId: 'b', scrollRatio: 0.4, updatedAt: 200, day: TODAY, seq: 5 };
  const older = { dhikrId: 'a', scrollRatio: 0, updatedAt: 100, day: TODAY, seq: 9 };
  assert.equal(mergeAnchor(newer, older), null);
  const sameTimeOlderSeq = { ...newer, dhikrId: 'a', seq: 4 };
  assert.equal(mergeAnchor(newer, sameTimeOlderSeq), null);
  const fresh = { dhikrId: 'c', scrollRatio: 0.1, updatedAt: 300, day: TODAY, seq: 6 };
  assert.equal(mergeAnchor(newer, fresh)?.dhikrId, 'c');
  // اهتزاز نسبة صغير لنفس الذكر لا يكتب
  assert.equal(mergeAnchor(newer, { ...newer, scrollRatio: 0.41, updatedAt: 400 }), null);
});

test('sabha protection measures full content, not text alone', () => {
  // نص يتسع وحده (500) لكن المجموعة كاملة (نص+عداد+تلميح+وصف+مرجع+فجوات=640)
  // لا تتسع في 600: محمي
  assert.equal(shouldUseProtectedReading({
    count: 33, textLength: 120, contentHeight: 640, viewportHeight: 600,
  }), true);
  // نفس الذكر بخط أصغر/دوران أوسع: المجموعة تتسع فيعود السطح الكامل
  assert.equal(shouldUseProtectedReading({
    count: 33, textLength: 120, contentHeight: 640, viewportHeight: 800,
  }), false);
  // عدد فارغ لا يدخل ولو اتسع كل شيء
  assert.equal(shouldUseProtectedReading({
    count: undefined, textLength: 20, contentHeight: 200, viewportHeight: 800,
  }), true);
});

test('tall page card becomes active; top sliver does not steal activity', () => {
  // بطاقة أطول من الشاشة تغطي منطقة العرض كلها
  assert.equal(isCardViewable(700, 700), true);
  // شريحة 30dp أعلى شاشة 700 لا تُعدّ ظاهرة
  assert.equal(isCardViewable(30, 700), false);
  assert.equal(isCardViewable(100, 700), true);
});

test('invalid saved reader state is sanitized, never blanks the screen', () => {
  assert.deepEqual(sanitizeModeByWard(null), {});
  assert.deepEqual(sanitizeModeByWard('sabha'), {});
  assert.deepEqual(
    sanitizeModeByWard({ 'ward:morning': 'sabha', 'ward:evening': 'pager', x: 3 }),
    { 'ward:morning': 'sabha' },
  );
  assert.deepEqual(sanitizeAnchorByCategory(null), {});
  assert.deepEqual(sanitizeAnchorByCategory({ a: 'junk', b: { dhikrId: 5 } }), {});
  const cleaned = sanitizeAnchorByCategory({
    morning: { dhikrId: 'z1', scrollRatio: NaN, updatedAt: 0 },
    evening: { dhikrId: 'z2', scrollRatio: 2, updatedAt: Date.UTC(2026, 11, 20, 12) },
  });
  assert.equal(cleaned.morning, undefined); // بلا تاريخ صالح تُحذف
  assert.equal(cleaned.evening.scrollRatio, 1); // مقصوصة
  assert.match(cleaned.evening.day, /^\d{4}-\d{2}-\d{2}$/); // مشتقة من updatedAt
});

test('owner session: deferred action from previous account is rejected', () => {
  const captured = { owner: 'user-a', generation: 3 };
  assert.equal(isSessionCurrent(captured, { owner: 'user-a', generation: 3 }), true);
  assert.equal(isSessionCurrent(captured, { owner: 'user-b', generation: 4 }), false);
  // حتى العودة لنفس الحساب جلسة جديدة: الفعل القديم لا يُنفَّذ
  assert.equal(isSessionCurrent(captured, { owner: 'user-a', generation: 5 }), false);
});

test('count format is unambiguous and unknown count is not 0 of 1', () => {
  assert.equal(formatCountArabic(2, 3, true), '٢ من ٣');
  assert.equal(formatCountArabic(0, 1, false), 'العدد غير محدد');
  assert.equal(localDayString(new Date(2026, 11, 20, 23, 59)), '2026-12-20');
});

// ─── جولة إصلاح ثانية: إعلان عدّ، حد تمرير، مرساة أمس، إيصال قديم ───
import {
  countAnnouncement,
  initialRatioForAnchor,
  pageReportIndex,
  shouldRetryPageScroll,
} from '../utils/readerMode.ts';

test('count announcement: each accepted count speaks, completion alone at target', () => {
  assert.equal(countAnnouncement(applyIncrement(0, 33), 33, true), '١ من ٣٣');
  assert.equal(countAnnouncement(applyIncrement(31, 33), 33, true), '٣٢ من ٣٣');
  assert.equal(countAnnouncement(applyIncrement(32, 33), 33, true), 'اكتمل الذكر');
  assert.equal(countAnnouncement(applyIncrement(33, 33), 33, true), null);
  assert.equal(countAnnouncement(applyIncrement(0, 1), 1, false), 'اكتمل الذكر');
});

test('page scroll retry: real limit across failures, stale generation never fights drag', () => {
  const base = { eventGeneration: 5, requestGeneration: 5, eventIndex: 9, restoringIndex: 9 };
  assert.equal(shouldRetryPageScroll({ ...base, attempts: 0 }), true);
  assert.equal(shouldRetryPageScroll({ ...base, attempts: 2 }), true);
  assert.equal(shouldRetryPageScroll({ ...base, attempts: 3 }), false);
  // حدث فشل متأخر بعد سحب المستخدم (جيل جديد + لا استعادة)
  assert.equal(shouldRetryPageScroll({
    attempts: 0, eventGeneration: 5, requestGeneration: 6, eventIndex: 9, restoringIndex: null,
  }), false);
  assert.equal(shouldRetryPageScroll({ ...base, attempts: 0, eventIndex: 8 }), false);
});

test('page arrival reports the target card, not the first visible with it', () => {
  assert.equal(pageReportIndex([8, 9], 9), 9);
  assert.equal(pageReportIndex([8], 9), null);
  assert.equal(pageReportIndex([8, 9], null), 8);
  assert.equal(pageReportIndex([], null), null);
});

test('yesterday ratio never applies today, even when ward starts at same dhikr', () => {
  const stale = { dhikrId: 'kursi', scrollRatio: 0.9, updatedAt: 1, day: YESTERDAY };
  assert.equal(initialRatioForAnchor(stale, 'kursi', TODAY), 0);
  assert.equal(initialRatioForAnchor({ ...stale, day: TODAY }, 'kursi', TODAY), 0.9);
  assert.equal(initialRatioForAnchor({ ...stale, day: TODAY }, 'other', TODAY), 0);
  assert.equal(initialRatioForAnchor(null, 'kursi', TODAY), 0);
});

test('receipt dies when count changed by another path', () => {
  const receipt = {
    operationId: 'op-9', generation: 7, owner: 'guest', day: TODAY,
    category: 'أذكار الصباح', id: 'z1', target: 33, countAfter: 5,
  };
  const ctx = { owner: 'guest', day: TODAY, currentTarget: 33, currentCount: 5 };
  assert.ok(consumeReceipt(receipt, 'op-9', ctx).receipt);
  // عدّ إشعار خارجي رفع العدّ: إيصال العدّة الخامسة لم يعد آخر عدّة
  assert.equal(consumeReceipt(receipt, 'op-9', { ...ctx, currentCount: 6 }).receipt, null);
  assert.equal(consumeReceipt(receipt, 'op-9', { ...ctx, currentCount: 0 }).receipt, null);
});

test('sabha protection: NaN font scale and negative text stay protected', () => {
  const base = { count: 33, textLength: 40, contentHeight: 400, viewportHeight: 700 };
  assert.equal(shouldUseProtectedReading({ ...base, fontScale: 1 }), false);
  assert.equal(shouldUseProtectedReading({ ...base, fontScale: NaN }), true);
  assert.equal(shouldUseProtectedReading({ ...base, textLength: -1, fontScale: 1 }), true);
  // قرب الامتلاء التام محمي بهامش صف الإدارة المحجوز في القياس
  assert.equal(shouldUseProtectedReading({ ...base, contentHeight: 701, fontScale: 1 }), true);
});

// ─── جولة إصلاح ثالثة ───
import {
  canUndoReceipt,
  canWriteForGeneration,
  cappedTimerMs,
  dockContentHeight,
  dockStatusMinHeight,
  msUntilNextLocalDay,
  pageReadingCardId,
  readerGenerationOf,
  resolveDeferredScrollIndex,
  sabhaMeasureKey,
  shouldAnnounceCountAction,
  shouldAnnounceWardCompletion,
  shouldRestoreDeletedProgress,
} from '../utils/readerMode.ts';

test('dock reserves two status lines from first render and grows with capped font', () => {
  // عند الخط العادي: 4 حشوة + 48 تراجع + سطران 44 = 96 فوق الحافة
  assert.equal(dockContentHeight(1), 96);
  assert.equal(dockStatusMinHeight(1), 44);
  // عند Largest بسقف الكروم 1.3: سطران 57.2 تُحجز 58 فلا فيض فوق/تحت
  assert.equal(dockStatusMinHeight(1.3), 58);
  assert.equal(dockContentHeight(1.3), 110);
  // خط جهاز أكبر من السقف لا يكبر الكروم أكثر، وNaN لا يكسر الارتفاع
  assert.equal(dockContentHeight(2), 110);
  assert.equal(dockContentHeight(NaN), 96);
  // المحتوى الفعلي عند 1.3 (57.2+48+4=109.2) داخل المحجوز دائماً
  assert.ok(dockContentHeight(1.3) >= 57.2 + 48 + 4);
});

test('page active card follows reading point, not first eligible card', () => {
  const cards = [
    { id: 'a', top: 0, height: 400 },
    { id: 'b', top: 416, height: 400 },
    { id: 'c', top: 832, height: 400 },
  ];
  // خط القراءة عند خُمس العرض: إزاحة 300 + 140 = 440 داخل b رغم بقاء a ظاهرة مؤهلة
  assert.equal(pageReadingCardId(cards, 300, 700), 'b');
  assert.equal(pageReadingCardId(cards, 0, 700), 'a');
  // بطاقة طويلة تعبر الخط كله تبقى نشطة طوال قراءتها
  const tall = [{ id: 'kursi', top: 0, height: 1500 }, { id: 'next', top: 1516, height: 300 }];
  assert.equal(pageReadingCardId(tall, 900, 700), 'kursi');
  // خط في فجوة: الأقرب إليه
  assert.equal(pageReadingCardId(cards, 262, 700), 'a'); // خط 402، فجوة 400-416 أقرب لـa
  assert.equal(pageReadingCardId(cards, 270, 700), 'b'); // خط 410 أقرب لـb
  // لا هندسة/عرض غير صالح: لا إبلاغ بدل تخمين أول مؤهلة
  assert.equal(pageReadingCardId([], 0, 700), null);
  assert.equal(pageReadingCardId(cards, 0, 0), null);
  assert.equal(pageReadingCardId(cards, NaN, 700), null);
});

test('deferred page scroll resolves by id at execution, deleted target never scrolls', () => {
  const before = ['a', 'b', 'c', 'd'];
  assert.equal(resolveDeferredScrollIndex(before, 'c'), 2);
  // حُذفت b أثناء المهلة: c صارت فهرس 1 لا الذكر الذي حلّ في 2
  assert.equal(resolveDeferredScrollIndex(['a', 'c', 'd'], 'c'), 1);
  // أعيد ترتيبها: تُتبع هويتها
  assert.equal(resolveDeferredScrollIndex(['c', 'a', 'b'], 'c'), 0);
  // حُذف الهدف نفسه: لا تمرير
  assert.equal(resolveDeferredScrollIndex(['a', 'b'], 'c'), -1);
  assert.equal(resolveDeferredScrollIndex(before, null), -1);
});

test('sabha fit margin: exact fill is protected, real spare is full surface', () => {
  const base = { count: 33, textLength: 40, viewportHeight: 700, fontScale: 1 };
  assert.equal(shouldUseProtectedReading({ ...base, contentHeight: 700 }), true); // مساواة تامة
  assert.equal(shouldUseProtectedReading({ ...base, contentHeight: 690 }), true); // هامش أقل من 16
  assert.equal(shouldUseProtectedReading({ ...base, contentHeight: 684 }), false); // هامش 16 كامل
});

test('sabha measure key invalidates on width or any font change', () => {
  const base = {
    itemId: 'ikhlas', sessionGeneration: 3, width: 412, fontScale: 1,
    globalFontSize: 24, localFontSize: undefined, contentSignature: 120,
  };
  const key = sabhaMeasureKey(base);
  assert.equal(sabhaMeasureKey({ ...base }), key);
  assert.notEqual(sabhaMeasureKey({ ...base, width: 800 }), key); // دوران
  assert.notEqual(sabhaMeasureKey({ ...base, fontScale: 1.3 }), key); // خط نظام
  assert.notEqual(sabhaMeasureKey({ ...base, globalFontSize: 32 }), key);
  assert.notEqual(sabhaMeasureKey({ ...base, localFontSize: 36 }), key);
  assert.notEqual(sabhaMeasureKey({ ...base, sessionGeneration: 4 }), key);
  assert.notEqual(sabhaMeasureKey({ ...base, itemId: 'falaq' }), key);
});

test('canUndo compares countAfter and generation, not just existence', () => {
  const receipt = {
    operationId: 'op-3', generation: 7, owner: 'guest', day: TODAY,
    category: 'أذكار الصباح', id: 'z1', target: 33, countAfter: 5,
  };
  const ctx = {
    category: 'أذكار الصباح', generation: 7, owner: 'guest', day: TODAY,
    currentTarget: 33, currentCount: 5,
  };
  assert.equal(canUndoReceipt(receipt, ctx), true);
  // عدّ بمسار آخر: الزر ينطفئ بدل نقرة ميتة
  assert.equal(canUndoReceipt(receipt, { ...ctx, currentCount: 6 }), false);
  // تصفير فئة/حذف: العدّ صفر أو الهدف غائب
  assert.equal(canUndoReceipt(receipt, { ...ctx, currentCount: 0 }), false);
  assert.equal(canUndoReceipt(receipt, { ...ctx, currentTarget: null }), false);
  // جيل آخر (مالك/استيراد) أو فئة أخرى
  assert.equal(canUndoReceipt(receipt, { ...ctx, generation: 8 }), false);
  assert.equal(canUndoReceipt(receipt, { ...ctx, category: 'أذكار المساء' }), false);
  assert.equal(canUndoReceipt(null, ctx), false);
  // والاستهلاك نفسه يرفض جيلاً آخر
  assert.equal(consumeReceipt(receipt, 'op-3', { ...ctx, generation: 8 }).receipt, null);
});

test('sabha count action never announces; page/mihrab announce accepted only', () => {
  const completing = applyIncrement(32, 33);
  assert.equal(completing.becameComplete, true);
  assert.equal(shouldAnnounceCountAction(false, completing), false); // سبحة: liveRegion وحده
  assert.equal(shouldAnnounceCountAction(true, completing), true);
  assert.equal(shouldAnnounceCountAction(true, applyIncrement(33, 33)), false); // مرفوض صامت
});

test('deleting last incomplete dhikr does not announce ward completion', () => {
  assert.equal(shouldAnnounceWardCompletion(false, true, 31, 31), true); // إكمال بالعدّ
  assert.equal(shouldAnnounceWardCompletion(false, true, 31, 30), false); // حذف آخر غير مكتمل
  assert.equal(shouldAnnounceWardCompletion(null, true, 31, 31), false); // أول مشاهدة
  assert.equal(shouldAnnounceWardCompletion(true, true, 31, 31), false);
  assert.equal(shouldAnnounceWardCompletion(false, false, 31, 30), false);
});

test('delete/undo timers never cross midnight and progress is not misattributed', () => {
  const beforeMidnight = new Date(2026, 11, 20, 23, 59, 58);
  assert.equal(msUntilNextLocalDay(beforeMidnight), 2000);
  assert.equal(cappedTimerMs(5000, beforeMidnight), 2000); // تراجع مقصوص عند منتصف الليل
  assert.equal(cappedTimerMs(150, beforeMidnight), 150);
  const noon = new Date(2026, 11, 20, 12, 0, 0);
  assert.equal(cappedTimerMs(5000, noon), 5000);
  assert.equal(shouldRestoreDeletedProgress('2026-12-20', '2026-12-20'), true);
  assert.equal(shouldRestoreDeletedProgress('2026-12-20', '2026-12-21'), false);
  assert.equal(shouldRestoreDeletedProgress(undefined, '2026-12-21'), false);
});

test('creator generation guard: stale setMode/setAnchor writes are rejected', () => {
  const current = readerGenerationOf(2, 5);
  assert.equal(canWriteForGeneration(current, current), true);
  assert.equal(canWriteForGeneration(readerGenerationOf(2, 4), current), false); // قبل استيراد
  assert.equal(canWriteForGeneration(readerGenerationOf(1, 5), current), false); // مالك سابق
  assert.equal(canWriteForGeneration(NaN, current), false);
  // تبديل مالك أو حقبة وحدهما يغيّر الجيل المركّب دائماً
  assert.notEqual(readerGenerationOf(3, 5), current);
  assert.notEqual(readerGenerationOf(2, 6), current);
});

// ─── جولة الإصلاح الرابعة: D1/D2/D3 وتركيز ───
import {
  FOCUS_RETRY_DELAYS_MS,
  isScrollOffsetStable,
  pageFallbackReadingId,
} from '../utils/readerMode.ts';

test('D1: truncated geometry falls back to visible cards, active does not freeze', () => {
  // هندسة منقطعة قبل موضع القراءة (قفزة لذكر ٢٠): لا بطاقة متقاطعة
  const truncated = [
    { id: 'z1', top: 16, height: 300 },
    { id: 'z2', top: 332, height: 300 },
  ];
  assert.equal(pageReadingCardId(truncated, 6000, 700), null);
  // fallback من الظاهر فعلاً: ثاني بطاقة (الأولى مقصوصة من أعلى غالباً)
  assert.equal(pageFallbackReadingId(['z20', 'z21', 'z22']), 'z21');
  assert.equal(pageFallbackReadingId(['z31']), 'z31');
  assert.equal(pageFallbackReadingId([]), null);
});

test('D2: settled offset only after scroll movement actually stops', () => {
  // ظهور الهدف وسط حركة: الإزاحة ما زالت تتحرك فلا استقرار
  assert.equal(isScrollOffsetStable(1000, 1450), false);
  assert.equal(isScrollOffsetStable(1450, 1600), false);
  // توقفت الحركة: يثبت
  assert.equal(isScrollOffsetStable(1600, 1601), true);
  assert.equal(isScrollOffsetStable(1600, 1600), true);
  assert.equal(isScrollOffsetStable(NaN, 1600), false);
});

test('D3: undo after import of a completed ward withdraws the mark', () => {
  // استيراد ورد مكتمل: أثر الوسم يسجّل prev=true بمفتاح الجيل الجديد،
  // وأثر تنظيف الجيل لا يصفّره، فتراجع عدّة بعده انتقال unmark حقيقي
  assert.equal(categoryMarkTransition(null, true), 'mark');
  assert.equal(categoryMarkTransition(true, false), 'unmark');
  assert.equal(categoryMarkTransition(true, true), 'none');
  // وإكمال بعد استيراد غير مكتمل يُعلن/يوسم
  assert.equal(categoryMarkTransition(false, true), 'mark');
});

test('focus landing retries beyond the first attempt', () => {
  assert.ok(FOCUS_RETRY_DELAYS_MS.length >= 3);
  assert.ok(FOCUS_RETRY_DELAYS_MS[0] >= 300);
  for (let i = 1; i < FOCUS_RETRY_DELAYS_MS.length; i++) {
    assert.ok(FOCUS_RETRY_DELAYS_MS[i] > FOCUS_RETRY_DELAYS_MS[i - 1]);
  }
});
