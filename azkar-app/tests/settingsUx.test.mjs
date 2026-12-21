// اختبارات سلوك لإعدادات «غرفة ضبط اليوم» بتعديلات الجولة ٣:
// حدود مشتركة ذرّية، سلّم أسبقية، حفظ نية، حالة صادقة، تذكير قادم فعلي.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  daySegments, describeOccurrence, formatTimeArabic, isContinuousDay, isDayChain,
  momentAtMinutes, moveMomentBoundary, nextArrivingReminder, nextMoment,
  nextReminderOccurrence, reminderState, resolveThemeLadder, shiftMomentBoundary,
  stepFontSize,
} from '../utils/settingsUx.ts';

const WINDOWS = {
  morning: ['04:00', '11:00'],
  day: ['11:00', '15:30'],
  evening: ['15:30', '21:00'],
  night: ['21:00', '04:00'],
};

test('moving one boundary moves both neighbours atomically (old editor bug)', () => {
  // المحرر القديم غيّر خانة واحدة فرفض المحرك كل شيء؛ الآن الطرفان معًا.
  const moved = moveMomentBoundary(WINDOWS, 'morning', 'end', 10 * 60 + 30);
  assert.deepEqual(moved.morning, ['04:00', '10:30']);
  assert.deepEqual(moved.day, ['10:30', '15:30']);
  assert.equal(isContinuousDay(moved), true);
  // الأصل لا يُمسّ
  assert.deepEqual(WINDOWS.morning, ['04:00', '11:00']);
});

test('start boundary wraps midnight: night end and morning start move together', () => {
  const moved = shiftMomentBoundary(WINDOWS, 'morning', 'start', -30);
  assert.deepEqual(moved.morning, ['03:30', '11:00']);
  assert.deepEqual(moved.night, ['21:00', '03:30']);
  assert.equal(isContinuousDay(moved), true);
});

test('a zero-duration moment is not a day chain even when durations sum to 1440 (layer 3)', () => {
  // ليل ٠٥:٠٠–٠٥:٠٠ صفرية والمجموع ١٤٤٠ مع الباقي، لكنها لا تصير الآن أبدًا.
  assert.equal(isDayChain({
    morning: ['05:00', '11:00'], day: ['11:00', '15:00'],
    evening: ['15:00', '05:00'], night: ['05:00', '05:00'],
  }), false);
});

test('a boundary cannot crush a neighbour below 30 minutes', () => {
  // نهاية النهار 15:30؛ دفعها إلى 20:45 يجعل المساء 15 دقيقة — رفض.
  assert.equal(moveMomentBoundary(WINDOWS, 'day', 'end', 20 * 60 + 45), null);
  // 20:30 بالضبط = مساء 30 دقيقة — مقبول.
  assert.ok(moveMomentBoundary(WINDOWS, 'day', 'end', 20 * 60 + 30));
  // ولا يمكن ابتلاع اللحظة نفسها من بدايتها.
  assert.equal(moveMomentBoundary(WINDOWS, 'day', 'start', 15 * 60 + 15), null);
});

test('a picker jump across a neighbour boundary cannot overlap windows (layer 2)', () => {
  // نهاية «بعد الفجر» ١١:٠٠ ← ١٧:٠٠ بقفزة منتقي: السلسلة النصية تبقى
  // متصلة لكن المدد تلتفّ (المجموع ٢٨٨٠) فلا تصير المساء/الليل الآن أبدًا.
  assert.equal(moveMomentBoundary(WINDOWS, 'morning', 'end', 17 * 60), null);
  assert.equal(moveMomentBoundary(WINDOWS, 'night', 'start', 10 * 60), null);
  const overlapped = {
    morning: ['04:00', '17:00'], day: ['17:00', '15:30'],
    evening: ['15:30', '21:00'], night: ['21:00', '04:00'],
  };
  assert.equal(isDayChain(overlapped), false);
  assert.equal(isContinuousDay(overlapped), false);
  // تسميات خارج الترتيب المعلن مرفوضة أيضًا
  assert.equal(isDayChain({
    morning: ['04:00', '11:00'], day: ['15:30', '21:00'],
    evening: ['11:00', '15:30'], night: ['21:00', '04:00'],
  }), false);
});

