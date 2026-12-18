import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  VERSE_MARKER_VARIANT,
  splitVerseMarkerText,
} from '../utils/verseMarker.ts';

const MARKER = '۝';
const joinSegments = (segments) => segments.map(({ text }) => text).join('');
const hideExpected = (text) => text.replace(/۝(?=[٠-٩])/g, '');

test('the owner-selectable default is hide', () => {
  assert.equal(VERSE_MARKER_VARIANT, 'hide');
  assert.equal(
    joinSegments(splitVerseMarkerText(`before${MARKER}١٢٣after`)),
    'before١٢٣after',
  );
});

test('amiri joins back to the original and keeps each full marker in one segment', () => {
  const source = `﴿${MARKER}٧﴾ / ${MARKER}٤٢ / ${MARKER}٢٨٦`;
  const segments = splitVerseMarkerText(source, 'amiri');
  assert.equal(joinSegments(segments), source);
  assert.deepEqual(
    segments.filter(({ isVerseMarker }) => isVerseMarker).map(({ text }) => text),
    [`${MARKER}٧`, `${MARKER}٤٢`, `${MARKER}٢٨٦`],
  );
});

test('hide removes only the marker and preserves one-, two-, and three-digit numbers', () => {
  for (const digits of ['٧', '٤٢', '٢٨٦']) {
    const source = `before${MARKER}${digits}after`;
    const segments = splitVerseMarkerText(source, 'hide');
    assert.equal(joinSegments(segments), `before${digits}after`);
    assert.equal(joinSegments(segments), hideExpected(source));
    assert.ok(segments.every(({ isVerseMarker }) => !isVerseMarker));
  }
});

test('both variants preserve text inside and outside Quran brackets', () => {
  const source = `outside${MARKER}٩ ﴿inside${MARKER}١٠﴾ outside${MARKER}١٢٣`;
  assert.equal(joinSegments(splitVerseMarkerText(source, 'amiri')), source);
  assert.equal(joinSegments(splitVerseMarkerText(source, 'hide')), hideExpected(source));
});

test('non-matching marks are retained, including marks before spaces and other digits', () => {
  const cases = [
    MARKER,
    `text${MARKER}`,
    `${MARKER} ١٢٣`,
    `${MARKER}123`,
    `${MARKER}۱۲۳`,
    `${MARKER}${MARKER}١`,
    `١٢٣${MARKER}text`,
  ];
  for (const source of cases) {
    assert.equal(joinSegments(splitVerseMarkerText(source, 'amiri')), source);
    assert.equal(joinSegments(splitVerseMarkerText(source, 'hide')), hideExpected(source));
  }
  assert.equal(joinSegments(splitVerseMarkerText('', 'amiri')), '');
  assert.equal(joinSegments(splitVerseMarkerText('', 'hide')), '');
});

test('repeated calls are pure and return equivalent independent results', () => {
  const source = `start${MARKER}١middle${MARKER}٢٣end`;
  const first = splitVerseMarkerText(source, 'amiri');
  const second = splitVerseMarkerText(source, 'amiri');
  assert.notEqual(first, second);
  assert.deepEqual(first, second);
  assert.equal(joinSegments(first), source);
  assert.equal(joinSegments(second), source);
});

test('all 123 source-data markers round-trip in amiri and lose only U+06DD in hide', () => {
  const data = JSON.parse(readFileSync(new URL('../data/azkar_obj.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(data));

  let markerCount = 0;
  let rowsWithMarkers = 0;
  const digitLengths = { 1: 0, 2: 0, 3: 0 };

  for (const { zekr } of data) {
    if (typeof zekr !== 'string') continue;
    const matches = [...zekr.matchAll(/۝([٠-٩]+)/g)];
    if (matches.length === 0) continue;
    rowsWithMarkers += 1;
    markerCount += matches.length;
    for (const match of matches) digitLengths[match[1].length] += 1;

    const amiri = splitVerseMarkerText(zekr, 'amiri');
    assert.equal(joinSegments(amiri), zekr);
    assert.equal(
      amiri.filter(({ isVerseMarker }) => isVerseMarker).length,
      matches.length,
    );

    const hidden = splitVerseMarkerText(zekr, 'hide');
    assert.equal(joinSegments(hidden), hideExpected(zekr));
    assert.ok(!joinSegments(hidden).includes(MARKER));
  }

  assert.equal(markerCount, 123);
  assert.equal(rowsWithMarkers, 29);
  assert.deepEqual(digitLengths, { 1: 94, 2: 4, 3: 25 });
});
