// utils/streakMath.ts — حسابات سلسلة نقية قابلة للاختبار بلا مخزن.
// اليوم المكتمل للسلسلة = الصباح + المساء؛ النوم داخل مؤشر الاستمرار
// بوزن ربع بسقف يوم كامل، فلا يُهمل ولا يُنقص مواظب الصباح والمساء.
import { localDayString } from './readerMode.ts';

export interface DayCompletion {
  morning: boolean;
  evening: boolean;
  sleep: boolean;
}

export const STRENGTH_WINDOW_DAYS = 28;

const addDays = (dateString: string, delta: number): string => {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() + delta);
  return localDayString(date);
};

export const isFullDay = (record?: DayCompletion): boolean =>
  record?.morning === true && record?.evening === true;

export const isPartialDay = (record?: DayCompletion): boolean =>
  !isFullDay(record) &&
  (record?.morning === true || record?.evening === true || record?.sleep === true);

/** وزن اليوم: صباح/مساء نصف لكلٍّ، ونوم ربع إضافي بسقف ١. */
export const dayScore = (record?: DayCompletion): number => Math.min(1,
  (record?.morning ? 0.5 : 0) + (record?.evening ? 0.5 : 0) + (record?.sleep ? 0.25 : 0));

/**
 * مؤشر الاستمرار ٠–١٠٠ يصل ١٠٠ فعلًا: تراكم أسي نحو وزن كل يوم، ثم
 * تطبيع على أقصى ما يمكن بلوغه في الأيام المحسوبة نفسها (الصيغة القديمة
 * سقفها ~٦٤٪ في نافذتها فبدت ٥٤٪ ظلمًا لسلسلة ٥٠ يومًا). أيام ما قبل
 * أول استخدام لا تُحسب، واليوم الجاري لا يخفض المؤشر قبل اكتماله —
 * إلا إن لم يوجد يوم محسوب قبله، فيُحسب بوزنه حتى لا يصفّر أول ورد.
 */
export const calculateStreakStrength = (
  history: Record<string, DayCompletion>,
  today: string,
  firstUseDate?: string | null,
): number => {
  const days: { date: string; score: number }[] = [];
  for (let i = STRENGTH_WINDOW_DAYS - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    if (firstUseDate && date < firstUseDate) continue;
    days.push({ date, score: dayScore(history[date]) });
  }
  const counted = days.filter((day, index) =>
    day.date !== today || day.score >= 1 || index === 0);
  if (counted.length === 0) return 0;
  let strength = 0;
  for (const day of counted) {
    strength += (100 * day.score - strength) / STRENGTH_WINDOW_DAYS;
  }
  const maxAttainable = 100 * (1 - Math.pow(1 - 1 / STRENGTH_WINDOW_DAYS, counted.length));
  if (maxAttainable <= 0) return 0;
  return Math.round(Math.min(100, Math.max(0, (strength / maxAttainable) * 100)));
};
