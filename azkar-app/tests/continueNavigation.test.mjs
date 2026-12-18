import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CONTINUE_MOMENTUM_FALLBACK_MS,
  CONTINUE_SCROLL_SETTLE_DELAY_MS,
  CONTINUE_VISIBLE_TEXT_THRESHOLD_DP,
  ContinueCardRegistry,
  ContinueScrollSettler,
  getContinueSlotContent,
  getContinueSlotHeight,
  getReservedContinueHeight,
  getVisibleTextHeight,
  isContinueTargetReadable,
  resolveContinueMeasurement,
  shouldOfferContinue,
} from '../utils/continueNavigation.ts';

const list = { x: 0, y: 100, width: 360, height: 500 };

test('measures only text inside the list and above the bottom bar', () => {
  const text = { x: 20, y: 450, width: 320, height: 180 };
  // List bottom is 600, bar top is 580: 130dp of text remains readable.
  assert.equal(getVisibleTextHeight(text, list, 580), 130);
});

test('clips text above and below the visible reading viewport', () => {
  const text = { x: 20, y: 540, width: 320, height: 100 };
  assert.equal(getVisibleTextHeight(text, list, 580), 40);
  assert.equal(getVisibleTextHeight({ ...text, y: 50 }, list, 580), 50);
  assert.equal(getVisibleTextHeight({ ...text, y: 590 }, list, 580), 0);
});

test('strictly below the 48dp threshold offers continue; exactly 48dp does not', () => {
  assert.equal(CONTINUE_VISIBLE_TEXT_THRESHOLD_DP, 48);
  assert.equal(shouldOfferContinue(47.99, 100), true);
  assert.equal(shouldOfferContinue(48, 100), false);
  assert.equal(shouldOfferContinue(100, 100), false);
  assert.equal(shouldOfferContinue(0, 100), true);
});

test('measurement uses the original zekr text height, not the clipped visible height', () => {
  const target = { id: 'target', handle: { zekrId: 'target' } };
  const result = resolveContinueMeasurement({
    textRect: { x: 20, y: 500, width: 320, height: 30 },
    listRect: list,
    bottomBarRect: { x: 0, y: 520, width: 360, height: 60 },
    target,
    generation: 7,
  });
  assert.equal(result.visibleTextHeight, 20);
  assert.equal(result.totalTextHeight, 30);
  assert.equal(shouldOfferContinue(result.visibleTextHeight, result.totalTextHeight), true);
  assert.equal(result.target, target);
  assert.equal(result.generation, 7);
  assert.equal(result.shouldRetry, false);
});

test('a fully visible 30dp text is near, while only 20dp visible offers continue', () => {
  assert.equal(shouldOfferContinue(30, 30), false);
  assert.equal(shouldOfferContinue(20, 30), true);
  assert.equal(shouldOfferContinue(29.99, 30), true);
});

test('description and padding cannot make fully clipped zekr text look visible', () => {
  // The zekr-only rect is above the viewport. Its former outer container could
  // still intersect the list through description/padding, but that is not text.
  const zekrOnlyText = { x: 20, y: -170, width: 320, height: 180 };
  assert.equal(getVisibleTextHeight(zekrOnlyText, list, 580), 0);
  assert.equal(shouldOfferContinue(0, zekrOnlyText.height), true);
});

test('screen-reader focus waits for a readable target, not just an existing card node', () => {
  assert.equal(isContinueTargetReadable(100, 100), true);
  assert.equal(isContinueTargetReadable(48, 100), true);
  assert.equal(isContinueTargetReadable(30, 30), true);
  assert.equal(isContinueTargetReadable(47.99, 100), false);
  assert.equal(isContinueTargetReadable(20, 30), false);
  assert.equal(isContinueTargetReadable(null, 100), false);
});

test('missing or malformed measurements fail open', () => {
  const text = { x: 0, y: 100, width: 100, height: 100 };
  assert.equal(getVisibleTextHeight(null, list, 580), null);
  assert.equal(getVisibleTextHeight(text, null, 580), null);
  assert.equal(getVisibleTextHeight(text, list, Number.NaN), null);
  assert.equal(getVisibleTextHeight({ ...text, width: 0 }, list, 580), null);
  assert.equal(getVisibleTextHeight(text, { ...list, height: -1 }, 580), null);
  assert.equal(shouldOfferContinue(null, 100), true);
  assert.equal(shouldOfferContinue(20, null), true);
  assert.equal(shouldOfferContinue(0, 0), true);
  assert.equal(shouldOfferContinue(Number.NaN, 100), true);
  assert.equal(shouldOfferContinue(-1, 100), true);
  assert.equal(shouldOfferContinue(100, Number.NaN), true);
});