test('a legacy sub-30-minute window does not paralyse the editor (layer 2)', () => {
  const legacy = {
    morning: ['04:00', '04:10'], day: ['04:10', '11:00'],
    evening: ['11:00', '21:00'], night: ['21:00', '04:00'],
  };
  // مقروءة كسلسلة يوم، لكنها ليست «محرر-صالحة» حتى تُصلح
  assert.equal(isDayChain(legacy), true);
  assert.equal(isContinuousDay(legacy), false);
  // تحريك حدّ بعيد عنها يعمل (كان ميتًا برسالة كاذبة)
  assert.ok(moveMomentBoundary(legacy, 'evening', 'end', 20 * 60 + 45));
  // وإصلاحها نفسها يعمل، وإبقاؤها قصيرة مرفوض
  assert.ok(moveMomentBoundary(legacy, 'morning', 'end', 4 * 60 + 40));
  assert.equal(moveMomentBoundary(legacy, 'morning', 'end', 4 * 60 + 20), null);
});

test('momentAt and nextMoment agree across midnight', () => {
  assert.equal(momentAtMinutes(WINDOWS, 2 * 60), 'night');
  assert.equal(momentAtMinutes(WINDOWS, 4 * 60), 'morning');
  assert.equal(momentAtMinutes(WINDOWS, 23 * 60), 'night');
  const next = nextMoment(WINDOWS, 23 * 60);
  assert.equal(next.moment, 'morning');
  assert.equal(next.startsAtMinutes, 240);
  assert.equal(next.inMinutes, 300);
});

test('day strip segments cover 24h exactly, night split at midnight', () => {
  const segments = daySegments(WINDOWS);
  const total = segments.reduce((sum, s) => sum + (s.endMinutes - s.startMinutes), 0);
  assert.equal(total, 1440);
  assert.equal(segments[0].moment, 'night');
  assert.equal(segments[0].startMinutes, 0);
  assert.equal(segments.at(-1).moment, 'night');
  assert.equal(segments.at(-1).endMinutes, 1440);
  for (let i = 1; i < segments.length; i++) {
    assert.equal(segments[i].startMinutes, segments[i - 1].endMinutes);
  }
});

test('precedence ladder: explicit choice beats night, follow-moment yields', () => {
  // فاتح صريح ليلاً يبقى فاتحًا والحركة لا تُفرض عليه
  assert.deepEqual(
    resolveThemeLadder({ choice: 'light', moment: 'night', systemReduceMotion: false }),
    { effectiveMode: 'light', reduceMotion: false, nightYielded: false });
  assert.deepEqual(
    resolveThemeLadder({ choice: 'dark', moment: 'day', systemReduceMotion: false }),
    { effectiveMode: 'dark', reduceMotion: false, nightYielded: false });
  // يتبع اللحظة وحده يسلّم
  assert.deepEqual(
    resolveThemeLadder({ choice: 'moment', moment: 'night', systemReduceMotion: false }),
    { effectiveMode: 'dark', reduceMotion: true, nightYielded: true });
  assert.deepEqual(
    resolveThemeLadder({ choice: 'moment', moment: 'morning', systemReduceMotion: false }),
    { effectiveMode: 'light', reduceMotion: false, nightYielded: false });
  // تقليل حركة النظام لا يُنقض أبدًا
  assert.equal(resolveThemeLadder({ choice: 'light', moment: 'day', systemReduceMotion: true }).reduceMotion, true);
});

