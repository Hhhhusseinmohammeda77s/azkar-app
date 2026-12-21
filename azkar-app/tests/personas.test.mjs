// اختبارات جولة شخصيات لجنة الجهاز (2026-12-21): سلوك نقي حيث أمكن،
// وهيكلية حيث الشاشة نفسها هي العقد. لا قياس تخطيط فعلي — الحسم على الجهاز.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  indexAfterModeSwitch, pageScrollOffsetForIndex, resolveReaderMode, wardKeyForCategory,
} from '../utils/readerMode.ts';
import { calculateStreakStrength, dayScore, isPartialDay } from '../utils/streakMath.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

// ─── تبديل الواجهة يهبط على التالي لا المكتمل ───
test('mode switch lands on next incomplete, wraps, stays when all done', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const targets = [3, 3, 3, 3];
  // الأم: خلّصت العاشر في الصفحة وبدّلت للمحراب فرجعت للمكتمل
  assert.equal(indexAfterModeSwitch({
    ids, targets, progress: { a: 3, b: 3 }, currentIndex: 1,
  }), 2);
  // النشط غير المكتمل يبقى مكانه (لا قفز عند التبديل وسط ذكر)
  assert.equal(indexAfterModeSwitch({
    ids, targets, progress: { a: 3, b: 1 }, currentIndex: 1,
  }), 1);
  // لا غير مكتمل بعده: التفاف لأول غير مكتمل
  assert.equal(indexAfterModeSwitch({
    ids, targets, progress: { b: 3, c: 3, d: 3 }, currentIndex: 3,
  }), 0);
  // الكل مكتمل: يبقى على النشط (لحظة الإتمام/المراجعة)
  assert.equal(indexAfterModeSwitch({
    ids, targets, progress: { a: 3, b: 3, c: 3, d: 3 }, currentIndex: 3,
  }), 3);
});

// ─── وضع محفوظ عبر صباح/مساء + هجرة المفاتيح القديمة ───
test('morning and evening share the saved reader mode, legacy keys migrate', () => {
  assert.equal(wardKeyForCategory('أذكار الصباح'), wardKeyForCategory('أذكار المساء'));
  assert.notEqual(wardKeyForCategory('أذكار النوم'), wardKeyForCategory('أذكار الصباح'));
  assert.equal(resolveReaderMode({ 'ward:daily': 'sabha' }, 'أذكار المساء'), 'sabha');
  // قبل التوحيد: سبحة صباحًا تظهر مساءً، واختلاف القديمين يفوز فيه الصباح
  assert.equal(resolveReaderMode({ 'ward:morning': 'sabha' }, 'أذكار المساء'), 'sabha');
  assert.equal(resolveReaderMode({ 'ward:evening': 'mihrab' }, 'أذكار الصباح'), 'mihrab');
  assert.equal(resolveReaderMode(
    { 'ward:morning': 'sabha', 'ward:evening': 'mihrab' }, 'أذكار المساء'), 'sabha');
  assert.equal(resolveReaderMode({}, 'أذكار الصباح'), 'safha');
  assert.equal(resolveReaderMode({ 'ward:sleep': 'mihrab' }, 'أذكار النوم'), 'mihrab');
});

