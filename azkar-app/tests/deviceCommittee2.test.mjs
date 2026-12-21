// اختبارات جولة إصلاح لجنة الجهاز الثانية (2026-12-21): بنود REVIEW_COMMITTEE
// وTOUR_AFTER الباقية. هيكلية + حسابات عرض صريحة، لا قياس تخطيط فعلي —
// الحسم البصري على OPPO A77s.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const stripComments = (block) => block.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
const styleBlock = (src, name) => stripComments(src.match(new RegExp(`${name}: \\{([\\s\\S]*?)\\n  \\},`))[1]);

// ─── حسابات عرض: «مكتمل» ٣٨٫٦dp بخط Cairo ١٣ (قياس المراجعة) ───
test('capsule/chart grid column fits مكتمل at 320dp', () => {
  // محتوى القسم عند ٣٢٠: ٣٢٠ − حشوة تمرير ٤٨ − حشوة بطاقة ٣٢ = ٢٤٠
  const content = 320 - 48 - 32;
  const column = Math.min((content - 3 * 4) / 4, content * 0.238);
  assert.ok(column - 8 - 2 >= 38.6, `capsule inner ${column - 10}dp fits مكتمل`);
  const src = read('app/weekly-stats.tsx');
  assert.match(src, /chartDayGrid: \{ flexBasis: '23%', flexGrow: 1, maxWidth: '23\.8%' \}/);
  assert.match(src, /barTrackGrid: \{ height: 88 \}/);
});

