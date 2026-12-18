import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { loadOwnedValue, saveOwnedValue, removeOwnedValue } from '@/utils/localOwnerStorage';
import { useCustomZekrStore } from './useCustomZekrStore';

const storage = createMMKV({ id: 'preferences-storage' });

const loadFavorites = (): string[] =>
  loadOwnedValue(storage, 'favorites', []);

const loadCustomOrders = (): Record<string, string[]> =>
  loadOwnedValue(storage, 'customOrders', {});

interface PreferenceState {
  favorites: string[];
  customOrders: Record<string, string[]>;
  toggleFavorite: (id: string) => void;
  moveZekr: (category: string, id: string, direction: 'up' | 'down', fullListIds: string[]) => void;
  resetCategoryPreferences: (category: string) => void;
  clearStore: () => void;
  hydrateForOwner: () => void;
  removeReferencesForIds: (ids: string[]) => void;
  // Wave 3 (Toast undo): أعد مرجعيات ذكر محذوف — المفضلة وموضعه في الترتيب.
  restoreReferences: (id: string, wasFavorite: boolean, orderCategory: string | null, orderIndex: number, favoriteIndex: number) => void;
  restoreFromBackup: (data: PreferencesBackup) => void;
}

export type PreferencesBackup = Pick<PreferenceState, 'favorites' | 'customOrders'>;

export const usePreferenceStore = create<PreferenceState>((set, get) => ({
  favorites: loadFavorites(),
  customOrders: loadCustomOrders(),

  toggleFavorite: (id: string) => {
    const { favorites } = get();
    const newFavorites = favorites.includes(id)
      ? favorites.filter((fav) => fav !== id)
      : [...favorites, id];
    
    saveOwnedValue(storage, 'favorites', newFavorites);
    set({ favorites: newFavorites });
  },

  moveZekr: (category: string, id: string, direction: 'up' | 'down', fullListIds: string[]) => {
    const { customOrders } = get();
    let currentOrder = customOrders[category];
    
    // Initialize if not exists
    if (!currentOrder || currentOrder.length !== fullListIds.length) {
      // Merge: Keep existing custom order, append new items from fullListIds
      const existingItems = currentOrder || [];
      const newItems = fullListIds.filter(fid => !existingItems.includes(fid));
      currentOrder = [...existingItems, ...newItems];
    }
    
    const index = currentOrder.indexOf(id);
    if (index === -1) return;

    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= currentOrder.length) return;

    const newOrder = [...currentOrder];
    // Swap elements
    [newOrder[index], newOrder[newIndex]] = [newOrder[newIndex], newOrder[index]];

    const newCustomOrders = { ...customOrders, [category]: newOrder };
    saveOwnedValue(storage, 'customOrders', newCustomOrders);
    set({ customOrders: newCustomOrders });
  },

  resetCategoryPreferences: (category: string) => {
    const { customOrders, favorites } = get();
    
    // Reset custom order for this category
    const newCustomOrders = { ...customOrders };
    delete newCustomOrders[category];
    
    // Filter out favorites that correspond to deleted custom athkar for this category
    const customAthkar = useCustomZekrStore.getState().customAthkar;
    const customIdsForCategory = Object.entries(customAthkar)
      .filter(([, zekr]) => zekr.category === category)
      .map(([id]) => id);
    
    const newFavorites = favorites.filter(favId => !customIdsForCategory.includes(favId));

    saveOwnedValue(storage, 'customOrders', newCustomOrders);
    saveOwnedValue(storage, 'favorites', newFavorites);
    set({ customOrders: newCustomOrders, favorites: newFavorites });
  },
  
  clearStore: () => {
    removeOwnedValue(storage, 'favorites');
    removeOwnedValue(storage, 'customOrders');
    set({
      favorites: [],
      customOrders: {},
    });
  },

  hydrateForOwner: () => {
    set({ favorites: loadFavorites(), customOrders: loadCustomOrders() });
  },

  removeReferencesForIds: (ids) => {
    const idsToRemove = new Set(ids);
    const favorites = get().favorites.filter((id) => !idsToRemove.has(id));
    const customOrders = Object.fromEntries(
      Object.entries(get().customOrders).map(([category, order]) => [
        category,
        order.filter((id) => !idsToRemove.has(id)),
      ])
    );
    saveOwnedValue(storage, 'favorites', favorites);
    saveOwnedValue(storage, 'customOrders', customOrders);
    set({ favorites, customOrders });
  },

  restoreReferences: (id, wasFavorite, orderCategory, orderIndex, favoriteIndex) => {
    const favorites = [...get().favorites];
    if (wasFavorite && !favorites.includes(id)) {
      favorites.splice(Math.max(0, Math.min(favoriteIndex, favorites.length)), 0, id);
    }
    const customOrders = { ...get().customOrders };
    if (orderCategory !== null) {
      const order = [...(customOrders[orderCategory] ?? [])];
      if (!order.includes(id)) {
        const index = Math.max(0, Math.min(orderIndex, order.length));
        order.splice(index, 0, id);
        customOrders[orderCategory] = order;
      }
    }
    saveOwnedValue(storage, 'favorites', favorites);
    saveOwnedValue(storage, 'customOrders', customOrders);
    set({ favorites, customOrders });
  },

  restoreFromBackup: (data) => {
    saveOwnedValue(storage, 'favorites', data.favorites);
    saveOwnedValue(storage, 'customOrders', data.customOrders);
    set({ favorites: data.favorites, customOrders: data.customOrders });
  }
}));
