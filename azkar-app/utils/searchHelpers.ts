// utils/searchHelpers.ts
// البحث في الأذكار — تطبيع عربي (بدون تشكيل) حتى يجد المستخدم
// النتيجة سواء كتب بالتشكيل أو بدونه

import athkarData from '@/data/azkar_obj.json';
import type { Zekr } from '@/types/athkar';
import { getAllCategories } from '@/utils/athkarHelpers';
import { getCurrentMoment } from '@/utils/moments';
import type { CustomZekrState } from '@/store/useCustomZekrStore';

// ─── نتيجة بحث في نص ذكر ───────────────────────────────────────

export interface ZekrSearchResult {
  id: string;       // `json-${category}-${index}` — نفس صيغة التقدم اليومي
  category: string;
  zekr: string;
  count: number | '';  // '' = لا عدد معروف في المصدر (278 من 345)
}

// ─── تطبيع النص العربي للمقارنة ────────────────────────────────
// إزالة التشكيل والتطويل + توحيد الألف والتاء المربوطة والياء،
// فيسمح بالبحث بدون تشكيل عن نصوص مشكّلة
// E2 fix: أضفنا علامات قرآنية/همزة: U+0654، U+06D6، U+06DA، U+06E1
// حتى يجد البحث "بسم" ذكر الرقية

export const normalizeArabic = (text: string): string => {
  return text
    .replace(/[ً-ٰٟـۖۚۡ]/g, '') // التشكيل والعلامات القرآنية والتطويل
    .replace(/[ٔۖۚۡ]/g, '') // E2: علامات قرآنية/همزة إضافية
    .replace(/[أإآٱ]/g, 'ا')          // توحيد الألف
    .replace(/ة/g, 'ه')               // التاء المربوطة ← هاء
    .replace(/ى/g, 'ي')               // الألف المقصورة ← ياء
    .replace(/\s+/g, ' ')             // مسافات زائدة
    .trim();
};

// ─── البحث في أسماء الفئات (135 فئة) ──────────────────────────

export const searchCategories = (
  query: string,
  customStore?: Pick<CustomZekrState, 'customAthkar' | 'deletedAthkar'>,
): string[] => {
  const normalizedQuery = normalizeArabic(query);
  if (normalizedQuery.length === 0) return [];
  const categories = new Set(getAllCategories());
  for (const [id, zekr] of Object.entries(customStore?.customAthkar ?? {})) {
    if (!customStore?.deletedAthkar[id]) categories.add(zekr.category);
  }
  return Array.from(categories).filter((category) =>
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

  const custom = Object.entries(customStore?.customAthkar ?? {})
    .filter(([id]) => !customStore?.deletedAthkar[id])
    .map(([id, zekr]) => ({ ...zekr, id }));
  for (const zekr of [...data, ...custom]) {
    if (normalizeArabic(zekr.zekr).includes(normalizedQuery)) {
      results.push({
        id: zekr.id,
        category: zekr.category,
        zekr: zekr.zekr,
        count: zekr.count,
      });
    }
  }

  return results.slice(0, limit);
};

// ─── اللحظة والورد المستحق ────────────────────────────────────
// FINDING-03 fix: اللحظة تُحسب من محرك اللحظات الوحيد (utils/moments.ts)
// فيتبع نوافذ المستخدم المعدَّلة من الإعدادات؛ التسميات والفئات هنا
// خرائط ثابتة لا نوافذ، فلا تتأثر. لا يتغير ترتيب المجموعات لعرضها.

export type SearchMoment = 'morning' | 'day' | 'evening' | 'night';

export const getSearchMoment = (date = new Date()): SearchMoment =>
  getCurrentMoment(date);

export const getMomentLabel = (moment: SearchMoment): string => {
  switch (moment) {
    case 'morning': return 'بعد الفجر';
    case 'day': return 'النهار';
    case 'evening': return 'بعد العصر';
    case 'night': return 'قبل النوم';
  }
};

export const getDueCategory = (moment: SearchMoment): string | null => {
  switch (moment) {
    case 'morning': return 'أذكار الصباح';
    case 'evening': return 'أذكار المساء';
    case 'night': return 'أذكار النوم';
    case 'day': return null;
  }
};

export const getDueGroupId = (moment: SearchMoment): 'daily' | null =>
  getDueCategory(moment) === null ? null : 'daily';

export const getCategoryMoment = (category: string): SearchMoment | null => {
  if (category === 'أذكار الصباح' || category === 'أذكار الاستيقاظ من النوم') {
    return 'morning';
  }
  if (category === 'أذكار المساء') return 'evening';
  if (category === 'أذكار النوم') return 'night';
  return null;
};

export const getSearchResultMoment = (category: string): string => {
  const moment = getCategoryMoment(category);
  return moment === null ? 'في أي وقت' : getMomentLabel(moment);
};

export const sortByMoment = <T extends { category: string; id?: string }>(
  items: T[],
  currentMoment: SearchMoment
): T[] => {
  const dueCategory = getDueCategory(currentMoment);
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const aRank = a.item.category === dueCategory ? 0
        : a.item.id?.startsWith('custom-') ? 2 : 1;
      const bRank = b.item.category === dueCategory ? 0
        : b.item.id?.startsWith('custom-') ? 2 : 1;
      return aRank - bRank || a.index - b.index;
    })
    .map(({ item }) => item);
};
