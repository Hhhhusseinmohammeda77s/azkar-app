// utils/searchHelpers.ts
// البحث في الأذكار — تطبيع عربي (بدون تشكيل) حتى يجد المستخدم
// النتيجة سواء كتب بالتشكيل أو بدونه

import athkarData from '@/data/azkar_obj.json';
import type { Zekr } from '@/types/athkar';
import { getAllCategories } from '@/utils/athkarHelpers';
import type { CustomZekrState } from '@/store/useCustomZekrStore';

// ─── نتيجة بحث في نص ذكر ───────────────────────────────────────

export interface ZekrSearchResult {
  id: string;       // `json-${category}-${index}` — نفس صيغة التقدم اليومي
  category: string;
  zekr: string;
  count: number;
}

// ─── تطبيع النص العربي للمقارنة ────────────────────────────────
// إزالة التشكيل والتطويل + توحيد الألف والتاء المربوطة والياء،
// فيسمح بالبحث بدون تشكيل عن نصوص مشكّلة

export const normalizeArabic = (text: string): string => {
  return text
    .replace(/[ً-ٖٓ-ٰٟـ]/g, '')       // التشكيل + التطويل (U+064B–U+0652, U+0670, U+0640)
    .replace(/[أإآٱ]/g, 'ا')          // توحيد الألف
    .replace(/ة/g, 'ه')               // التاء المربوطة ← هاء
    .replace(/ى/g, 'ي')               // الألف المقصورة ← ياء
    .replace(/\s+/g, ' ')             // مسافات زائدة
    .trim();
};

// ─── البحث في أسماء الفئات (135 فئة) ──────────────────────────

export const searchCategories = (query: string): string[] => {
  const normalizedQuery = normalizeArabic(query);
  if (normalizedQuery.length === 0) return [];
  return getAllCategories().filter((category) =>
    normalizeArabic(category).includes(normalizedQuery)
  );
};

// ─── البحث في نصوص الأذكار (345 ذكر) ──────────────────────────
// يرجع أول `limit` نتيجة — كافٍ لعرض سريع بدون قوائم ضخمة

export const searchZekrText = (
  query: string,
  limit = 50,
  customStore?: Pick<CustomZekrState, 'customAthkar' | 'editedAthkar' | 'deletedAthkar'>
): ZekrSearchResult[] => {
  const normalizedQuery = normalizeArabic(query);
  if (normalizedQuery.length === 0) return [];

  const results: ZekrSearchResult[] = [];
  const data = (athkarData as Zekr[])
    .map((zekr, index) => ({ ...zekr, id: `json-${zekr.category}-${index}` }))
    .filter(({ id }) => !customStore?.deletedAthkar[id])
    .map((zekr) => ({ ...zekr, ...customStore?.editedAthkar[zekr.id] }));

  const custom = Object.entries(customStore?.customAthkar ?? {}).map(([id, zekr]) => ({ ...zekr, id }));
  for (const zekr of [...data, ...custom]) {
    if (normalizeArabic(zekr.zekr).includes(normalizedQuery)) {
      results.push({
        id: zekr.id,
        category: zekr.category,
        zekr: zekr.zekr,
        count: zekr.count,
      });
      if (results.length >= limit) break;
    }
  }

  return results;
};