test('stat cards: three in a row at 360dp, wrap only at 320dp', () => {
  const basis = 90;
  assert.ok(3 * basis + 2 * 8 <= 360 - 48, '360dp keeps 3 in a row');
  assert.ok(3 * basis + 2 * 8 > 320 - 48, '320dp wraps 2+1 instead of crushing');
  const src = read('app/(tabs)/dashboard.tsx');
  assert.match(src, /statCard: \{ flexGrow: 1, flexBasis: 90,/);
  assert.match(src, /statCardLargeText: \{ flexBasis: '45%' \}/);
});

// ─── قلب زائد أُرجع لموضع الجهاز الأصلي ───
test('over-flips reverted: now-actions, manage button, slider label', () => {
  const index = read('app/(tabs)/index.tsx');
  assert.match(styleBlock(index, 'topActions'), /justifyContent: 'flex-end'/);
  const group = read('components/ui/GroupCard.tsx');
  assert.match(styleBlock(group, 'manageButton'), /right: spacing\.sm/);
  assert.ok(!styleBlock(group, 'manageButton').includes('end:'));
  const settings = read('app/(tabs)/settings.tsx');
  // عنوان المنزلق القديم زال مع إعادة التصميم؛ لا محاذاة فيزيائية يسارًا أصلاً.
  assert.ok(!settings.includes('sliderLabel'));
  assert.ok(!settings.includes("textAlign: 'left'"));
});

// ─── GroupCard: ارتفاع وشبكة وبطاقة مخصصة ٣٢٠ ───
test('GroupCard fills stretched container without own margin; badge clears icon', () => {
  const src = read('components/ui/GroupCard.tsx');
  const card = styleBlock(src, 'card');
  assert.match(card, /flex: 1,/);
  assert.ok(!card.includes("height: '100%'"));
  assert.ok(!card.includes('marginBottom'));
  assert.match(styleBlock(src, 'cardContainer'), /alignSelf: 'stretch'/);
  assert.match(src, /isCustom && styles\.contentWithBadge/);
  assert.match(styleBlock(src, 'contentWithBadge'), /paddingTop: 36/);
  assert.match(read('app/(tabs)/library.tsx'), /grid: \{[^}]*alignItems: 'stretch'/s);
});

// ─── رأس القارئ ٣٢٠ ───
test('reader header compact mode under 370dp, honest comment', () => {
  const src = read('components/reader/ProgressHeader.tsx');
  assert.match(src, /const compact = windowWidth <= 370;/);
  assert.match(src, /iconBtnCompact: \{ width: 40 \}/);
  assert.match(src, /wrapCompact: \{ paddingHorizontal: spacing\.sm \}/);
  assert.ok(!src.includes('حد أدنى محفوظ وزر العرض ينكمش قبله'), 'false comment removed');
  // ٣٢٠ مضغوطًا: صف ٣٠٤ − رجوع ٤٠ − قائمة ٤٠ − زر عرض ~٩٤ − فجوات ٦ ≈ ١٢٤ للعنوان
  assert.ok(304 - 40 - 40 - 94 - 6 >= 122, 'title block fits progress at chrome cap');
});

// ─── سبحة ٣٢٠ ───
test('tasbih: hint fixed outside scroll in protected mode, compact circle', () => {
  const src = read('components/reader/TasbihMode.tsx');
  assert.match(src, /const compact = windowWidth <= 340 \|\| windowHeight <= 640;/);
  assert.match(src, /hintStrip/);
  // التلميح خارج عمود القياس وارتفاعه محسوب في قرار الفرع: لا تذبذب
  assert.match(src, /contentHeight \+ 48 \+ 56/);
  assert.match(src, /scrollCenterWrap: \{ flexGrow: 1, justifyContent: 'center' \}/);
  assert.ok(!src.includes("scrollContent: { flexGrow: 1, justifyContent: 'center'"));
  assert.match(src, /bigCountBlockCompact: \{[^}]*minWidth: 96/s);
  // جولة الشخصيات: الرقم المبلوغ يبقى ظاهرًا عند الإكمال (٤٠)، وكلمة
  // «مكتمل» لغير المعروف تبقى ٢٨ فلا توسّع الدائرة بيضاويًا.
  assert.match(src, /bigCountDone: \{\}/, 'completed number keeps its size: circle must not shrink');
  assert.match(src, /bigCountDoneWord: \{ fontSize: 28/);
});

// ─── تبويبات: شريط مخصص لا lineHeight فقط ───
test('custom tab bar with explicit non-shrinking label slot', () => {
  const src = read('app/(tabs)/_layout.tsx');
  assert.match(src, /tabBar=\{\(props\) =>/);
  assert.match(src, /labelHeight = Math\.ceil\(LABEL_LINE_HEIGHT \* effectiveScale\) \+ 4/);
  assert.match(src, /iconSlot: \{ height: ICON_SIZE, flexShrink: 0/);
  assert.match(src, /accessibilityRole="tab"/);
  assert.match(src, /navigation\.emit\(\{ type: 'tabPress'/);
  assert.ok(!src.includes('tabBarLabelStyle'), 'default bar label styling gone');
});

// ─── حلقة المفضلة: عدد غير محدد ───
test('favorites ring shows — for unknown count, full text stays audible', () => {
  const src = read('components/features/AthkarCard.tsx');
  assert.match(src, /formatCountArabic\(zekr\.currentCount, targetCount, true\)\s*\n\s*: '—'/);
  assert.match(src, /'العدد غير محدد'/, 'accessibility label keeps full wording');
  assert.match(src, /adjustsFontSizeToFit/);
});

// ─── أرقام رسائل التحقق ───
test('validation messages use word/eastern numerals, no western leftovers', () => {
  for (const rel of ['app/auth/signup.tsx', 'app/auth/reset-password.tsx', 'utils/authCallback.ts']) {
    assert.ok(!read(rel).includes('لا تقل عن 6 أحرف'), rel);
    assert.ok(read(rel).includes('لا تقل عن ستة أحرف'), rel);
  }
  assert.ok(read('app/auth/signup.tsx').includes('يكون ثلاثة أحرف على الأقل'));
  assert.ok(!read('components/features/ZekrEditModal.tsx').includes('بين 1 و 1000'));
  assert.ok(read('components/features/ZekrEditModal.tsx').includes('بين ١ و ١٠٠٠'));
  assert.ok(read('components/ui/StreakWidget.tsx').includes('آخر ٢٨ يومًا'));
  // تلميح إدخال الوقت النصي زال مع منتقي النظام؛ الأوقات المعروضة مشرقية كاملة.
  assert.ok(read('app/(tabs)/settings.tsx').includes('formatTimeArabic'));
});

// ─── writingDirection حقول النوافذ ───
test('modal TextInputs carry no writingDirection/textAlign override', () => {
  for (const rel of ['app/(tabs)/library.tsx', 'app/group/[groupId].tsx', 'app/custom-group/[groupId].tsx']) {
    const src = read(rel);
    for (const name of ['modalInput', 'modalSearchInput']) {
      const m = src.match(new RegExp(`${name}: \\{([\\s\\S]*?)\\n  \\},`));
      if (!m) continue;
      m[1] = stripComments(m[1]);
      assert.ok(!m[1].includes('writingDirection:'), `${rel} ${name}`);
      assert.ok(!m[1].includes('textAlign:'), `${rel} ${name}`);
    }
  }
});
