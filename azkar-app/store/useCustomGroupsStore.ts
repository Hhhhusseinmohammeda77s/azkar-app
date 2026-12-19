// store/useCustomGroupsStore.ts
// إدارة المجموعات المخصصة والفئات المخصصة — Zustand + MMKV

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { loadOwnedValue, saveOwnedValue, removeOwnedValue } from '@/utils/localOwnerStorage';
import { useCustomZekrStore } from './useCustomZekrStore';
import { usePreferenceStore } from './usePreferenceStore';
import { useTasbeehStore } from './useTasbeehStore';
import { ATHKAR_GROUPS } from '@/constants/groups';

// ─── MMKV Instance ────────────────────────────────────────────
const storage = createMMKV({ id: 'custom-groups-storage' });

// ─── Built-in group IDs for validation ─────────────────────────
const BUILTIN_GROUP_IDS = new Set([
  'daily', 'prayer', 'travel', 'hardships', 'health',
  'nature', 'social', 'occasions', 'tasbih',
]);

// ─── Types ────────────────────────────────────────────────────

export interface CustomGroup {
  id: string;           // group-<random>
  title: string;        // عنوان المجموعة
  categoryRefs: string[]; // أسماء فئات مدمجة فقط (مراجع)
  createdAt: string;    // ISO timestamp
  updatedAt: string;    // ISO timestamp
}

export interface CustomCategory {
  id: string;           // cat-<random>
  title: string;        // عنوان الفئة (هوية الفئة في التطبيق)
  parentGroupId: string; // id المجموعة الأب (مدمجة أو مخصصة)
  createdAt: string;    // ISO timestamp
}

export type CustomGroupsBackup = {
  groups: CustomGroup[];
  categories: CustomCategory[];
  builtinGroupRefs: Record<string, string[]>;
};

export interface CustomGroupsState {
  groups: CustomGroup[];
  categories: CustomCategory[];
  builtinGroupRefs: Record<string, string[]>; // مراجع الفئات المدمجة للمجموعات المدمجة (مفتاح = builtin group id، قيمة = عناوين فئات)

  // Actions
  createGroup: (title: string) => string; // returns group id
  renameGroup: (groupId: string, newTitle: string) => void;
  deleteGroup: (groupId: string) => void;

  addCategoryRef: (groupId: string, categoryTitle: string) => void;
  removeCategoryRef: (groupId: string, categoryTitle: string) => void;
  createCustomCategory: (parentGroupId: string, title: string) => string; // returns category id
  renameCustomCategory: (categoryId: string, newTitle: string) => void;
  deleteCustomCategory: (categoryId: string) => void;

  // Helpers
  getGroupById: (groupId: string) => CustomGroup | undefined;
  getCategoryById: (categoryId: string) => CustomCategory | undefined;
  getCustomCategoriesInGroup: (groupId: string) => CustomCategory[];
  getCategoryRefsInGroup: (groupId: string) => string[];
  getBuiltinGroupRefs: (builtinGroupId: string) => string[];
  getAllCategoryTitlesInGroup: (groupId: string) => string[];
  getAllCategoriesInBuiltinGroup: (builtinGroupId: string) => string[];

  // Validation
  isTitleUnique: (title: string, excludeCategoryId?: string) => boolean;
  isBuiltinCategoryTitle: (title: string) => boolean;

  // Persistence
  clearStore: () => void;
  hydrateForOwner: () => void;
  restoreFromBackup: (data: CustomGroupsBackup) => void;

  // Internal cleanup
  cleanupCategoryData: (categoryTitle: string) => void;
}

// ─── Helpers ──────────────────────────────────────────────────

const load = <T>(key: string, fallback: T): T =>
  loadOwnedValue(storage, key, fallback);

const save = (key: string, value: unknown) =>
  saveOwnedValue(storage, key, value);

const generateGroupId = (): string =>
  `group-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const generateCategoryId = (): string =>
  `cat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const nowISO = (): string => new Date().toISOString();

