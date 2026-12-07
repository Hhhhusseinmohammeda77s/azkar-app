// store/useSettingsStore.ts
// إدارة إعدادات التطبيق — Zustand + MMKV v4

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import {
  NotificationSettings,
  DEFAULT_NOTIFICATION_SETTINGS,
} from '@/types/athkar';
import { scheduleAllNotifications, cancelAllNotifications } from '@/hooks/useNotifications';

// ─── MMKV Instance (v4 API) ───────────────────────────────────

const storage = createMMKV({ id: 'settings-storage' });

// ─── قراءة الإعدادات المحفوظة ─────────────────────────────────

const loadNotificationSettings = (): NotificationSettings => {
  const saved = storage.getString('notificationSettings');
  if (!saved) return DEFAULT_NOTIFICATION_SETTINGS;
  try {
    return JSON.parse(saved) as NotificationSettings;
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
};

const loadFontSize = (): number => {
  const saved = storage.getNumber('athkarFontSize');
  if (saved !== undefined && saved >= 16 && saved <= 60) {
    return saved;
  }
  return 24;
};

const loadTextAlignment = (): 'right' | 'justify' => {
  const saved = storage.getString('textAlignment');
  if (saved === 'right' || saved === 'justify') return saved;
  return 'right';
};

// ─── Interface ────────────────────────────────────────────────

interface SettingsState {
  notifications: NotificationSettings;
  athkarFontSize: number;
  textAlignment: 'right' | 'justify';
  updateNotificationSetting: (
    key: keyof NotificationSettings,
    value: boolean | number
  ) => void;
  rescheduleAllNotifications: () => Promise<void>;
  setAthkarFontSize: (size: number) => void;
  setTextAlignment: (alignment: 'right' | 'justify') => void;
  clearStore: () => Promise<void>;
}

// ─── Store ────────────────────────────────────────────────────

export const useSettingsStore = create<SettingsState>((set, get) => ({
  notifications:  loadNotificationSettings(),
  athkarFontSize: loadFontSize(),
  textAlignment:  loadTextAlignment(),

  updateNotificationSetting: (
    key: keyof NotificationSettings,
    value: boolean | number
  ) => {
    const updated = { ...get().notifications, [key]: value };
    storage.set('notificationSettings', JSON.stringify(updated));
    set({ notifications: updated });
  },

  rescheduleAllNotifications: async () => {
    await scheduleAllNotifications(get().notifications);
  },

  setAthkarFontSize: (size: number) => {
    storage.set('athkarFontSize', size);
    set({ athkarFontSize: size });
  },

  setTextAlignment: (alignment: 'right' | 'justify') => {
    storage.set('textAlignment', alignment);
    set({ textAlignment: alignment });
  },

  clearStore: async () => {
    storage.clearAll();
    set({
      notifications: DEFAULT_NOTIFICATION_SETTINGS,
      athkarFontSize: 24,
      textAlignment: 'right',
    });
    await scheduleAllNotifications(DEFAULT_NOTIFICATION_SETTINGS);
  },
}));
