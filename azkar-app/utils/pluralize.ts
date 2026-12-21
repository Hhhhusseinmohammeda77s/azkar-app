// utils/pluralize.ts — Wave 0 (coordinator).
// The single Arabic pluralization helper for the whole app (plan §3.4).
// No manual plural forms anywhere after this file exists.
// Contract: pluralize(count, { one, two, few, many }) → "N form"
//   1 → singular, 2 → dual, 3–10 → plural, 11+ (and 0) → accusative singular.
// Example: pluralize(3, { one: 'ذكر', two: 'ذكران', few: 'أذكار', many: 'ذكرًا' }) → '٣ أذكار'
import { toArabicDigits } from './arabicNumbers.ts';
export function pluralize(
  count: number,
  forms: { one: string; two: string; few: string; many: string },
): string {
  const n = Math.abs(Math.floor(count));
  if (n === 1) return `${toArabicDigits(1)} ${forms.one}`;
  if (n === 2) return `${toArabicDigits(2)} ${forms.two}`;
  if (n >= 3 && n <= 10) return `${toArabicDigits(n)} ${forms.few}`;
  return `${toArabicDigits(n)} ${forms.many}`;
}
