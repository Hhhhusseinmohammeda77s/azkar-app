// اختبارات لجنة الجهاز (2026-12-21): سلوك الأرقام + هيكل يمنع انحدار
// الانعكاس المزدوج RTL وبطاقة الفئة المنكمشة وتداخل ص/م وقصّ رأس القارئ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  formatArabicNumber,
  formatFractionArabic,
  formatPercentArabic,
  toArabicDigits,
} from '../utils/arabicNumbers.ts';
import { pluralize } from '../utils/pluralize.ts';
import { formatCountArabic } from '../utils/readerMode.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

function tsxFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = join(dir, name);
    return statSync(join(root, rel)).isDirectory()
      ? tsxFiles(rel)
      : name.endsWith('.tsx') ? [rel] : [];
  });
}

// ─── سلوك: نظام أرقام واحد ───
test('arabic digits: display numbers are eastern, text untouched', () => {
  assert.equal(toArabicDigits(1234567890), '١٢٣٤٥٦٧٨٩٠');
  assert.equal(toArabicDigits('04:00'), '٠٤:٠٠');
  assert.equal(formatArabicNumber(31), '٣١');
  assert.equal(formatArabicNumber(Number.NaN), '—');
});

test('fractions and percents read unambiguously in RTL', () => {
  assert.equal(formatFractionArabic(2, 31), '٢ من ٣١');
  assert.equal(formatPercentArabic(57), '٥٧ بالمئة');
  assert.equal(formatCountArabic(0, 3, true), '٠ من ٣');
});

test('pluralize speaks the same digit system everywhere', () => {
  const forms = { one: 'ذكر', two: 'ذكران', few: 'أذكار', many: 'ذكرًا' };
  assert.equal(pluralize(1, forms), '١ ذكر');
  assert.equal(pluralize(2, forms), '٢ ذكران');
  assert.equal(pluralize(13, forms), '١٣ ذكرًا');
  assert.equal(pluralize(0, forms), '٠ ذكرًا');
});

// ─── هيكل: لا انعكاس مزدوج تحت forceRTL ───
test('no row-reverse anywhere: row already starts at the right under forceRTL', () => {
  const offenders = [...tsxFiles('app'), ...tsxFiles('components')]
    .filter((rel) => read(rel).includes("'row-reverse'"));
  assert.deepEqual(offenders, []);
});

test('settings: no physical textAlign right (paste input is auto now)', () => {
  // إعادة تصميم الإعدادات: حتى خانة اللصق صارت auto — لا يمين فيزيائي أصلاً.
  const lines = read('app/(tabs)/settings.tsx').split('\n')
    .filter((line) => line.includes("textAlign: 'right'"));
  assert.equal(lines.length, 0);
});

test('dashboard/weekly: no flex-end-as-right or left-aligned Arabic text', () => {
  for (const rel of ['app/(tabs)/dashboard.tsx', 'app/weekly-stats.tsx']) {
    const src = read(rel);
    assert.ok(!src.includes("textAlign: 'left'"), rel);
    assert.ok(!/alignItems: 'flex-end'/.test(src.replace(/chart: \{[^}]*\}/, '')), rel);
  }
});

// ─── هيكل: بطاقة الفئة وبطاقة المجموعة لا تنكمشان ───
test('CategoryCard container flexes inside its row wrapper', () => {
  const src = read('components/ui/CategoryCard.tsx');
  assert.match(src, /cardContainer: \{\s*\n(\s*\/\/[^\n]*\n)*\s*flex: 1,/);
  assert.match(src, /cardWrapper: \{[^}]*flexDirection: 'row'/);
});

test('GroupCard is full width of its half-width container (not 48% of 48%)', () => {
  const src = read('components/ui/GroupCard.tsx');
  assert.match(src, /cardContainer: \{\s*\n\s*width: '48%',/);
  const card = src.match(/card: \{([\s\S]*?)\n  \},/)[1];
  assert.match(card, /width: '100%'/);
  assert.ok(!card.includes("width: '48%'"));
});

// ─── هيكل: ص/م مكدّسة وكبسولات متساوية ───
test('week capsules grid 4+3 under 480dp and ص/م stack inside the capsule', () => {
  const src = read('app/(tabs)/dashboard.tsx');
  // سبع في صف قصّت «مكتمل» عند ٣٢٠/٣٦٠ (جولة ثانية): شبكة ٤ أعمدة بسقف عرض.
  assert.match(src, /weekCapsuleGrid: \{ flexBasis: '23%', flexGrow: 1, maxWidth: '23\.8%' \}/);
  assert.match(src, /windowWidth < 480 \? styles\.weekCapsuleGrid/);
  assert.match(src, /wardStatusRow: \{ flexDirection: 'column'/);
  assert.ok(!src.includes("wardStatus}>·<"), 'separator removed when stacked');
});

// ─── هيكل: رأس القارئ لا يقصّ العنوان ───
test('reader header: mode button shows mode name only, tighter padding', () => {
  const src = read('components/reader/ProgressHeader.tsx');
  assert.ok(!src.includes('العرض: {modeInfo'), 'visible prefix removed');
  assert.match(src, /accessibilityLabel=\{`العرض: /, 'full label kept for TalkBack');
  assert.match(src, /wrap: \{ height: 72, paddingHorizontal: spacing\.md/);
});

// ─── هيكل: فيض ٣٢٠ ───
test('320dp guards: time button wraps, auth input can shrink, tab label lineHeight', () => {
  // حقل الوقت النصي استُبدل بزر منتقي نظامي؛ حرّاس ٣٢٠ الآن الالتفاف والهدف ٤٨.
  const settings = read('app/(tabs)/settings.tsx');
  assert.match(settings, /timeButton: \{[\s\S]*?minHeight: 48, minWidth: 88/);
  assert.match(settings, /boundControls: \{ direction: 'rtl', flexDirection: 'row', flexWrap: 'wrap'/);
  for (const rel of ['app/auth/login.tsx', 'app/auth/signup.tsx']) {
    assert.match(read(rel), /input: \{\s*\n\s*flex: 1,\s*\n\s*minWidth: 0,/, rel);
  }
  assert.match(read('app/(tabs)/_layout.tsx'), /labelHeight = Math\.ceil\(LABEL_LINE_HEIGHT \* effectiveScale\) \+ 4/);
});

test('view-mode sheet shows a scroll affordance and compact cards', () => {
  const src = read('components/reader/ViewModeSheet.tsx');
  assert.match(src, /showsVerticalScrollIndicator=\{true\}/);
  assert.match(src, /card: \{\s*\n\s*minHeight: 64,/);
});