test('font steps clamp to the announced 16–60 range', () => {
  assert.equal(stepFontSize(16, -1), 16);
  assert.equal(stepFontSize(60, 1), 60);
  assert.equal(stepFontSize(24, 1), 25);
});

const NOW = new Date(2026, 11, 21, 6, 0); // الاثنين ٢١ ديسمبر ٦:٠٠
const morning = { id: 'morning', title: 'تذكير أذكار الصباح', enabled: true, hour: 7, minute: 0, type: 'quiet' };

test('denied permission keeps intent and never claims a next arrival', () => {
  const state = reminderState(morning, 'denied', NOW);
  assert.equal(state.kind, 'no-permission');
  assert.match(state.short, /نيّتك محفوظة/);
  assert.equal(state.nextAt, null);
  assert.equal(nextArrivingReminder([morning], 'denied', NOW), null);
  assert.equal(nextArrivingReminder([morning], 'checking', NOW), null);
});

test('on state names type and time; next arriving is the earliest real one', () => {
  const evening = { id: 'evening', title: 'تذكير أذكار المساء', enabled: true, hour: 17, minute: 0, type: 'alarm' };
  const off = { id: 'sleep', title: 'تذكير أذكار النوم', enabled: false, hour: 6, minute: 30 };
  const state = reminderState(morning, 'granted', NOW);
  assert.equal(state.kind, 'on');
  assert.match(state.short, /هادئ بلا صوت/);
  const next = nextArrivingReminder([evening, off, morning], 'granted', NOW);
  assert.equal(next.reminder.id, 'morning');
  assert.equal(next.at.getHours(), 7);
  assert.match(describeOccurrence(next.at, NOW), /^اليوم/);
});

test('paused reminder resumes at first reminder time after pause ends', () => {
  const pausedUntil = new Date(2026, 11, 24, 9, 30).getTime();
  const reminder = { ...morning, pausedUntil };
  const state = reminderState(reminder, 'granted', NOW);
  assert.equal(state.kind, 'paused');
  // أول ٧:٠٠ بعد ٢٤ ديسمبر ٩:٣٠ هو ٢٥ ديسمبر ٧:٠٠ — وهو المجدول فعلاً
  assert.equal(state.nextAt.getDate(), 25);
  assert.equal(state.nextAt.getHours(), 7);
  assert.match(state.detail, /يعود بتذكير واحد/);
});

test('ignore warning appears before the pause, without blame language', () => {
  const state = reminderState({ ...morning, ignores: 2 }, 'granted', NOW);
  assert.match(state.detail, /مرة ثالثة سيتوقف أسبوعًا/);
  assert.doesNotMatch(state.detail, /تجاهلت/);
});

test('friday reminder lands on Friday only', () => {
  const friday = { id: 'friday', title: 'تذكير يوم الجمعة', enabled: true, hour: 9, minute: 0, weekday: 5 };
  const next = nextReminderOccurrence(friday, NOW); // الاثنين
  assert.equal(next.getDay(), 5);
  assert.equal(next.getDate(), 25);
  const state = reminderState(friday, 'granted', NOW);
  assert.match(state.short, /أسبوعي كل جمعة، بصوت/);
});

test('time formatting uses full صباحًا/مساءً words and eastern digits', () => {
  assert.equal(formatTimeArabic(7 * 60), '٧:٠٠ صباحًا');
  assert.equal(formatTimeArabic(21 * 60 + 5), '٩:٠٥ مساءً');
  assert.equal(formatTimeArabic(0), '١٢:٠٠ صباحًا');
  assert.equal(formatTimeArabic(12 * 60), '١٢:٠٠ ظهرًا');
});

test('undetermined permission is not reported as denied', () => {
  const state = reminderState(morning, 'undetermined', NOW);
  assert.equal(state.kind, 'no-permission');
  assert.match(state.short, /لم تُطلب بعد/);
  assert.doesNotMatch(state.short, /موقوفة من الجهاز/);
  assert.equal(state.nextAt, null);
});