test('a bar larger than the list is an unavailable measurement', () => {
  assert.equal(getVisibleTextHeight(
    { x: 0, y: 100, width: 100, height: 100 }, list, 90,
  ), null);
});

test('reserved height follows actual layout and can shrink when the font scale shrinks', () => {
  const normal = getContinueSlotHeight(1);
  assert.ok(normal >= 48);
  assert.ok(getContinueSlotHeight(3) > normal);
  assert.equal(getContinueSlotHeight(Number.NaN), normal);
  assert.equal(getContinueSlotHeight(0), normal);
  assert.equal(getReservedContinueHeight(90, 70, 1), 98);
  assert.equal(getReservedContinueHeight(40, 90, 1), 98);
  assert.equal(getReservedContinueHeight(90, 70, 1), getReservedContinueHeight(70, 90, 1));
  assert.ok(getReservedContinueHeight(0, 0, 3) > getReservedContinueHeight(0, 0, 1));
  assert.ok(getReservedContinueHeight(90, 70, 2) > getReservedContinueHeight(40, 40, 1));
});

test('continue slot is absent at zero progress and stable through full completion', () => {
  assert.equal(getContinueSlotContent({
    completedCount: 0, totalCount: 3, firstIncompleteId: 'first',
  }), 'none');
  assert.equal(getContinueSlotContent({
    completedCount: 1, totalCount: 3, firstIncompleteId: 'next',
  }), 'continue');
  assert.equal(getContinueSlotContent({
    completedCount: 3, totalCount: 3, firstIncompleteId: undefined,
  }), 'completed');
  assert.equal(getContinueSlotContent({
    completedCount: 0, totalCount: 0, firstIncompleteId: undefined,
  }), 'none');
});

test('card measurement ref is attached only around zekr segments, not description or padding', () => {
  const source = readFileSync(new URL('../components/features/AthkarCard.tsx', import.meta.url), 'utf8');
  const measuredContainer = source.match(/<View\s+ref=\{textRef\}[\s\S]*?<\/View>/)?.[0];
  assert.ok(measuredContainer, 'the zekr-only measured container must exist');
  assert.ok(!measuredContainer.includes('zekr.description'), 'description is outside the measured rect');
  assert.ok(!measuredContainer.includes('styles.textContent'), 'outer padding is outside the measured rect');
});

test('scroll settler never settles during a drag', async () => {
  let calls = 0;
  const settler = new ContinueScrollSettler(() => { calls += 1; });
  settler.beginDrag();
  settler.schedule();
  await new Promise((resolve) => setTimeout(resolve, 170));
  assert.equal(calls, 0);
  settler.endDrag(false);
  await new Promise((resolve) => setTimeout(resolve, 170));
  assert.equal(calls, 1);
  settler.cancel();
});

test('momentum delays the decision until scrolling actually stops', async () => {
  let calls = 0;
  const settler = new ContinueScrollSettler(() => { calls += 1; });
  settler.beginDrag();
  settler.endDrag(true);
  await new Promise((resolve) => setTimeout(resolve, 170));
  assert.equal(calls, 0);
  settler.endMomentum();
  await new Promise((resolve) => setTimeout(resolve, 170));
  assert.equal(calls, 1);
  settler.cancel();
});

test('new layout invalidates the previous pending measurement', async () => {
  let calls = 0;
  const settler = new ContinueScrollSettler(() => { calls += 1; });
  settler.schedule();
  settler.schedule();
  await new Promise((resolve) => setTimeout(resolve, 170));
  assert.equal(calls, 1);
  settler.cancel();
});

test('every scheduling source is gated by the same settler during drag and momentum', async () => {
  let calls = 0;
  const settler = new ContinueScrollSettler(() => { calls += 1; });
  settler.schedule(); // focus or target effect
  settler.beginDrag();
  settler.schedule(); // target text layout while dragging
  settler.schedule(); // list or bottom-bar layout while dragging
  settler.retry(); // failed native measurement while dragging
  await new Promise((resolve) => setTimeout(resolve, CONTINUE_SCROLL_SETTLE_DELAY_MS + 30));
  assert.equal(calls, 0);
  settler.endDrag(true);
  settler.schedule(); // recycled cell layout during fling
  await new Promise((resolve) => setTimeout(resolve, CONTINUE_SCROLL_SETTLE_DELAY_MS + 30));
  assert.equal(calls, 0);
  settler.endMomentum();
  settler.retry(); // retry is also a settler-gated scheduling source
  await new Promise((resolve) => setTimeout(resolve, CONTINUE_SCROLL_SETTLE_DELAY_MS + 30));
  assert.equal(calls, 1);
  settler.cancel();
});

