// hooks/useNotifications.ts
// إدارة الإشعارات المحلية — expo-notifications فقط

import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import { useStreakStore } from '@/store/useStreakStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { DEFAULT_NOTIFICATION_SETTINGS, type NotificationSettings } from '@/types/athkar';
import { getTodayDateString, getMergedAthkar } from '@/utils/athkarHelpers';
import { createScheduleQueue } from '@/utils/scheduleQueue';
import { cancelScheduledExceptSnoozes, snoozeIdentifier } from '@/utils/snoozeScheduling';
import {
  getCurrentMoment,
  getMomentWindows,
  setMomentWindows,
  getMomentLabel,
  getNightModeOverride,
  setNightModeOverride,
} from '@/utils/moments';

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

const wards = ['morning', 'evening', 'sleep'] as const;
type Ward = (typeof wards)[number];

const wardDetails = {
  morning: { category: 'أذكار الصباح', title: 'تذكير ورد الصباح', moment: 'morning' },
  evening: { category: 'أذكار المساء', title: 'تذكير ورد المساء', moment: 'evening' },
  sleep: { category: 'أذكار النوم', title: 'تذكير ورد النوم', moment: 'night' },
} as const;

const isWard = (value: unknown): value is Ward =>
  value === 'morning' || value === 'evening' || value === 'sleep';

export const getHabitSuggestion = (ward: Ward): { hour: number; minute: number } | null => {
  const timestamp = useTasbeehStore.getState().lastEntryTimestamp[wardDetails[ward].category];
  if (timestamp == null) return null;

  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return null;
  return { hour: date.getHours(), minute: date.getMinutes() };
};

import {
  clearNotificationIgnoreState,
  readIgnoreState,
  writeIgnoreState,
} from '@/utils/notificationState';

export { clearNotificationIgnoreState };

export const evaluateReminderIgnores = (settings: NotificationSettings): void => {
  const now = new Date();
  const today = getTodayDateString();
  const completion = useStreakStore.getState().completionHistory[today];
  const state = readIgnoreState();
  let changed = false;

  for (const ward of wards) {
    if (!settings[`${ward}Enabled`]) continue;

    const complete = Array.isArray(completion)
      ? completion.some((category) => category === ward)
      : Boolean(completion?.[ward]);

    if (complete) {
      if (state.ignores[ward]) {
        state.ignores[ward] = 0;
        changed = true;
      }
      continue;
    }

    if ((state.pausedUntil[ward] ?? 0) > now.getTime() || state.lastCountedDate[ward] === today) {
      continue;
    }

    const reminderTime = new Date(now.getTime());
    reminderTime.setHours(settings[`${ward}Hour`], settings[`${ward}Minute`], 0, 0);
    if (now.getTime() <= reminderTime.getTime()) continue;

    state.lastCountedDate[ward] = today;
    const ignores = (state.ignores[ward] ?? 0) + 1;
    if (ignores >= 3) {
      state.pausedUntil[ward] = now.getTime() + 7 * 24 * 60 * 60 * 1000;
      state.ignores[ward] = 0;
    } else {
      state.ignores[ward] = ignores;
    }
    changed = true;
  }

  if (changed) writeIgnoreState(state);
};

// ASSUMPTION: "ignored" means the reminder time passed and the ward is still
// incomplete when the app becomes active. A user who never opens the app is
// never counted. Read MMKV directly because the settings store imports this file.
try {
  let settingsStorage: ReturnType<typeof createMMKV> | undefined;
  AppState.addEventListener('change', (appState) => {
    if (appState !== 'active') return;

    try {
      let settings = DEFAULT_NOTIFICATION_SETTINGS;
      try {
        settingsStorage ??= createMMKV({ id: 'settings-storage' });
        const raw = settingsStorage.getString('notificationSettings');
        if (raw) {
          const parsed: NotificationSettings = JSON.parse(raw);
          if (wards.every((ward) =>
            typeof parsed[`${ward}Enabled`] === 'boolean' &&
            Number.isInteger(parsed[`${ward}Hour`]) &&
            Number.isInteger(parsed[`${ward}Minute`])
          )) {
            settings = parsed;
          }
        }
      } catch {
        // Use the defaults if the persisted settings cannot be read.
      }

      // بلا صلاحية لم يصل تذكير أصلًا فلا «تجاهل» يُحسب ولا إيقاف يتراكم
      // على نية محفوظة؛ العدّ يبدأ حين يصل التذكير فعلًا (طبقة ٣).
      void hasNotificationPermission().then((granted) => {
        if (granted) evaluateReminderIgnores(settings);
      }).catch(() => {});
    } catch {
      // Foreground transitions must succeed even if a store is unavailable.
    }
  });
} catch {
  // AppState may be unavailable during native initialization.
}

