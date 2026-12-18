import { createMMKV } from 'react-native-mmkv';
import { loadOwnedValue, saveOwnedValue } from '@/utils/localOwnerStorage';

const storage = createMMKV({ id: 'search-history-storage' });
export const SEARCH_HISTORY_KEY = 'searchHistory';

export const loadSearchHistory = (): string[] => {
  try {
    const stored = loadOwnedValue<string[]>(storage, SEARCH_HISTORY_KEY, []);
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
};

export const saveSearchHistory = (history: string[]) => {
  saveOwnedValue(storage, SEARCH_HISTORY_KEY, history);
};
