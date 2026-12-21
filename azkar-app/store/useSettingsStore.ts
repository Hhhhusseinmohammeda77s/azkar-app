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

// مستخدم جديد: كل التذكيرات مطفأة حتى يفعّلها بنفسه ويمنح الإذن.
// الافتراضي «مفعّل» بلا إذن كان يجعل الرئيسية تقول «تذكير مفعّل»
// والإعدادات تقول العكس بعد أول زيارة (مصالحة الإذن تصفّرها).
const freshNotificationSettings = {
  ...DEFAULT_NOTIFICATION_SETTINGS,
  morningEnabled: false,
  eveningEnabled: false,
  sleepEnabled: false,
  fridayEnabled: false,
};

// ─── قراءة الإعدادات المحفوظة ─────────────────────────────────

const loadNotificationSettings = (): NotificationSettings => {
  const saved = storage.getString('notificationSettings');
  if (!saved) return freshNotificationSettings;
  try {
    const parsed = JSON.parse(saved) as Partial<NotificationSettings>;
    if (!parsed || typeof parsed !== 'object') return freshNotificationSettings;
    // BH2-05: a partial/corrupt blob must not yield undefined hours/minutes
    // (they would reach the notification triggers). Merge per-key over the
    // defaults, same rule set as the useNotifications foreground listener.
    const merged = { ...freshNotificationSettings } as unknown as Record<string, unknown>;
    (Object.keys(freshNotificationSettings) as (keyof NotificationSettings)[]).forEach((key) => {
      const value = parsed[key];
      if (key.endsWith('Enabled')) {
        if (typeof value === 'boolean') merged[key] = value;
      } else if (key.endsWith('Hour')) {
        if (Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 23) {
          merged[key] = value;
        }
      } else if (key.endsWith('Minute')) {
        if (Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 59) {
          merged[key] = value;
        }
      }
    });
    return merged as unknown as NotificationSettings;
  } catch {
    return freshNotificationSettings;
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

const loadShowAfterPrayerShortcut = (): boolean =>
  storage.getBoolean('showAfterPrayerShortcut') ?? true;

interface SettingsState {
  notifications: NotificationSettings;
  reminderTypes: ReminderTypes;
  athkarFontSize: number;
  themeMode: ThemeMode;
  showAfterPrayerShortcut: boolean;
  updateNotificationSetting: (
    key: keyof NotificationSettings,
    value: boolean | number
  ) => void;
  setReminderType: (ward: ReminderWard, type: ReminderType) => void;
  rescheduleAllNotifications: () => Promise<void>;
  setAthkarFontSize: (size: number) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setShowAfterPrayerShortcut: (show: boolean) => void;
  clearStore: () => Promise<void>;
  reconcileNotificationPermission: () => Promise<boolean>;
  restoreFromBackup: (data: SettingsBackup) => void;
}

export type SettingsBackup = Pick<SettingsState,
  'notifications' | 'reminderTypes' | 'athkarFontSize' | 'themeMode' | 'showAfterPrayerShortcut'>;

// ─── Store ────────────────────────────────────────────────────

export const useSettingsStore = create<SettingsState>((set, get) => ({
  notifications:  loadNotificationSettings(),
  reminderTypes:  loadReminderTypes(),
  athkarFontSize: loadFontSize(),
  themeMode:      loadThemeMode(),
  showAfterPrayerShortcut: loadShowAfterPrayerShortcut(),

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
    if (granted) {
      // BH2-07: permission granted but schedules may be missing (denied toggle
      // earlier, or granted via the banner's system-settings path) — reschedule
      // so enabled reminders actually fire. Idempotent when already scheduled.
      await get().rescheduleAllNotifications();
      return true;
    }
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

  setShowAfterPrayerShortcut: (show: boolean) => {
    storage.set('showAfterPrayerShortcut', show);
    set({ showAfterPrayerShortcut: show });
  },

  clearStore: async () => {
    storage.clearAll();
    set({
      notifications: freshNotificationSettings,
      reminderTypes: {},
      athkarFontSize: 24,
      themeMode: 'dark',
      showAfterPrayerShortcut: true,
    });
    await get().rescheduleAllNotifications();
  },

  restoreFromBackup: (data) => {
    storage.set('notificationSettings', JSON.stringify(data.notifications));
    storage.set('reminderTypes', JSON.stringify(data.reminderTypes));
    storage.set('athkarFontSize', data.athkarFontSize);
    storage.set('themeMode', data.themeMode);
    storage.set('showAfterPrayerShortcut', data.showAfterPrayerShortcut);
    set({
      notifications: data.notifications,
      reminderTypes: data.reminderTypes,
      athkarFontSize: data.athkarFontSize,
      themeMode: data.themeMode,
      showAfterPrayerShortcut: data.showAfterPrayerShortcut,
    });
  },
}));