// ─── بحث الصفحة: إزاحة دقيقة لا تقدير يقصّ رأس البطاقة ───
test('page scroll offset is exact from measured heights, null when unmeasured', () => {
  // بطاقة أولى طويلة ٦٠٠، حشوة/فجوة ١٦: قمة الثانية ٦٣٢، الإزاحة ٦١٦
  assert.equal(pageScrollOffsetForIndex([600, 400], 1, 16, 16), 616);
  assert.equal(pageScrollOffsetForIndex([600], 0, 16, 16), 0);
  assert.equal(pageScrollOffsetForIndex([undefined, 400], 1, 16, 16), null);
  assert.equal(pageScrollOffsetForIndex([600, undefined], 2, 16, 16), null);
  const page = read('components/reader/PageMode.tsx');
  assert.match(page, /pageScrollOffsetForIndex\(/);
  assert.ok(!page.includes('viewPosition: 0.05'), 'no estimated 0.05 landing');
});

// ─── مؤشر استمرار يصل ١٠٠، والنوم داخل الحساب ───
const full = { morning: true, evening: true, sleep: false };
const historyOf = (today, entries) => {
  const history = {};
  for (const [daysAgo, record] of entries) {
    const date = new Date(`${today}T12:00:00`);
    date.setDate(date.getDate() - daysAgo);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    history[key] = record;
  }
  return history;
};

test('strength reaches 100 after 28 full days (old formula capped ~64)', () => {
  const today = '2026-12-21';
  const entries = Array.from({ length: 28 }, (_, i) => [i, full]);
  assert.equal(calculateStreakStrength(historyOf(today, entries), today, '2026-01-01'), 100);
});

test('strength: sleep counts, first ward never zeroes, today does not drag down', () => {
  const today = '2026-12-21';
  assert.equal(dayScore({ morning: false, evening: false, sleep: true }), 0.25);
  assert.equal(dayScore({ morning: true, evening: true, sleep: true }), 1);
  assert.equal(isPartialDay({ morning: false, evening: false, sleep: true }), true);
  // جديد أتمّ ورد النوم أول يوم: ٢٥ لا صفر
  assert.equal(calculateStreakStrength(
    historyOf(today, [[0, { morning: false, evening: false, sleep: true }]]),
    today, today), 25);
  // جديد أتمّ الصباح فقط: ٥٠ لا صفر (الأم بعد صباح كامل)
  assert.equal(calculateStreakStrength(
    historyOf(today, [[0, { morning: true, evening: false, sleep: false }]]),
    today, today), 50);
  // قديم مواظب واليوم جارٍ لم يكتمل: لا هبوط صباحي
  const entries = Array.from({ length: 27 }, (_, i) => [i + 1, full]);
  assert.equal(calculateStreakStrength(historyOf(today, entries), today, '2026-01-01'), 100);
  // يوم فائت واحد بين مواظبة: ينخفض قليلًا ولا يصفّر
  const withMiss = entries.filter(([daysAgo]) => daysAgo !== 3);
  const value = calculateStreakStrength(historyOf(today, withMiss), today, '2026-01-01');
  assert.ok(value > 85 && value < 100, `one miss -> ${value}`);
});

// ─── زر إنشاء/حفظ فئة يعمل بالضغط والقائمة تتحدث فورًا ───
test('custom category create/save buttons read controlled input in both screens', () => {
  for (const rel of ['app/custom-group/[groupId].tsx', 'app/group/[groupId].tsx']) {
    const src = read(rel);
    assert.match(src, /value=\{createCategoryTitle\}/, rel);
    assert.match(src, /onPress=\{\(\) => handleCreateCustomCategory\(createCategoryTitle\)\}/, rel);
    assert.match(src, /value=\{renameCategoryTitle\}/, rel);
    assert.match(src, /handleRenameCategory\(showRenameCategoryModal\.id, renameCategoryTitle\)/, rel);
    assert.ok(!src.includes('handleRenameCategory(showRenameCategoryModal.id, showRenameCategoryModal.title)'),
      `${rel}: save must not pass the old title`);
    assert.ok(!src.includes('handleCreateCustomCategory(searchQuery)'), rel);
  }
  const custom = read('app/custom-group/[groupId].tsx');
  assert.ok(!/onPress=\{\(\) => setShowCreateCategoryModal\(false\)\}\s*\n\s*style=\{styles\.modalActionConfirm\}/.test(custom),
    'create button must not only close');
  // اعتماديات القوائم تشمل البيانات لا الدوال الثابتة وحدها
  assert.match(custom, /\[getCustomCategoriesInGroup, groupId, categories\]/);
  assert.match(custom, /\[getCategoryRefsInGroup, groupId, customGroups\]/);
  const group = read('app/group/[groupId].tsx');
  assert.match(group, /\[getAllCategoriesInBuiltinGroup, groupId, customCategories, builtinGroupRefs\]/);
});

// ─── رقم ظاهر في سبحة محمية + رقم الإكمال باقٍ ───
test('protected sabha count bar always carries the number', () => {
  const src = read('components/reader/TasbihMode.tsx');
  assert.match(src, /اضغط للعدّ · \$\{formatCountArabic\(currentCount, target, known\)\}/);
  assert.match(src, /اكتمل — \$\{formatCountArabic\(currentCount, target, known\)\}/);
  // الدائرة تُبقي الرقم المبلوغ (١٠٠) لا كلمة مكتمل وحدها
  assert.match(src, /\{known \? toArabicDigits\(currentCount\) : isCompleted \? 'مكتمل' : '—'\}/);
  assert.ok(!src.includes('وضع قراءة محمي'), 'gentler hint wording');
});

// ─── لحظة إتمام + تراجع Dock لا يبقى حيًا بعدها ───
test('completion moment: تقبّل الله, home/review, dock undo gated', () => {
  const src = read('app/athkar/[category].tsx');
  assert.match(src, /تقبّل الله منك/);
  assert.match(src, /العودة إلى الرئيسية/);
  assert.match(src, /مراجعة الورد/);
  assert.match(src, /const canUndo = !allCompleted && canUndoReceipt/);
  // تظهر عند الانتقال فقط لا عند دخول مكتمل للمراجعة
  assert.match(src, /shouldAnnounceWardCompletion\(prev \? prev\.value : null, allCompleted/);
});

// ─── إحصاءات لا تصفّر: تقدم جزئي ونوم وبطاقة اليوم ───
test('dashboard acknowledges today progress and sleep instead of zeroing', () => {
  const src = read('app/(tabs)/dashboard.tsx');
  assert.match(src, /hasTodayProgress/);
  assert.match(src, /if \(!hasHistory && !hasTodayProgress\)/);
  assert.match(src, /أتممت اليوم:/);
  assert.match(src, /ورد النوم داخل حساب اليوم/);
  assert.match(src, /moon-outline/, 'sleep capsule row is a moon, not ن (Monday collision)');
});

// ─── سماح يُعلَن ويُردّ، وتأكيد قبل إصلاح أمس ───
test('grace consumption is announced, repair returns grace and confirms first', () => {
  const store = read('store/useStreakStore.ts');
  assert.match(store, /graceNoticeFor: missedDate/);
  assert.match(store, /graceUsedDates: get\(\)\.graceUsedDates\.filter\(\(date\) => date !== yesterday\)/);
  assert.match(store, /graceUsedForYesterday/);
  const dash = read('app/(tabs)/dashboard.tsx');
  assert.match(dash, /حُمِيت سلسلتك بيوم السماح/);
  assert.match(dash, /Alert\.alert\('إصلاح الأمس؟'/);
  assert.match(dash, /window\.confirm\(message\)/);
  const home = read('app/(tabs)/index.tsx');
  assert.match(home, /حُمِيت سلسلتك: استُخدم يوم سماح/);
});

// ─── تخطي بلا حساب أوضح + تناقض تذكير ───
test('guest start is a big first button; fresh reminders honestly off', () => {
  const login = read('app/auth/login.tsx');
  assert.match(login, /ابدأ بدون حساب/);
  assert.ok(login.indexOf('ابدأ بدون حساب') < login.indexOf('تسجيل الدخول'),
    'guest button before login submit');
  assert.ok(!login.includes('تخطي، واستخدام التطبيق بدون حساب'));
  const settings = read('store/useSettingsStore.ts');
  assert.match(settings, /morningEnabled: false,\s*\n\s*eveningEnabled: false,/);
  const home = read('app/(tabs)/index.tsx');
  assert.match(home, /تذكير \$\{nextWard\.title\} مفعّل الساعة \$\{reminderTime\}/);
  assert.match(home, /تذكير \$\{nextWard\.title\} غير مفعّل/);
});