const normalizeTitle = (title: string): string => {
  // تطبيع للمقارنة: إزالة التشكيل، توحيد الهمزات، طي المسافات، إزالة المحارف الخادعة
  return title
    .trim()
    .replace(/[​-‏ـ]/g, '') // إزالة أحرف العرض الصفري (U+200B–U+200F) والتطويل (U+0640)
    .replace(/[‪-‮⁦-⁩]/g, '') // إزالة محارف الاتجاه الخادعة
    .replace(/[ؤئ]/g, 'ء')              // توحيد الهمزة المتوسطة/على السطر
    .replace(/[ً-ٟ]/g, '') // إزالة التشكيل
    .replace(/[أإآ]/g, 'ا')           // توحيد الهمزات على الألف
    .replace(/ى/g, 'ي')               // توحيد الياء
    .replace(/ة/g, 'ه')               // توحيد التاء المربوطة
    .replace(/\s+/g, ' ')             // طي المسافات المتعددة
    .toLowerCase();
};

const validateTitle = (title: string): string => {
  const trimmed = title.trim();
  if (!trimmed) throw new Error('عنوان فارغ');
  if (trimmed.length > 100) throw new Error('عنوان طويل جداً (الحد 100 حرف)');
  // منع محارف التحكم واتجاه النص الخادعة
  if (/[\u0000-\u001F‪-‮⁦-⁩]/.test(trimmed)) {
    throw new Error('عنوان يحتوي محارف غير مسموحة');
  }
  // منع عناوين تشبه مفاتيح prototype
  const lower = trimmed.toLowerCase();
  if (lower === '__proto__' || lower === 'prototype' || lower === 'constructor') {
    throw new Error('عنوان محجوز');
  }
  return trimmed;
};

// ─── Built-in category titles cache ───────────────────────────
let builtinCategoryTitlesCache: Set<string> | null = null;

const getBuiltinCategoryTitles = (): Set<string> => {
  if (builtinCategoryTitlesCache) return builtinCategoryTitlesCache;
  // Import dynamically to avoid circular dependency
  const { ATHKAR_GROUPS } = require('@/constants/groups');
  const titles = new Set<string>();
  for (const group of ATHKAR_GROUPS) {
    for (const cat of group.categories) {
      titles.add(normalizeTitle(cat));
    }
  }
  builtinCategoryTitlesCache = titles;
  return titles;
};

// ─── Built-in group refs migration ─────────────────────────────
// Migrate legacy data: CustomCategory with parentGroupId = builtin group id
// should be moved to builtinGroupRefs and the CustomCategory removed.
function migrateBuiltinGroupRefs(categories: CustomCategory[]): { migratedRefs: Record<string, string[]>; remainingCategories: CustomCategory[] } {
  const migratedRefs: Record<string, string[]> = {};
  const remainingCategories: CustomCategory[] = [];

  for (const cat of categories) {
    if (BUILTIN_GROUP_IDS.has(cat.parentGroupId)) {
      // This is a legacy ref to a built-in category - migrate it
      if (!migratedRefs[cat.parentGroupId]) {
        migratedRefs[cat.parentGroupId] = [];
      }
      if (!migratedRefs[cat.parentGroupId].includes(cat.title)) {
        migratedRefs[cat.parentGroupId].push(cat.title);
      }
      // Skip adding to remainingCategories - effectively deleting the legacy CustomCategory
    } else {
      remainingCategories.push(cat);
    }
  }

  return { migratedRefs, remainingCategories };
}

// ─── Built-in group refs helpers ─────────────────────────────
const getBuiltinGroupRefs = (state: CustomGroupsState, builtinGroupId: string): string[] => {
  return state.builtinGroupRefs[builtinGroupId] ?? [];
};

const setBuiltinGroupRefs = (set: any, get: any, builtinGroupId: string, refs: string[]) => {
  const currentRefs = { ...get().builtinGroupRefs };
  if (refs.length === 0) {
    delete currentRefs[builtinGroupId];
  } else {
    currentRefs[builtinGroupId] = refs;
  }
  save('builtinGroupRefs', currentRefs);
  set({ builtinGroupRefs: currentRefs });
};