// ─── طلب الصلاحيات ───────────────────────────────────────────

export const requestNotificationPermission = async (): Promise<boolean> => {
  try {
    await Notifications.setNotificationCategoryAsync('ATHKAR', [
      {
        identifier: 'OPEN',
        buttonTitle: 'افتح الأذكار',
        options: { opensAppToForeground: true },
      },
      {
        identifier: 'MARK_DONE',
        buttonTitle: 'أكملت',
        options: { opensAppToForeground: false },
      },
      {
        identifier: 'SNOOZE_30',
        buttonTitle: 'أجّل 30 دقيقة',
        options: { opensAppToForeground: false },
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

/** حالة الصلاحية كاملة: زر الإصلاح يفرّق بين طلب أول مرة وإعدادات النظام. */
export const getNotificationPermissionState = async (): Promise<{
  status: 'granted' | 'denied' | 'undetermined';
  canAskAgain: boolean;
}> => {
  try {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    return {
      status: status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined',
      canAskAgain: canAskAgain !== false,
    };
  } catch {
    return { status: 'undetermined', canAskAgain: true };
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

// تسلسل الجدولة والإلغاء: فحص revision قبل scheduleNotificationAsync لا
// يكفي — عملية بدأت فعلًا قد تهبط بعد إلغاء/جدولة أحدث فتُحيي تذكيرًا
// مطفأً أو تكرّره. طابور واحد يجعل كل عملية ذرّية بالنسبة لأخواتها.
// 01-2: التأجيل يمر عبر الطابور نفسه وموسوم (data.snooze + معرّف ثابت)،
// وإعادة الجدولة تلغي انتقائيًا كل مجدول إلا تأجيل ورد مفعّل — فلا يضيع
// التأجيل في أي ترتيب: قبل إعادة الجدولة أو بعدها.
const enqueueSchedule = createScheduleQueue();

export const handleNotificationAction = async (
  response: Notifications.NotificationResponse
): Promise<void> => {
  const { actionIdentifier } = response;
  const { content } = response.notification.request;
  const ward = content.data?.ward;
  if (!isWard(ward)) return;

  if (actionIdentifier === 'MARK_DONE') {
    useStreakStore.getState().markCategoryComplete(ward, getTodayDateString());
    // R3-01: also complete the ward's daily progress. The streak mark alone
    // left the ward itself incomplete — the Now screen's resume (firstIncomplete)
    // and the reading screen (allCompleted effect) both derive from dailyProgress,
    // so the ward would still open at an unfinished zekr after "أكملت". Complete
    // every not-yet-complete zekr in the merged list.
    // CORRECTION (coordinator verification): incrementCount adds exactly 1 per
    // call (its second argument is the completion TARGET, not an amount), so a
    // single call left a 3x zekr at 1/3 and the ward still incomplete. Repeat
    // it until each zekr reaches its target — the call itself guards the
    // completedToday/total-count side effects to once per zekr.
    const category = wardDetails[ward].category;
    const { customAthkar, editedAthkar, deletedAthkar } = useCustomZekrStore.getState();
    const merged = getMergedAthkar(
      category,
      useTasbeehStore.getState().dailyProgress,
      { customAthkar, editedAthkar, deletedAthkar },
    );
    for (const zekr of merged) {
      if (zekr.isCompleted) continue;
      const target = zekr.count ?? 1;
      for (let n = zekr.currentCount; n < target; n++) {
        useTasbeehStore.getState().incrementCount(zekr.id, target);
      }
    }
  } else if (actionIdentifier === 'SNOOZE_30') {
    await enqueueSchedule(() => Notifications.scheduleNotificationAsync({
      identifier: snoozeIdentifier(ward),
      content: {
        title: content.title,
        body: content.body,
        // الوسم ما يميّز التأجيل عند الإلغاء الانتقائي في إعادة الجدولة.
        data: { ...content.data, ward, snooze: true },
        sound: content.sound ?? false,
        categoryIdentifier: 'ATHKAR',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(Date.now() + 30 * 60 * 1000),
        channelId: Platform.OS === 'android' ? 'default' : undefined,
      },
    }));
  }
};

// ─── جدولة جميع الإشعارات ────────────────────────────────────

let scheduleRevision = 0;

export const scheduleAllNotifications = (
  settings: NotificationSettings,
  reminderTypes?: Partial<Record<Ward, 'quiet' | 'alarm'>>
): Promise<void> => enqueueSchedule(() => scheduleAllNow(settings, reminderTypes));

const scheduleAllNow = async (
  settings: NotificationSettings,
  reminderTypes?: Partial<Record<Ward, 'quiet' | 'alarm'>>
): Promise<void> => {
  const revision = ++scheduleRevision;
  // إلغاء انتقائي لا cancelAll: تأجيل ورد مفعّل يبقى بموعدِه، وتأجيل
  // ورد أُطفئ يُلغى مع تذكيره. فشل إلغاء يوقف الجدولة الجديدة بدل
  // تكديسها فوق قديمة ناجية، والتأجيل لا يُمسّ.
  await cancelScheduledExceptSnoozes(
    Notifications,
    wards.filter((ward) => settings[`${ward}Enabled`]),
  );
  const channelId = Platform.OS === 'android' ? 'default' : undefined;

  const schedule = async (request: Parameters<typeof Notifications.scheduleNotificationAsync>[0]) => {
    if (revision !== scheduleRevision) return;
    await Notifications.scheduleNotificationAsync(request);
  };

  const { pausedUntil } = readIgnoreState();
  for (const ward of wards) {
    if (!settings[`${ward}Enabled`]) continue;

    const { title, category, moment } = wardDetails[ward];
    const hour = settings[`${ward}Hour`];
    const minute = settings[`${ward}Minute`];
    const clock = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const content = {
      title,
      body: `${getMomentLabel(moment)}، ${clock} — ابدأ وردك الآن`,
      sound: reminderTypes?.[ward] !== 'quiet',
      categoryIdentifier: 'ATHKAR',
      data: { url: `/athkar/${encodeURIComponent(category)}`, ward },
    };

    const now = new Date();
    if ((pausedUntil[ward] ?? 0) > now.getTime()) {
      // موعد العودة المعلن في الصف هو المجدول فعلاً: أول وقت تذكير
      // عند انتهاء الإيقاف أو بعده — لا «بعد ٧ أيام من آخر إعادة جدولة».
      const date = new Date(pausedUntil[ward]!);
      date.setHours(hour, minute, 0, 0);
      if (date.getTime() < pausedUntil[ward]!) date.setDate(date.getDate() + 1);
      await schedule({
        content,
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, channelId, date },
      });
    } else {
      await schedule({
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          channelId,
          hour,
          minute,
        },
      });
    }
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

// إلغاء شامل صريح (رفض الصلاحية): يشمل التأجيل عمدًا — بلا صلاحية لا
// يصل شيء. حفظ التأجيل خاص بإعادة الجدولة أعلاه لا بهذا المسار.
export const cancelAllNotifications = (): Promise<void> => enqueueSchedule(async () => {
  scheduleRevision++;
  await Notifications.cancelAllScheduledNotificationsAsync();
});
