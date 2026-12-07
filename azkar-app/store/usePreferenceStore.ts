import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { useCustomZekrStore } from './useCustomZekrStore';

const storage = createMMKV({ id: 'preferences-storage' });

const loadFavorites = (): string[] => {
  const saved = storage.getString('favorites');
  if (!saved) return [];
  try {
    return JSON.parse(saved) as string[];
  } catch {
    return [];
  }
};

const loadCustomOrders = (): Record<string, string[]> => {
  const saved = storage.getString('customOrders');
  if (!saved) return {};
  try {
    return JSON.parse(saved) as Record<string, string[]>;
  } catch {
    return {};
  }
};

interface PreferenceState {
  favorites: string[];
  customOrders: Record<string, string[]>;
  toggleFavorite: (id: string) => void;
  moveZekr: (category: string, id: string, direction: 'up' | 'down', fullListIds: string[]) => void;
  resetCategoryPreferences: (category: string) => void;
  clearStore: () => void;
}

export const usePreferenceStore = create<PreferenceState>((set, get) => ({
  favorites: loadFavorites(),
  customOrders: loadCustomOrders(),

  toggleFavorite: (id: string) => {
    const { favorites } = get();
    const newFavorites = favorites.includes(id)
      ? favorites.filter((fav) => fav !== id)
      : [...favorites, id];
    
    storage.set('favorites', JSON.stringify(newFavorites));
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
    storage.set('customOrders', JSON.stringify(newCustomOrders));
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

    storage.set('customOrders', JSON.stringify(newCustomOrders));
    storage.set('favorites', JSON.stringify(newFavorites));
    set({ customOrders: newCustomOrders, favorites: newFavorites });
  },
  
  clearStore: () => {
    storage.clearAll();
    set({
      favorites: [],
      customOrders: {},
    });
  }
}));
