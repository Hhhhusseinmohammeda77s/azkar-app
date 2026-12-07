# 🔔 NOTIFICATIONS_SPEC.md - مواصفات الإشعارات المحلية

> ⚠️ **تعليمات صارمة للـ AI:**
> 1. ممنوع تماماً استخدام Firebase أو OneSignal أو أي Push Notification Service خارجي.
> 2. الإشعارات محلية (Local Scheduled) 100% — بدون أي اتصال بالإنترنت.
> 3. استخدم `expo-notifications` فقط.
> 4. في Expo SDK 53 يجب استخدام `SchedulableTriggerInputTypes` — ممنوع استخدام `{ repeats: true }` القديم.
> 5. راعِ صلاحيات Android 13+ (POST_NOTIFICATIONS).
> 6. الإشعارات يجب أن تدعم Deep Linking مع Expo Router v4.

---

## 1. الفلسفة واستراتيجية العمل (Strategy)

الاستراتيجية المعتمدة: **"الإلغاء وإعادة الجدولة" (Cancel & Reschedule)**

في كل مرة يغير فيها المستخدم وقت الإشعار من الإعدادات، أو عند تشغيل التطبيق لأول مرة:

1. مسح جميع الإشعارات المجدولة مسبقاً عبر `cancelAllScheduledNotificationsAsync()`
2. قراءة الأوقات من الـ Zustand Store (المحفوظة في MMKV)
3. جدولة الإشعارات من جديد

---

## 2. الإشعارات الأساسية (Default Notifications)

القيم الافتراضية في الـ Store — قابلة للتعديل من المستخدم:

| الإشعار | الوقت الافتراضي | التكرار | الـ Deep Link |
|---|---|---|---|
| أذكار الصباح | 07:00 AM | يومي | `/athkar/أذكار الصباح` |
| أذكار المساء | 05:00 PM | يومي | `/athkar/أذكار المساء` |
| أذكار النوم | 10:00 PM | يومي | `/athkar/أذكار النوم` |
| سورة الكهف / الصلاة على النبي | 09:00 AM (الجمعة) | أسبوعي | `/group/tasbih` |

---

## 3. كود الجدولة الكامل (Scheduling Code)

> ⚠️ **للـ AI:** استخدم هذا الكود حرفياً — لا تستخدم الـ API القديم بـ `repeats: true`.

```typescript
// hooks/useNotifications.ts

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// ─── إعداد طريقة عرض الإشعار عند فتح التطبيق ───
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// ─── طلب الصلاحيات ───
export async function requestNotificationPermission(): Promise<boolean> {
  // إعداد Notification Categories للـ iOS (زرار مباشر في الإشعار)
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
}

// ─── جدولة جميع الإشعارات ───
export async function scheduleAllNotifications(settings: NotificationSettings): Promise<void> {
  // أولاً: مسح كل الإشعارات القديمة
  await Notifications.cancelAllScheduledNotificationsAsync();

  // أذكار الصباح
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

  // أذكار المساء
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

  // أذكار النوم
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

  // إشعار الجمعة — سورة الكهف والصلاة على النبي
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
        weekday: 6, // الجمعة = 6 في Expo (1=الأحد، 6=الجمعة)
        hour: settings.fridayHour,
        minute: settings.fridayMinute,
      },
    });
  }
}

// ─── إلغاء جميع الإشعارات ───
export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
```

---

## 4. نوع الـ NotificationSettings (Type)

```typescript
// أضف هذا في types/athkar.ts

export interface NotificationSettings {
  // أذكار الصباح
  morningEnabled: boolean;
  morningHour: number;    // افتراضي: 7
  morningMinute: number;  // افتراضي: 0

  // أذكار المساء
  eveningEnabled: boolean;
  eveningHour: number;    // افتراضي: 17
  eveningMinute: number;  // افتراضي: 0

  // أذكار النوم
  sleepEnabled: boolean;
  sleepHour: number;      // افتراضي: 22
  sleepMinute: number;    // افتراضي: 0

  // إشعار الجمعة
  fridayEnabled: boolean;
  fridayHour: number;     // افتراضي: 9
  fridayMinute: number;   // افتراضي: 0
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  morningEnabled: true,  morningHour: 7,  morningMinute: 0,
  eveningEnabled: true,  eveningHour: 17, eveningMinute: 0,
  sleepEnabled:   true,  sleepHour:   22, sleepMinute:   0,
  fridayEnabled:  true,  fridayHour:  9,  fridayMinute:  0,
};
```

---

## 5. الـ Zustand Store للإعدادات

