// utils/athkarHelpers.ts
// دوال مساعدة لمعالجة بيانات الأذكار

import athkarData from '@/data/azkar_obj.json';
import { Zekr, ZekrWithProgress } from '@/types/athkar';
import type { CustomZekrState } from '@/store/useCustomZekrStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';

// ─── استخراج أذكار فئة معينة ─────────────────────────────────

export const getAthkarByCategory = (category: string): Zekr[] => {
  return (athkarData as Zekr[]).filter(
    (zekr) => zekr.category === category
  );
};

// ─── توليد ID فريد لكل ذكر ────────────────────────────────────

export const generateZekrId = (category: string, index: number): string => {
  // الفهرس عالمي في مصدر البيانات، كما في getMergedAthkar والبحث.
  let remaining = index;
  const globalIndex = (athkarData as Zekr[]).findIndex((zekr) => {
    if (zekr.category !== category) return false;
    return remaining-- === 0;
  });
  return `json-${category}-${globalIndex >= 0 ? globalIndex : index}`;
};

// ─── تاريخ اليوم بصيغة YYYY-MM-DD ────────────────────────────

export const getTodayDateString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// ─── بناء قائمة أذكار مع تقدم المستخدم ───────────────────────

export const buildAthkarWithProgress = (
  category: string,
  dailyProgress: Record<string, number>
): ZekrWithProgress[] => {
  const athkar = getAthkarByCategory(category);
  return athkar.map((zekr, index) => {
    const id = generateZekrId(category, index);
    const currentCount = dailyProgress[id] ?? 0;
    const targetCount = zekr.count > 0 ? zekr.count : 1;
    return {
      ...zekr,
      id,
      currentCount,
      isCompleted: currentCount >= targetCount,
    };
  });
};

// ─── حساب نسبة الإتمام لفئة معينة ────────────────────────────

export const getCategoryCompletionRatio = (
  category: string,
  dailyProgress: Record<string, number>
): number => {
  const athkar = getAthkarByCategory(category);
  if (athkar.length === 0) return 0;

  // ملاحظة: الـ ID يجب أن يطابق getMergedAthkar (الفهرس العالمي في JSON).
  const completed = athkar.filter((_zekr, index) => {
    const id = generateZekrId(category, index);
    const currentCount = dailyProgress[id] ?? 0;
    const targetCount = _zekr.count > 0 ? _zekr.count : 1;
    return currentCount >= targetCount;
  }).length;

  return completed / athkar.length;
};

// ─── حساب نسبة الإتمام لمجموعة كاملة ─────────────────────────

export const getGroupCompletionRatio = (
  categories: readonly string[],
  dailyProgress: Record<string, number>
): number => {
  if (categories.length === 0) return 0;

  let totalAthkar = 0;
  let completedAthkar = 0;

  for (const category of categories) {
    const athkar = getAthkarByCategory(category);
    totalAthkar += athkar.length;
    // ملاحظة: صيغة json-category-globalIndex تطابق getMergedAthkar.
    completedAthkar += athkar.filter((_zekr, index) => {
      const id = generateZekrId(category, index);
      const currentCount = dailyProgress[id] ?? 0;
      const targetCount = _zekr.count > 0 ? _zekr.count : 1;
      return currentCount >= targetCount;
    }).length;
  }

  if (totalAthkar === 0) return 0;
  return completedAthkar / totalAthkar;
};

// ─── حساب عدد أذكار فئة معينة ─────────────────────────────────

export const getCategoryAthkarCount = (category: string): number => {
  return getAthkarByCategory(category).length;
};

// ─── كل الفئات الفريدة في البيانات ────────────────────────────

export const getAllCategories = (): string[] => {
  const categories = new Set<string>();
  for (const zekr of athkarData as Zekr[]) {
    categories.add(zekr.category);
  }
  return Array.from(categories);
};

// ─── دمج الأذكار الأصلية مع المخصصة ──────────────────────────

export const getMergedAthkar = (
  category: string,
  dailyProgress: Record<string, number>,
  customStore: Pick<CustomZekrState, 'customAthkar' | 'editedAthkar' | 'deletedAthkar'>
): ZekrWithProgress[] => {
  // 1. أذكار الـ JSON الأصلية مع تطبيق الحذف والتعديلات
  const baseAthkar = (athkarData as Zekr[])
    .map((z, i) => {
      if (z.category !== category) return null;
      const id = `json-${category}-${i}`;
      if (customStore.deletedAthkar[id]) return null;
      const edits = customStore.editedAthkar[id] ?? {};
      const merged = { ...z, ...edits };
      const currentCount = dailyProgress[id] ?? 0;
      const targetCount  = merged.count > 0 ? merged.count : 1;
      return {
        ...merged,
        id,
        currentCount,
        isCompleted: currentCount >= targetCount,
      } as ZekrWithProgress;
    })
    .filter((z): z is ZekrWithProgress => z !== null);

  // 2. الأذكار المضافة يدوياً لهذه الفئة
  const customForCategory = Object.entries(customStore.customAthkar)
    .filter(([, z]) => z.category === category)
    .map(([id, z]) => {
      const currentCount = dailyProgress[id] ?? 0;
      const targetCount  = z.count > 0 ? z.count : 1;
      return {
        ...z,
        id,
        currentCount,
        isCompleted: currentCount >= targetCount,
      } as ZekrWithProgress;
    });

  const mergedList = [...baseAthkar, ...customForCategory];

  // 3. تطبيق الترتيب المخصص إذا وجد
  const customOrders = usePreferenceStore.getState().customOrders[category];
  if (customOrders && customOrders.length > 0) {
    const orderMap = new Map(customOrders.map((id, index) => [id, index]));
    mergedList.sort((a, b) => {
      const indexA = orderMap.has(a.id) ? orderMap.get(a.id)! : Infinity;
      const indexB = orderMap.has(b.id) ? orderMap.get(b.id)! : Infinity;
      return indexA - indexB;
    });
  }

  return mergedList;
};

// ─── استخراج الأذكار المفضلة ────────────────────────────────────

export const getFavoriteAthkar = (
  favorites: string[],
  dailyProgress: Record<string, number>,
  customStore: Pick<CustomZekrState, 'customAthkar' | 'editedAthkar' | 'deletedAthkar'>
): ZekrWithProgress[] => {
  if (favorites.length === 0) return [];

  // Group favorites by category to optimize lookups
  // The ID format is json-{category}-{index} or a custom UUID for custom athkar.
  // Wait, if it's a custom UUID we can't easily extract category.
  // The safest way is to just generate ALL merged athkar and filter, or collect them efficiently.
  
  // Since the total number of athkar isn't huge, we can just get all unique categories
  // from athkarData and customAthkar, build merged list for each, and filter.
  
  const allCategories = new Set<string>();
  (athkarData as Zekr[]).forEach(z => allCategories.add(z.category));
  Object.values(customStore.customAthkar).forEach(z => allCategories.add(z.category));

  let allMerged: ZekrWithProgress[] = [];
  allCategories.forEach(category => {
    allMerged = [...allMerged, ...getMergedAthkar(category, dailyProgress, customStore)];
  });

  return allMerged.filter(z => favorites.includes(z.id));
};

