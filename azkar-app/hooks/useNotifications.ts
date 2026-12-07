// hooks/useNotifications.ts
// إدارة الإشعارات المحلية — expo-notifications فقط

import * as Notifications from 'expo-notifications';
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
  await Notifications.setNotificationCategoryAsync('ATHKAR', [
    {
      identifier: 'OPEN',
      buttonTitle: 'افتح الأذكار',
      options: { opensAppToForeground: true },
    },
  ]);

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  return finalStatus === 'granted';
};

// ─── جدولة جميع الإشعارات ────────────────────────────────────

export const scheduleAllNotifications = async (
  settings: NotificationSettings
): Promise<void> => {
  await Notifications.cancelAllScheduledNotificationsAsync();

  if (settings.morningEnabled) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'أذكار الصباح 🌅',
        body: 'ابدأ يومك بذكر الله يحفظك ويرعاك.',
        sound: true,
        categoryIdentifier: 'ATHKAR',
        data: { url: '/athkar/أذكار الصباح' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: settings.morningHour,
        minute: settings.morningMinute,
      },
    });
  }

  if (settings.eveningEnabled) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'أذكار المساء 🌇',
        body: 'لا تنسَ ورد المساء قبل أن يأتي الليل.',
        sound: true,
        categoryIdentifier: 'ATHKAR',
        data: { url: '/athkar/أذكار المساء' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: settings.eveningHour,
        minute: settings.eveningMinute,
      },
    });
  }

  if (settings.sleepEnabled) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'أذكار النوم 🌙',
        body: 'اختم يومك بذكر الله قبل أن تنام.',
        sound: true,
        categoryIdentifier: 'ATHKAR',
        data: { url: '/athkar/أذكار النوم' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: settings.sleepHour,
        minute: settings.sleepMinute,
      },
    });
  }

  if (settings.fridayEnabled) {
    await Notifications.scheduleNotificationAsync({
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
        hour: settings.fridayHour,
        minute: settings.fridayMinute,
      },
    });
  }
};

// ─── إلغاء جميع الإشعارات ────────────────────────────────────

export const cancelAllNotifications = async (): Promise<void> => {
  await Notifications.cancelAllScheduledNotificationsAsync();
};