// ─── Store ────────────────────────────────────────────────────
export const useCustomGroupsStore = create<CustomGroupsState>((set, get) => {
  // Load and migrate legacy data
  const loadedCategories = load<CustomCategory[]>('customCategories', []);
  const { migratedRefs, remainingCategories } = migrateBuiltinGroupRefs(loadedCategories);

  // Load saved builtinGroupRefs and merge with migratedRefs (deduplicating)
  const savedBuiltinGroupRefs = load<Record<string, string[]>>('builtinGroupRefs', {});
  const mergedBuiltinGroupRefs: Record<string, string[]> = {};
  const allGroupIds = new Set([...Object.keys(migratedRefs), ...Object.keys(savedBuiltinGroupRefs)]);
  for (const groupId of allGroupIds) {
    const merged = new Set<string>([
      ...(migratedRefs[groupId] ?? []),
      ...(savedBuiltinGroupRefs[groupId] ?? []),
    ]);
    if (merged.size > 0) {
      mergedBuiltinGroupRefs[groupId] = [...merged];
    }
  }

  return {
    groups: load<CustomGroup[]>('customGroups', []),
    categories: remainingCategories,
    builtinGroupRefs: mergedBuiltinGroupRefs,
    createGroup: (title) => {
      const validatedTitle = validateTitle(title);
      const normalized = normalizeTitle(validatedTitle);

      // Check uniqueness against built-in categories, custom categories, and other custom groups
      if (getBuiltinCategoryTitles().has(normalized)) {
        throw new Error('عنوان المجموعة يتعارض مع فئة مدمجة');
      }
      for (const cat of get().categories) {
        if (normalizeTitle(cat.title) === normalized) {
          throw new Error('عنوان المجموعة يتعارض مع فئة مخصصة');
        }
      }
      for (const group of get().groups) {
        if (normalizeTitle(group.title) === normalized) {
          throw new Error('عنوان المجموعة مستخدم بالفعل لمجموعة أخرى');
        }
      }

      const id = generateGroupId();
      const now = nowISO();
      const newGroup: CustomGroup = {
        id,
        title: validatedTitle,
        categoryRefs: [],
        createdAt: now,
        updatedAt: now,
      };
      const updated = [...get().groups, newGroup];
      save('customGroups', updated);
      set({ groups: updated });
      return id;
    },

  renameGroup: (groupId, newTitle) => {
    const validatedTitle = validateTitle(newTitle);
    const normalized = normalizeTitle(validatedTitle);

    // Check uniqueness against built-in categories, custom categories, and other custom groups (excluding self)
    if (getBuiltinCategoryTitles().has(normalized)) {
      throw new Error('عنوان المجموعة يتعارض مع فئة مدمجة');
    }
    for (const cat of get().categories) {
      if (normalizeTitle(cat.title) === normalized) {
        throw new Error('عنوان المجموعة يتعارض مع فئة مخصصة');
      }
    }
    for (const group of get().groups) {
      if (group.id !== groupId && normalizeTitle(group.title) === normalized) {
        throw new Error('عنوان المجموعة مستخدم بالفعل لمجموعة أخرى');
      }
    }

    const groups = get().groups.map(g =>
      g.id === groupId ? { ...g, title: validatedTitle, updatedAt: nowISO() } : g
    );
    save('customGroups', groups);
    set({ groups });
  },

  deleteGroup: (groupId) => {
    const group = get().groups.find(g => g.id === groupId);
    if (!group) return;

    // Get custom categories that belong to this group
    const customCategoriesInGroup = get().categories.filter(
      c => c.parentGroupId === groupId
    );
    // Use category TITLES for cleanup (zekr.category is a title, not an ID)
    const customCategoryTitles = new Set(customCategoriesInGroup.map(c => c.title));

    // Remove group
    const groups = get().groups.filter(g => g.id !== groupId);
    save('customGroups', groups);

    // Remove custom categories that were in this group
    // Also clean up their zekrs, progress, favorites, orders, font overrides
    if (customCategoryTitles.size > 0) {
      const categories = get().categories.filter(c => !customCategoryTitles.has(c.title));
      save('customCategories', categories);
      set({ categories });

      // Unified cleanup for category titles
      for (const categoryTitle of customCategoryTitles) {
        get().cleanupCategoryData(categoryTitle);
      }
    }

    set({ groups });
  },

  // Unified cleanup for a category title - used by deleteCustomCategory and deleteGroup
  cleanupCategoryData: (categoryTitle: string) => {
    // Clean up custom zekrs in this category
    const customZekrStore = useCustomZekrStore.getState();
    const customAthkar = { ...customZekrStore.customAthkar };
    const customZekrIdsToDelete: string[] = [];

    for (const [id, zekr] of Object.entries(customAthkar)) {
      if (zekr.category === categoryTitle) {
        customZekrIdsToDelete.push(id);
        delete customAthkar[id];
      }
    }

    if (customZekrIdsToDelete.length > 0) {
      // Clean up localFontOverrides for the deleted zekr IDs
      const newLocalFontOverrides = { ...customZekrStore.localFontOverrides };
      for (const zekrId of customZekrIdsToDelete) {
        delete newLocalFontOverrides[zekrId];
      }

      useCustomZekrStore.getState().restoreFromBackup({
        customAthkar,
        editedAthkar: customZekrStore.editedAthkar,
        deletedAthkar: customZekrStore.deletedAthkar,
        localFontOverrides: newLocalFontOverrides,
      });

      // Remove progress, favorites, orders
      useTasbeehStore.getState().removeProgressForIds(customZekrIdsToDelete);
      usePreferenceStore.getState().removeReferencesForIds(customZekrIdsToDelete);
    }

    // Remove customOrders for this category
    const preferenceStore = usePreferenceStore.getState();
    if (preferenceStore.customOrders[categoryTitle]) {
      const newCustomOrders = { ...preferenceStore.customOrders };
      delete newCustomOrders[categoryTitle];
      usePreferenceStore.getState().restoreFromBackup({
        favorites: preferenceStore.favorites,
        customOrders: newCustomOrders,
      });
    }

    // Remove categoryVisits and lastEntryTimestamp
    const tasbeehStore = useTasbeehStore.getState();
    if (tasbeehStore.categoryVisits[categoryTitle] !== undefined ||
        tasbeehStore.lastEntryTimestamp[categoryTitle] !== undefined) {
      const newCategoryVisits = { ...tasbeehStore.categoryVisits };
      const newLastEntryTimestamp = { ...tasbeehStore.lastEntryTimestamp };
      delete newCategoryVisits[categoryTitle];
      delete newLastEntryTimestamp[categoryTitle];

      useTasbeehStore.getState().restoreFromBackup({
        dailyProgress: tasbeehStore.dailyProgress,
        lastResetDate: tasbeehStore.lastResetDate,
        completedToday: tasbeehStore.completedToday,
        categoryVisits: newCategoryVisits,
        lastEntryTimestamp: newLastEntryTimestamp,
      });
    }
  },

  // ─── Category Ref Actions (references to built-in categories) ─────

  addCategoryRef: (groupId, categoryTitle) => {
    // Allow both custom groups (group-...) and built-in groups (daily, prayer, etc.)
    const group = get().groups.find(g => g.id === groupId);
    const isBuiltinGroup = BUILTIN_GROUP_IDS.has(groupId);
    if (!group && !isBuiltinGroup) throw new Error('المجموعة غير موجودة');

    // Validate: must be a built-in category
    if (!get().isBuiltinCategoryTitle(categoryTitle)) {
      throw new Error('يمكن إضافة فئات مدمجة فقط كمرجع');
    }

    // For custom groups, check against existing refs
    if (group) {
      if (group.categoryRefs.includes(categoryTitle)) {
        throw new Error('هذه الفئة مضافة بالفعل للمجموعة');
      }
      const updatedGroups = get().groups.map(g =>
        g.id === groupId
          ? { ...g, categoryRefs: [...g.categoryRefs, categoryTitle], updatedAt: nowISO() }
          : g
      );
      save('customGroups', updatedGroups);
      set({ groups: updatedGroups });
    }
    // For built-in groups, use builtinGroupRefs field
    else {
      const currentRefs = getBuiltinGroupRefs(get(), groupId);
      if (currentRefs.includes(categoryTitle)) {
        throw new Error('هذه الفئة مضافة بالفعل للمجموعة');
      }
      // Also prevent adding a ref for a built-in category that already exists in this built-in group
      const builtinGroup = ATHKAR_GROUPS.find((g) => g.id === groupId);
      if (builtinGroup && (builtinGroup.categories as readonly string[]).includes(categoryTitle)) {
        throw new Error('هذه الفئة موجودة أصلاً في المجموعة المدمجة');
      }
      const updatedRefs = [...currentRefs, categoryTitle];
      setBuiltinGroupRefs(set, get, groupId, updatedRefs);
    }
  },

  removeCategoryRef: (groupId, categoryTitle) => {
    const group = get().groups.find(g => g.id === groupId);
    const isBuiltinGroup = BUILTIN_GROUP_IDS.has(groupId);
    if (!group && !isBuiltinGroup) throw new Error('المجموعة غير موجودة');

    if (group) {
      // Custom group - remove from categoryRefs
      const updatedGroups = get().groups.map(g =>
        g.id === groupId
          ? { ...g, categoryRefs: g.categoryRefs.filter(c => c !== categoryTitle), updatedAt: nowISO() }
          : g
      );
      save('customGroups', updatedGroups);
      set({ groups: updatedGroups });
    } else {
      // Built-in group - remove from builtinGroupRefs
      const currentRefs = getBuiltinGroupRefs(get(), groupId);
      const updatedRefs = currentRefs.filter(c => c !== categoryTitle);
      setBuiltinGroupRefs(set, get, groupId, updatedRefs);
    }
  },

  // ─── Custom Category Actions ────────────────────────────────

  createCustomCategory: (parentGroupId, title) => {
    const validatedTitle = validateTitle(title);

    // Check uniqueness globally (against built-in and custom)
    if (!get().isTitleUnique(validatedTitle)) {
      throw new Error('عنوان الفئة مستخدم بالفعل (في المدمجة أو المخصصة)');
    }

    const parentGroup = get().groups.find(g => g.id === parentGroupId);
    if (!parentGroup && !BUILTIN_GROUP_IDS.has(parentGroupId)) {
      throw new Error('المجموعة الأب غير موجودة');
    }

    const id = generateCategoryId();
    const now = nowISO();
    const newCategory: CustomCategory = {
      id,
      title: validatedTitle,
      parentGroupId,
      createdAt: now,
    };

    const updated = [...get().categories, newCategory];
    save('customCategories', updated);
    set({ categories: updated });
    return id;
  },

  renameCustomCategory: (categoryId, newTitle) => {
    const validatedTitle = validateTitle(newTitle);
    const category = get().categories.find(c => c.id === categoryId);
    if (!category) throw new Error('الفئة غير موجودة');

    // Check uniqueness (excluding self)
    if (!get().isTitleUnique(validatedTitle, categoryId)) {
      throw new Error('عنوان الفئة مستخدم بالفعل');
    }

    const oldTitle = category.title;

    // Update category
    const categories = get().categories.map(c =>
      c.id === categoryId ? { ...c, title: validatedTitle } : c
    );
    save('customCategories', categories);

    // Update customAthkar category field for zekrs in this category
    const customZekrStore = useCustomZekrStore.getState();
    const customAthkar = { ...customZekrStore.customAthkar };
    let changed = false;

    for (const [id, zekr] of Object.entries(customAthkar)) {
      if (zekr.category === oldTitle) {
        customAthkar[id] = { ...zekr, category: validatedTitle };
        changed = true;
      }
    }

    if (changed) {
      useCustomZekrStore.getState().restoreFromBackup({
        customAthkar,
        editedAthkar: customZekrStore.editedAthkar,
        deletedAthkar: customZekrStore.deletedAthkar,
        localFontOverrides: customZekrStore.localFontOverrides,
      });
    }

    // Update customOrders key
    const preferenceStore = usePreferenceStore.getState();
    if (preferenceStore.customOrders[oldTitle]) {
      const newCustomOrders = { ...preferenceStore.customOrders };
      newCustomOrders[validatedTitle] = newCustomOrders[oldTitle];
      delete newCustomOrders[oldTitle];
      usePreferenceStore.getState().restoreFromBackup({
        favorites: preferenceStore.favorites,
        customOrders: newCustomOrders,
      });
    }

    // Update categoryVisits and lastEntryTimestamp
    const tasbeehStore = useTasbeehStore.getState();
    if (tasbeehStore.categoryVisits[oldTitle] !== undefined ||
        tasbeehStore.lastEntryTimestamp[oldTitle] !== undefined) {
      const newCategoryVisits = { ...tasbeehStore.categoryVisits };
      const newLastEntryTimestamp = { ...tasbeehStore.lastEntryTimestamp };

      if (newCategoryVisits[oldTitle] !== undefined) {
        newCategoryVisits[validatedTitle] = newCategoryVisits[oldTitle];
        delete newCategoryVisits[oldTitle];
      }
      if (newLastEntryTimestamp[oldTitle] !== undefined) {
        newLastEntryTimestamp[validatedTitle] = newLastEntryTimestamp[oldTitle];
        delete newLastEntryTimestamp[oldTitle];
      }

      useTasbeehStore.getState().restoreFromBackup({
        dailyProgress: tasbeehStore.dailyProgress,
        lastResetDate: tasbeehStore.lastResetDate,
        completedToday: tasbeehStore.completedToday,
        categoryVisits: newCategoryVisits,
        lastEntryTimestamp: newLastEntryTimestamp,
      });
    }

    // Update lastDeleted snapshot if it references this category
    const lastDeleted = customZekrStore.lastDeleted;
    if (lastDeleted && lastDeleted.orderCategory === oldTitle) {
      // lastDeleted is in-memory only; update it for consistency
      // Note: lastDeleted is not persisted in backup, so we directly mutate it
      customZekrStore.lastDeleted = { ...lastDeleted, orderCategory: validatedTitle };
    }

    set({ categories });
  },

  deleteCustomCategory: (categoryId) => {
    const category = get().categories.find(c => c.id === categoryId);
    if (!category) return;

    const categoryTitle = category.title;

    // Remove category
    const categories = get().categories.filter(c => c.id !== categoryId);
    save('customCategories', categories);
    set({ categories });

    // Use unified cleanup
    get().cleanupCategoryData(categoryTitle);
  },

  // ─── Helpers ────────────────────────────────────────────────

  getGroupById: (groupId) => get().groups.find(g => g.id === groupId),

  getCategoryById: (categoryId) => get().categories.find(c => c.id === categoryId),

  getCustomCategoriesInGroup: (groupId) =>
    get().categories.filter(c => c.parentGroupId === groupId),

  getCategoryRefsInGroup: (groupId) => {
    const group = get().groups.find(g => g.id === groupId);
    return group?.categoryRefs ?? [];
  },

  getBuiltinGroupRefs: (builtinGroupId: string) => {
    return getBuiltinGroupRefs(get(), builtinGroupId);
  },

  getAllCategoryTitlesInGroup: (groupId) => {
    const group = get().groups.find(g => g.id === groupId);
    if (!group) return [];
    const customCats = get().categories
      .filter(c => c.parentGroupId === groupId)
      .map(c => c.title);
    return [...group.categoryRefs, ...customCats];
  },

  getAllCategoriesInBuiltinGroup: (builtinGroupId: string) => {
    const builtinGroup = ATHKAR_GROUPS.find(g => g.id === builtinGroupId);
    if (!builtinGroup) return [];
    const builtinRefs = getBuiltinGroupRefs(get(), builtinGroupId);
    const customCats = get().categories
      .filter(c => c.parentGroupId === builtinGroupId)
      .map(c => c.title);
    // Return built-in categories + refs + custom categories
    // Note: refs are already validated to not duplicate built-in categories
    return [...builtinGroup.categories, ...builtinRefs, ...customCats];
  },

  isTitleUnique: (title, excludeCategoryId) => {
    const normalized = normalizeTitle(title);

    // Check against built-in
    if (getBuiltinCategoryTitles().has(normalized)) return false;

    // Check against custom categories
    for (const cat of get().categories) {
      if (cat.id !== excludeCategoryId && normalizeTitle(cat.title) === normalized) {
        return false;
      }
    }

    // Check against custom group titles (groups and categories share namespace)
    for (const group of get().groups) {
      if (normalizeTitle(group.title) === normalized) return false;
    }

    return true;
  },

  isBuiltinCategoryTitle: (title) => {
    return getBuiltinCategoryTitles().has(normalizeTitle(title));
  },

  // ─── Persistence ────────────────────────────────────────────

  clearStore: () => {
    removeOwnedValue(storage, 'customGroups');
    removeOwnedValue(storage, 'customCategories');
    removeOwnedValue(storage, 'builtinGroupRefs');
    set({ groups: [], categories: [], builtinGroupRefs: {} });
  },

  hydrateForOwner: () => {
    set({
      groups: load('customGroups', []),
      categories: load('customCategories', []),
      builtinGroupRefs: load('builtinGroupRefs', {}),
    });
  },

  restoreFromBackup: (data: CustomGroupsBackup) => {
    save('customGroups', data.groups);
    save('customCategories', data.categories);
    save('builtinGroupRefs', data.builtinGroupRefs ?? {});
    set({ groups: data.groups, categories: data.categories, builtinGroupRefs: data.builtinGroupRefs ?? {} });
  },
};
});

// Invalidate cache when groups change
useCustomGroupsStore.subscribe((state) => {
  // Cache invalidation is handled by the getBuiltinCategoryTitles function
  // which is only called once. If built-in groups ever change (they don't),
  // we'd need to reset the cache.
});