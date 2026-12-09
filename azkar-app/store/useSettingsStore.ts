// store/useSettingsStore.ts
// إدارة إعدادات التطبيق — Zustand + MMKV v4

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import {
  NotificationSettings,
  DEFAULT_NOTIFICATION_SETTINGS,
} from '@/types/athkar';
import { scheduleAllNotifications, hasNotificationPermission, cancelAllNotifications } from '@/hooks/useNotifications';
import type { ThemeMode } from '@/constants/theme';

// ─── MMKV Instance (v4 API) ───────────────────────────────────

const storage = createMMKV({ id: 'settings-storage' });

type ReminderWard = 'morning' | 'evening' | 'sleep';
type ReminderType = 'quiet' | 'alarm';
type ReminderTypes = Partial<Record<ReminderWard, ReminderType>>;

const freshNotificationSettings = {
  ...DEFAULT_NOTIFICATION_SETTINGS,
  sleepEnabled: false,
};

// ─── قراءة الإعدادات المحفوظة ─────────────────────────────────

const loadNotificationSettings = (): NotificationSettings => {
  const saved = storage.getString('notificationSettings');
  if (!saved) return freshNotificationSettings;
  try {
    return JSON.parse(saved) as NotificationSettings;
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
};

const loadReminderTypes = (): ReminderTypes => {
  const saved = storage.getString('reminderTypes');
  if (!saved) return {};
  try {
    return JSON.parse(saved) as ReminderTypes;
  } catch {
    return {};
  }
};

const loadFontSize = (): number => {
  const saved = storage.getNumber('athkarFontSize');
  if (saved !== undefined && saved >= 16 && saved <= 60) {
    return saved;
  }
  return 24;
};

const loadThemeMode = (): ThemeMode => {
  const saved = storage.getString('themeMode');
  return saved === 'light' ? 'light' : 'dark';
};

interface SettingsState {
  notifications: NotificationSettings;
  reminderTypes: ReminderTypes;
  athkarFontSize: number;
  themeMode: ThemeMode;
  updateNotificationSetting: (
    key: keyof NotificationSettings,
    value: boolean | number
  ) => void;
  setReminderType: (ward: ReminderWard, type: ReminderType) => void;
  rescheduleAllNotifications: () => Promise<void>;
  setAthkarFontSize: (size: number) => void;
  setThemeMode: (mode: ThemeMode) => void;
  clearStore: () => Promise<void>;
  reconcileNotificationPermission: () => Promise<boolean>;
}

// ─── Store ────────────────────────────────────────────────────

export const useSettingsStore = create<SettingsState>((set, get) => ({
  notifications:  loadNotificationSettings(),
  reminderTypes:  loadReminderTypes(),
  athkarFontSize: loadFontSize(),
  themeMode:      loadThemeMode(),

  updateNotificationSetting: (
    key: keyof NotificationSettings,
    value: boolean | number
  ) => {
    const updated = { ...get().notifications, [key]: value };
    storage.set('notificationSettings', JSON.stringify(updated));
    set({ notifications: updated });
  },

  setReminderType: async (ward, type) => {
    const updated = { ...get().reminderTypes, [ward]: type };
    storage.set('reminderTypes', JSON.stringify(updated));
    set({ reminderTypes: updated });
    await get().rescheduleAllNotifications();
  },

  rescheduleAllNotifications: async () => {
    await scheduleAllNotifications(get().notifications, get().reminderTypes);
  },

  reconcileNotificationPermission: async () => {
    const { morningEnabled, eveningEnabled, sleepEnabled, fridayEnabled } = get().notifications;
    if (!morningEnabled && !eveningEnabled && !sleepEnabled && !fridayEnabled) return true;
    const granted = await hasNotificationPermission();
    if (granted) return true;
    const updated = Object.fromEntries(
      Object.entries(get().notifications).map(([key, value]) => [
        key,
        key.endsWith('Enabled') ? false : value,
      ])
    ) as NotificationSettings;
    storage.set('notificationSettings', JSON.stringify(updated));
    set({ notifications: updated });
    await cancelAllNotifications();
    return false;
  },

  setAthkarFontSize: (size: number) => {
    storage.set('athkarFontSize', size);
    set({ athkarFontSize: size });
  },

  setThemeMode: (mode: ThemeMode) => {
    storage.set('themeMode', mode);
    set({ themeMode: mode });
  },

  clearStore: async () => {
    storage.clearAll();
    set({
      notifications: freshNotificationSettings,
      reminderTypes: {},
      athkarFontSize: 24,
      themeMode: 'dark',
    });
    await get().rescheduleAllNotifications();
  },
}));
