// utils/athkarHelpers.ts
// مصدر واحد لقائمة الأذكار المدمجة وتقدمها.

import athkarData from '@/data/azkar_obj.json';
import { Zekr, ZekrWithProgress } from '@/types/athkar';
import type { CustomZekrState } from '@/store/useCustomZekrStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';

type Customizations = Pick<CustomZekrState, 'customAthkar' | 'editedAthkar' | 'deletedAthkar'>;

export const normalizeZekrCount = (count: number | '' | null | undefined): number | undefined =>
  typeof count === 'number' && Number.isFinite(count) && count > 0 ? count : undefined;

export const getAthkarByCategory = (category: string): Zekr[] =>
  (athkarData as Zekr[]).filter((zekr) => zekr.category === category);


export const generateZekrId = (category: string, index: number): string => {
  let remaining = index;
  const globalIndex = (athkarData as Zekr[]).findIndex((zekr) => {
    if (zekr.category !== category) return false;
    return remaining-- === 0;
  });
  return `json-${category}-${globalIndex >= 0 ? globalIndex : index}`;
};

export const getTodayDateString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const withProgress = (
  zekr: Zekr,
  id: string,
  dailyProgress: Record<string, number>,
): ZekrWithProgress => {
  const count = normalizeZekrCount(zekr.count);
  const currentCount = dailyProgress[id] ?? 0;
  return {
    ...zekr,
    id,
    count,
    currentCount,
    isCompleted: currentCount >= (count ?? 1),
  };
};

export const buildAthkarWithProgress = (
  category: string,
  dailyProgress: Record<string, number>,
): ZekrWithProgress[] =>
  getAthkarByCategory(category).map((zekr, index) =>
    withProgress(zekr, generateZekrId(category, index), dailyProgress),
  );

export const getMergedAthkar = (
  category: string,
  dailyProgress: Record<string, number>,
  customStore: Customizations,
): ZekrWithProgress[] => {
  const baseAthkar = (athkarData as Zekr[])
    .map((zekr, globalIndex) => {
      if (zekr.category !== category) return null;
      const id = `json-${category}-${globalIndex}`;
      if (customStore.deletedAthkar[id]) return null;
      return withProgress({ ...zekr, ...customStore.editedAthkar[id] }, id, dailyProgress);
    })
    .filter((zekr): zekr is ZekrWithProgress => zekr !== null);

  const customForCategory = Object.entries(customStore.customAthkar)
    .filter(([, zekr]) => zekr.category === category)
    .map(([id, zekr]) => withProgress(zekr, id, dailyProgress));

  const mergedList = [...baseAthkar, ...customForCategory];
  const customOrders = usePreferenceStore.getState().customOrders[category];
  if (customOrders?.length) {
    const orderMap = new Map(customOrders.map((id, index) => [id, index]));
    mergedList.sort((a, b) =>
      (orderMap.get(a.id) ?? Infinity) - (orderMap.get(b.id) ?? Infinity),
    );
  }
  return mergedList;
};

const getMergedForRatio = (
  category: string,
  dailyProgress: Record<string, number>,
): ZekrWithProgress[] => {
  const { customAthkar, editedAthkar, deletedAthkar } = useCustomZekrStore.getState();
  return getMergedAthkar(category, dailyProgress, { customAthkar, editedAthkar, deletedAthkar });
};

// التوقيعان ثابتان بعقد التكامل؛ المخزن يُقرأ داخليًا لتطابق شاشة الفئة.
export const getCategoryCompletionRatio = (
  category: string,
  dailyProgress: Record<string, number>,
): number => {
  const athkar = getMergedForRatio(category, dailyProgress);
  if (athkar.length === 0) return 0;
  return athkar.filter((zekr) => zekr.isCompleted).length / athkar.length;
};

export const getGroupCompletionRatio = (
  categories: readonly string[],
  dailyProgress: Record<string, number>,
): number => {
  let total = 0;
  let completed = 0;
  for (const category of categories) {
    const athkar = getMergedForRatio(category, dailyProgress);
    total += athkar.length;
    completed += athkar.filter((zekr) => zekr.isCompleted).length;
  }
  return total === 0 ? 0 : completed / total;
};

export const getCategoryAthkarCount = (category: string): number =>
  getMergedForRatio(category, {}).length;

export const getAllCategories = (): string[] => {
  const categories = new Set<string>();
  for (const zekr of athkarData as Zekr[]) categories.add(zekr.category);
  return Array.from(categories);
};

export const getFavoriteAthkar = (
  favorites: string[],
  dailyProgress: Record<string, number>,
  customStore: Customizations,
): ZekrWithProgress[] => {
  if (favorites.length === 0) return [];
  const allCategories = new Set<string>(getAllCategories());
  Object.values(customStore.customAthkar).forEach((zekr) => allCategories.add(zekr.category));
  const recordsById = new Map(
    Array.from(allCategories)
      .flatMap((category) => getMergedAthkar(category, dailyProgress, customStore))
      .map((zekr) => [zekr.id, zekr]),
  );
  return favorites.flatMap((id) => {
    const zekr = recordsById.get(id);
    return zekr ? [zekr] : [];
  });
};
