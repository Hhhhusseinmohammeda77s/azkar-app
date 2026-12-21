import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isShortRepetition,
  shouldUseProtectedReading,
  scrollRatioFromOffset,
  offsetFromScrollRatio,
  toArabicDigits,
  targetOf,
  isReaderMode,
  wardKeyForCategory,
} from '../utils/readerMode.ts';

test('short repetition requires known count >= 3 and short text (single 220 limit)', () => {
  assert.equal(isShortRepetition(33, 40), true);
  assert.equal(isShortRepetition(100, 220), true);
  assert.equal(isShortRepetition(100, 221), false);
  assert.equal(isShortRepetition(1, 40), false);
  assert.equal(isShortRepetition(2, 40), false);
  assert.equal(isShortRepetition(33, 900), false);
  // العدد الفارغ لا يدخل السبحة أبداً — خطته مستقلة
  assert.equal(isShortRepetition(undefined, 40), false);
  assert.equal(isShortRepetition(Infinity, 40), false);
  assert.equal(isShortRepetition(NaN, 40), false);
});

test('protected reading until measured, then full-content fit decides', () => {
  // قبل اكتمال القياس: محمي دائماً، لا لمس كامل
  assert.equal(
    shouldUseProtectedReading({ count: 33, textLength: 40, contentHeight: 0, viewportHeight: 0 }),
    true,
  );
  assert.equal(
    shouldUseProtectedReading({ count: 33, textLength: 40, contentHeight: 300, viewportHeight: 0 }),
    true,
  );
  assert.equal(
    shouldUseProtectedReading({ count: 33, textLength: 40, contentHeight: NaN, viewportHeight: 600 }),
    true,
  );
  // مساواة الامتلاء التام محمية بهامش أمان؛ هامش كامل: سطح كامل
  assert.equal(
    shouldUseProtectedReading({ count: 33, textLength: 40, contentHeight: 600, viewportHeight: 600 }),
    true,
  );
  assert.equal(
    shouldUseProtectedReading({ count: 33, textLength: 40, contentHeight: 584, viewportHeight: 600 }),
    false,
  );
  assert.equal(
    shouldUseProtectedReading({ count: 33, textLength: 40, contentHeight: 601, viewportHeight: 600 }),
    true,
  );
  assert.equal(
    shouldUseProtectedReading({ count: undefined, textLength: 40, contentHeight: 100, viewportHeight: 600 }),
    true,
  );
  // Largest: fontScale كبير يحمي ولو اتسع القياس
  assert.equal(
    shouldUseProtectedReading({ count: 33, textLength: 40, contentHeight: 300, viewportHeight: 600, fontScale: 1.6 }),
    true,
  );
});

test('anchor ratio round-trips exactly, no cumulative drift', () => {
  assert.equal(scrollRatioFromOffset(0, 1000, 500), 0);
  assert.equal(scrollRatioFromOffset(250, 1000, 500), 0.5);
  assert.equal(scrollRatioFromOffset(9999, 1000, 500), 1);
  assert.equal(offsetFromScrollRatio(0.5, 1000, 500), 250);
  assert.equal(offsetFromScrollRatio(0, 1000, 500), 0);
  // دورات دخول/خروج بلا تمرير يدوي: الموضع ثابت
  let ratio = 0.5;
  for (let i = 0; i < 10; i++) {
    ratio = scrollRatioFromOffset(offsetFromScrollRatio(ratio, 1000, 500), 1000, 500);
  }
  assert.equal(ratio, 0.5);
});

test('arabic digits, target fallback, mode guard, ward keys', () => {
  assert.equal(toArabicDigits(9), '٩');
  assert.equal(toArabicDigits(31), '٣١');
  assert.equal(targetOf(33), 33);
  assert.equal(targetOf(undefined), 1);
  assert.equal(isReaderMode('sabha'), true);
  assert.equal(isReaderMode('pager'), false);
  assert.equal(wardKeyForCategory('أذكار الصباح'), 'ward:daily');
  assert.equal(wardKeyForCategory('أذكار المساء'), 'ward:daily');
  assert.equal(wardKeyForCategory('الأذكار بعد السلام من الصلاة'), 'ward:postPrayer');
});
