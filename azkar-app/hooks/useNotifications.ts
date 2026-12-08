// hooks/useNotifications.ts
// إدارة الإشعارات المحلية — expo-notifications فقط

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { NotificationSettings } from '@/types/athkar';

// ─── إعداد طريقة عرض الإشعار عند فتح التطبيق ───────────────

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// ─── طلب الصلاحيات ───────────────────────────────────────────

export const requestNotificationPermission = async (): Promise<boolean> => {
  try {
    await Notifications.setNotificationCategoryAsync('ATHKAR', [
      {
        identifier: 'OPEN',
        buttonTitle: 'افتح الأذكار',
        options: { opensAppToForeground: true },
      },
    ]);

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'تنبيهات الأذكار',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    return finalStatus === 'granted';
  } catch {
    return false;
  }
};

export const hasNotificationPermission = async (): Promise<boolean> => {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
};

// ─── جدولة جميع الإشعارات ────────────────────────────────────

let scheduleRevision = 0;

export const scheduleAllNotifications = async (
  settings: NotificationSettings
): Promise<void> => {
  const revision = ++scheduleRevision;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const channelId = Platform.OS === 'android' ? 'default' : undefined;

  const schedule = async (request: Parameters<typeof Notifications.scheduleNotificationAsync>[0]) => {
    if (revision !== scheduleRevision) return;
    await Notifications.scheduleNotificationAsync(request);
  };

  if (settings.morningEnabled) {
    await schedule({
      content: {
        title: 'أذكار الصباح 🌅',
        body: 'ابدأ يومك بذكر الله يحفظك ويرعاك.',
        sound: true,
        categoryIdentifier: 'ATHKAR',
        data: { url: `/athkar/${encodeURIComponent('أذكار الصباح')}` },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        channelId,
        hour: settings.morningHour,
        minute: settings.morningMinute,
      },
    });
  }

  if (settings.eveningEnabled) {
    await schedule({
      content: {
        title: 'أذكار المساء 🌇',
        body: 'لا تنسَ ورد المساء قبل أن يأتي الليل.',
        sound: true,
        categoryIdentifier: 'ATHKAR',
        data: { url: `/athkar/${encodeURIComponent('أذكار المساء')}` },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        channelId,
        hour: settings.eveningHour,
        minute: settings.eveningMinute,
      },
    });
  }

  if (settings.sleepEnabled) {
    await schedule({
      content: {
        title: 'أذكار النوم 🌙',
        body: 'اختم يومك بذكر الله قبل أن تنام.',
        sound: true,
        categoryIdentifier: 'ATHKAR',
        data: { url: `/athkar/${encodeURIComponent('أذكار النوم')}` },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        channelId,
        hour: settings.sleepHour,
        minute: settings.sleepMinute,
      },
    });
  }

  if (settings.fridayEnabled) {
    await schedule({
      content: {
        title: 'يوم الجمعة المبارك 🕌',
        body: 'أكثر من الصلاة على النبي ﷺ وتذكر سورة الكهف.',
        sound: true,
        categoryIdentifier: 'ATHKAR',
        data: { url: '/group/tasbih' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 6,
        channelId,
        hour: settings.fridayHour,
        minute: settings.fridayMinute,
      },
    });
  }
};

// ─── إلغاء جميع الإشعارات ────────────────────────────────────

export const cancelAllNotifications = async (): Promise<void> => {
  scheduleRevision++;
  await Notifications.cancelAllScheduledNotificationsAsync();
};