```typescript
// store/useSettingsStore.ts

import { create } from 'zustand';
import { MMKV } from 'react-native-mmkv';
import {
  NotificationSettings,
  DEFAULT_NOTIFICATION_SETTINGS,
} from '@/types/athkar';
import { scheduleAllNotifications } from '@/hooks/useNotifications';

const storage = new MMKV({ id: 'settings-storage' });

interface SettingsState {
  notifications: NotificationSettings;
  athkarFontSize: 24 | 28 | 32 | 36;
  updateNotificationSetting: (
    key: keyof NotificationSettings,
    value: boolean | number
  ) => void;
  rescheduleAllNotifications: () => Promise<void>;
  setAthkarFontSize: (size: 24 | 28 | 32 | 36) => void;
}

// قراءة الإعدادات المحفوظة أو استخدام الافتراضية
const savedSettings = storage.getString('notificationSettings');
const initialSettings: NotificationSettings = savedSettings
  ? JSON.parse(savedSettings)
  : DEFAULT_NOTIFICATION_SETTINGS;

const savedFontSize = storage.getNumber('athkarFontSize');

export const useSettingsStore = create<SettingsState>((set, get) => ({
  notifications: initialSettings,
  athkarFontSize: (savedFontSize as 24 | 28 | 32 | 36) ?? 24,

  updateNotificationSetting: (key, value) => {
    const updated = { ...get().notifications, [key]: value };
    storage.set('notificationSettings', JSON.stringify(updated));
    set({ notifications: updated });
  },

  rescheduleAllNotifications: async () => {
    await scheduleAllNotifications(get().notifications);
  },

  setAthkarFontSize: (size) => {
    storage.set('athkarFontSize', size);
    set({ athkarFontSize: size });
  },
}));
```

---

## 6. استقبال الإشعار والـ Deep Linking

```typescript
// app/_layout.tsx — أضف هذا الكود داخل RootLayout component

import * as Notifications from 'expo-notifications';
import { useLastNotificationResponse } from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { I18nManager } from 'react-native';

// إجبار RTL مرة واحدة هنا فقط
I18nManager.forceRTL(true);

// داخل الـ Component:
const response = useLastNotificationResponse();
const router = useRouter();

useEffect(() => {
  const url = response?.notification?.request?.content?.data?.url;
  if (url && typeof url === 'string') {
    router.push(url as never);
  }
}, [response]);
```

---

## 7. هندسة الصلاحيات (Permissions Flow)

```
❌ لا تطلب الصلاحية فور فتح التطبيق لأول مرة — Bad UX

✅ اطلبها في إحدى الحالتين:
   1. عندما يدخل المستخدم شاشة الإعدادات
   2. عبر Banner في الشاشة الرئيسية:
      "قم بتفعيل التنبيهات للحفاظ على وردك اليومي 🔔"
```

---

## 8. واجهة الإعدادات (Settings UI Rules)

في `app/settings.tsx` يجب أن يبني الـ AI:

- **Switch (Toggle)** لكل إشعار على حدة (تفعيل/إيقاف)
- **DateTimePicker** من `@react-native-community/datetimepicker` لتغيير الوقت
- أي تغيير يستدعي فوراً `rescheduleAllNotifications()` من الـ Store

> ⚠️ **Fallback للـ AI:** إذا حصل أي مشكلة في DateTimePicker على Android، استبدله فوراً بـ `TextInput` يقبل نص بصيغة `HH:MM` — لا تضيع وقتاً في debugging المكتبة، وسجّل المشكلة في `PROGRESS.md`.

---

## 9. إعدادات app.json (Android Specifics)

```json
{
  "expo": {
    "notification": {
      "icon": "./assets/notification-icon.png",
      "color": "#10B981",
      "androidMode": "default"
    },
    "android": {
      "permissions": [
        "NOTIFICATIONS",
        "WAKE_LOCK",
        "RECEIVE_BOOT_COMPLETED",
        "android.permission.POST_NOTIFICATIONS"
      ]
    }
  }
}
```

> ⚠️ **ملاحظة:** أيقونة الإشعار (`notification-icon.png`) يجب أن تكون:
> - بيضاء بالكامل مع خلفية شفافة (Transparent background)
> - حجم 96x96px كحد أدنى
> - بدون ألوان — Android يطبّق اللون من `color` في app.json تلقائياً

---

## 10. الملفات التي يجب إنشاؤها / تعديلها

| الملف | العملية | الأولوية |
|---|---|---|
| `hooks/useNotifications.ts` | إنشاء جديد | 🔴 عالية |
| `store/useSettingsStore.ts` | إنشاء جديد | 🔴 عالية |
| `types/athkar.ts` | تعديل — إضافة `NotificationSettings` | 🔴 عالية |
| `app/_layout.tsx` | تعديل — إضافة Deep Link handler | 🔴 عالية |
| `app/settings.tsx` | إنشاء جديد | 🟡 متوسطة |
| `app.json` | تعديل — صلاحيات Android | 🟡 متوسطة |
| `assets/notification-icon.png` | إنشاء — أيقونة بيضاء شفافة | 🟡 متوسطة |