test('all screen scheduling and retry paths use the settler measurement gateway', () => {
  const source = readFileSync(new URL('../app/athkar/[category].tsx', import.meta.url), 'utf8');
  assert.ok(!source.includes('scheduleContinueMeasurement'));
  assert.ok(!source.includes('setContinueNear'));
  assert.ok(!source.includes('measurementTimerRef'));
  assert.ok(source.includes('settler.retry()'));
  assert.ok(source.includes('() => performContinueMeasurementRef.current()'));
  assert.ok(source.includes('requestContinueMeasurement();'));
  assert.ok(source.includes('scrollSettlerRef.current?.observeMomentumOffset()'));
});

test('stable card callbacks preserve memoization and detect recycled measurement handles', () => {
  let currentTarget = 'first';
  const registry = new ContinueCardRegistry(() => {});
  const firstRef = registry.getRef('first');
  const recycledRef = registry.getRef('second');
  assert.equal(firstRef, registry.getRef('first'));
  const measuredHandle = { zekrId: 'first' };
  firstRef(measuredHandle);
  registry.set('first', null);
  recycledRef({ zekrId: 'second' });
  assert.equal(registry.isCurrent('first', measuredHandle), false);
  assert.equal(registry.isCurrent(currentTarget, registry.get(currentTarget)), false);
  currentTarget = 'second';
  assert.equal(registry.isCurrent(currentTarget, registry.get(currentTarget)), true);
  firstRef({ zekrId: 'first' });
  assert.equal(registry.isCurrent('second', registry.get('second')), true);
});

test('motion generation invalidates an in-flight measurement before it can commit', () => {
  let generation = 0;
  let calls = 0;
  const settler = new ContinueScrollSettler(() => { calls += 1; }, () => { generation += 1; });
  const startedAtGeneration = generation;
  settler.beginDrag();
  assert.notEqual(generation, startedAtGeneration);
  assert.equal(settler.isMoving(), true);
  settler.endDrag(true);
  assert.equal(settler.isMoving(), true);
  settler.observeMomentumOffset();
  settler.endMomentum();
  assert.equal(settler.isMoving(), false);
  assert.equal(calls, 0);
  settler.cancel();
});

test('continuing momentum offsets postpone the edge fallback', async () => {
  let calls = 0;
  const settler = new ContinueScrollSettler(() => { calls += 1; });
  settler.beginDrag();
  settler.endDrag(true);
  await new Promise((resolve) => setTimeout(resolve, 500));
  settler.observeMomentumOffset();
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(calls, 0, 'old release-time fallback must not fire during continued scrolling');
  await new Promise((resolve) => setTimeout(resolve, CONTINUE_MOMENTUM_FALLBACK_MS + CONTINUE_SCROLL_SETTLE_DELAY_MS - 350));
  assert.equal(calls, 1);
  settler.cancel();
});

test('momentum-begin gates a pending decision even when end-drag velocity was zero', async () => {
  let calls = 0;
  const settler = new ContinueScrollSettler(() => { calls += 1; });
  settler.beginDrag();
  settler.endDrag(false);
  settler.beginMomentum();
  await new Promise((resolve) => setTimeout(resolve, CONTINUE_SCROLL_SETTLE_DELAY_MS + 30));
  assert.equal(calls, 0);
  settler.endMomentum();
  await new Promise((resolve) => setTimeout(resolve, CONTINUE_SCROLL_SETTLE_DELAY_MS + 30));
  assert.equal(calls, 1);
  settler.cancel();
});

test('a missing momentum-end event resolves through the bounded fallback', async () => {
  let calls = 0;
  const settler = new ContinueScrollSettler(() => { calls += 1; });
  settler.beginDrag();
  settler.endDrag(true);
  await new Promise((resolve) => setTimeout(resolve, CONTINUE_MOMENTUM_FALLBACK_MS + CONTINUE_SCROLL_SETTLE_DELAY_MS + 40));
  assert.equal(calls, 1);
  settler.cancel();
});

test('cancel prevents a stale callback after unmount or focus loss', async () => {
  let calls = 0;
  const settler = new ContinueScrollSettler(() => { calls += 1; });
  settler.schedule();
  settler.cancel();
  await new Promise((resolve) => setTimeout(resolve, 170));
  assert.equal(calls, 0);
});
