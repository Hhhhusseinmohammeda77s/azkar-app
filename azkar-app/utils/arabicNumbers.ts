// utils/arabicNumbers.ts — نظام أرقام واحد للعرض: المشرقية (٠١٢٣٤٥٦٧٨٩)
// نفس نظام القارئ القائم. لا تُستخدم في حقول الإدخال القابلة للتحرير
// (منتقي الوقت) ولا في أسماء الملفات/البيانات المخزنة.
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** تحويل أي أرقام غربية في نص معروض إلى مشرقية، مع إبقاء بقية النص كما هو. */
export const toArabicDigits = (value: number | string): string =>
  String(value).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]!);

/** عدد معروض واحد بالمشرقية (يقبل الكسور والسالب). */
export const formatArabicNumber = (value: number): string =>
  Number.isFinite(value) ? toArabicDigits(value) : '—';

/** نسبة غير ملتبسة الاتجاه: «٥٧ بالمئة» بدل علامة قد تُقرأ معكوسة. */
export const formatPercentArabic = (value: number): string =>
  // «٠» وحدها تُرسم نقطة صغيرة في Cairo فتُقرأ غائبة («اكتمل · بالمئة»
  // في جولة المكتبة)؛ الصفر كلمةً لا يلتبس.
  Math.round(value) === 0 ? 'صفر بالمئة' : `${formatArabicNumber(Math.round(value))} بالمئة`;

/** كسر بصيغة كلامية «٣ من ٧» بدل شرطة مائلة تُقرأ معكوسة في RTL. */
export const formatFractionArabic = (current: number, total: number): string =>
  `${formatArabicNumber(current)} من ${formatArabicNumber(total)}`;

const ARABIC_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];
// getUTCDay: 0 = الأحد
const ARABIC_WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/**
 * تاريخ محلي مخزّن YYYY-MM-DD بصيغة عربية مقروءة: «الأحد ٢٠ ديسمبر ٢٠٢٦»
 * بدل ISO الخام «٢٠٢٦-١٢-٢٠». اليوم يُحسب بـUTC حتى لا تزحزحه منطقة
 * الجهاز الزمنية، وأي صيغة غير صالحة تعود كما هي بأرقام مشرقية.
 */
export const formatArabicDay = (isoDay: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (!match) return toArabicDigits(isoDay);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return toArabicDigits(isoDay);
  return `${ARABIC_WEEKDAYS[date.getUTCDay()]} ${toArabicDigits(day)} ` +
    `${ARABIC_MONTHS[month - 1]} ${toArabicDigits(year)}`;
};
