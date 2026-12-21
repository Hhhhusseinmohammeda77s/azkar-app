// اختبارات إصلاح أخير قبل تقرير اللجنة (2026-12-21): هبوط بحث بقياس
// فعلي، تذكير سُحب إذنه، بطاقة إتمام تراكب، دائرة سبحة ثابتة، تاريخ
// سماح عربي، وتصادم «ن». سلوك نقي حيث أمكن وهيكلية حيث الشاشة عقد.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pageLandingCorrection } from '../utils/readerMode.ts';
import { formatArabicDay } from '../utils/arabicNumbers.ts';
import { reminderStatus } from '../utils/reminderLabel.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

// ─── هبوط بحث: تصحيح من رأس البطاقة المرسومة فعلًا ───
test('landing correction aligns card head to viewport gap, settles within tolerance', () => {
  // آية الكرسي هبطت وسط البطاقة: رأسها ٩٢dp فوق المنفذ، الفجوة ١٦
  assert.deepEqual(
    pageLandingCorrection({ cardTop: 8, viewportTop: 100, currentOffset: 700, desiredGap: 16 }),
    { settled: false, offset: 592 },
  );
  // رأس ظاهر أسفل الفجوة (تقدير قصير لهدف عميق): يُدفع لأعلى القائمة
  assert.deepEqual(
    pageLandingCorrection({ cardTop: 300, viewportTop: 100, currentOffset: 2000, desiredGap: 16 }),
    { settled: false, offset: 2184 },
  );
  // مستقر ضمن التسامح
  assert.deepEqual(
    pageLandingCorrection({ cardTop: 117, viewportTop: 100, currentOffset: 592, desiredGap: 16 }),
    { settled: true, offset: 592 },
  );
  // لا إزاحة سالبة ولا قياس فاسد
  assert.equal(
    pageLandingCorrection({ cardTop: 0, viewportTop: 100, currentOffset: 50, desiredGap: 16 }).offset, 0);
  assert.equal(
    pageLandingCorrection({ cardTop: NaN, viewportTop: 100, currentOffset: 50, desiredGap: 16 }), null);
});

test('page mode measures rendered card repeatedly until stable, drag cancels', () => {
  const page = read('components/reader/PageMode.tsx');
  assert.match(page, /measureInWindow/);
  assert.match(page, /pageLandingCorrection\(/);
  assert.match(page, /PAGE_LANDING_STABLE_READINGS/);
  assert.match(page, /PAGE_LANDING_MAX_ATTEMPTS/);
  // لا تصحيح واحد يشترط قياس كل السابقات بعد اليوم
  assert.ok(!page.includes('correctedForRef'), 'one-shot correction removed');
  // سحب المستخدم يلغي الحلقة، وتصحيحها لا يُفسَّر قيادة مستخدم
  assert.match(page, /onScrollBeginDrag=\{\(\) => \{[\s\S]*?stopLanding\(\);/);
  assert.match(page, /!landing\.current && settledId\.current/);
  // هدف عميق غير مرسوم: خطوات باتجاهه من فهارس المرسوم، لا نفاد صامت
  assert.match(page, /Math\.max\(\.\.\.renderedIndexes\) < targetIndex/);
  assert.match(page, /scrollOffset\.current \+ step/);
  // ركلة قياس عند رسم بطاقة أثناء الهبوط
  assert.match(page, /if \(landing\.current\) kickLandingRef\.current\(\);/);
});

// ─── تذكير قديم سُحب إذنه ───
test('reminder status never claims on without granted permission', () => {
  assert.equal(reminderStatus(false, 'granted'), 'off');
  assert.equal(reminderStatus(false, null), 'off');
  assert.equal(reminderStatus(true, 'granted'), 'on');
  assert.equal(reminderStatus(true, 'denied'), 'no-permission');
  assert.equal(reminderStatus(true, 'undetermined'), 'no-permission');
  assert.equal(reminderStatus(true, null), 'checking');
  const home = read('app/(tabs)/index.tsx');
  assert.match(home, /Notifications\.getPermissionsAsync\(\)/);
  assert.match(home, /إذن الإشعارات غير ممنوح، فلن يصلك/);
  // إعادة فحص عند العودة من إعدادات النظام
  assert.match(home, /AppState\.addEventListener/);
});

// ─── بطاقة إتمام تراكب لا تقلّص القارئ ───
test('completion card overlays reader body instead of shrinking it', () => {
  const src = read('app/athkar/[category].tsx');
  assert.match(src, /bodyWrap: \{ flex: 1, position: 'relative' \}/);
  assert.match(src, /completionOverlay: \{\s*position: 'absolute'/);
  assert.match(src, /<View style=\{styles\.completionOverlay\}>\s*<CompletionCard/);
  // البطاقة نفسها بلا هوامش تدفق
  assert.ok(!/completionCard: \{\s*marginHorizontal/.test(src));
});

// ─── دائرة سبحة لا تنكمش عند الإكمال ───
test('sabha count box height fixed; completed number same size; target line fixed', () => {
  const src = read('components/reader/TasbihMode.tsx');
  assert.match(src, /bigCountDone: \{\}/);
  assert.match(src, /height: 72/);
  assert.match(src, /bigCountCompact: \{[^}]*height: 48/);
  // سطر هدف ثابت الصيغة، و«اكتمل» في سطر التسمية المحجوز
  assert.ok(!src.includes('— مكتمل`'), 'target line must not gain a wrapping suffix');
  assert.match(src, /isCompleted && known \? 'اكتمل' : 'العدّ الحالي'/);
});

// ─── إعلان سماح بتاريخ عربي ───
test('grace date is Arabic weekday/day/month, invalid falls back', () => {
  assert.equal(formatArabicDay('2026-12-20'), 'الأحد ٢٠ ديسمبر ٢٠٢٦');
  assert.equal(formatArabicDay('2026-12-21'), 'الإثنين ٢١ ديسمبر ٢٠٢٦');
  assert.equal(formatArabicDay('2024-02-29'), 'الخميس ٢٩ فبراير ٢٠٢٤');
  assert.equal(formatArabicDay('2026-02-30'), '٢٠٢٦-٠٢-٣٠');
  assert.equal(formatArabicDay('garbage'), 'garbage');
  for (const rel of ['app/(tabs)/index.tsx', 'app/(tabs)/dashboard.tsx']) {
    const src = read(rel);
    assert.match(src, /formatArabicDay\(graceNoticeFor\)/);
    // «هذا الشهر» كاذبة إن قُرئ الإعلان في الشهر التالي
    assert.ok(!src.includes('يوم سماح هذا الشهر عن يوم'), rel);
  }
});

// ─── تصادم «ن»: النوم هلال في كبسولة الإثنين ───
test('sleep capsule row is a moon icon, Monday keeps its ن alone', () => {
  const dash = read('app/(tabs)/dashboard.tsx');
  assert.match(dash, /'الإثنين': 'ن'/);
  assert.ok(!dash.includes('<Text style={styles.wardStatus}>ن</Text>'));
  assert.match(dash, /name="moon-outline"/);
  assert.match(dash, /أيقونة الهلال = النوم/);
});
