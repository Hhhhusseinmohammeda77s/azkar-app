// utils/notificationState.ts
// Persisted reminder ignore/pause state and notification-banner dismissal.
// Single owner of both MMKV keys so backup export/restore, the scheduler and
// the banner always read and write the same shape.
import { createMMKV } from 'react-native-mmkv';

export type ReminderWard = 'morning' | 'evening' | 'sleep';

export interface NotificationIgnoreState {
  ignores: Partial<Record<ReminderWard, number>>;
  pausedUntil: Partial<Record<ReminderWard, number>>;
  lastCountedDate: Partial<Record<ReminderWard, string>>;
}

export interface NotificationStateBackup extends NotificationIgnoreState {
  bannerDismissed: boolean;
}

let ignoreStorage: ReturnType<typeof createMMKV> | undefined;
let bannerStorage: ReturnType<typeof createMMKV> | undefined;

const getIgnoreStorage = () =>
  (ignoreStorage ??= createMMKV({ id: 'notification-ignore-storage' }));
const getBannerStorage = () =>
  (bannerStorage ??= createMMKV({ id: 'banner-storage' }));

export const readIgnoreState = (): NotificationIgnoreState => {
  try {
    const raw = getIgnoreStorage().getString('ignoreState');
    if (raw) {
      const state: Partial<NotificationIgnoreState> = JSON.parse(raw);
      return {
        ignores: state.ignores ?? {},
        pausedUntil: state.pausedUntil ?? {},
        lastCountedDate: state.lastCountedDate ?? {},
      };
    }
  } catch {
    // Scheduling can continue with daily reminders when storage is unavailable.
  }
  return { ignores: {}, pausedUntil: {}, lastCountedDate: {} };
};

export const writeIgnoreState = (state: NotificationIgnoreState): void => {
  getIgnoreStorage().set('ignoreState', JSON.stringify(state));
};

/** تفعيل/تغيير وقت بعد مرور موعد اليوم: لا يُحسب تجاهلًا لليوم، فالتذكير
 *  لم يمرّ وهو مفعّل أصلًا (طبقة ٣). */
export const markWardCountedToday = (ward: ReminderWard, today: string): void => {
  const state = readIgnoreState();
  if (state.lastCountedDate[ward] === today) return;
  state.lastCountedDate[ward] = today;
  writeIgnoreState(state);
};

// BH2-08: global "reset everything" must also drop the ignore gradient's
// pauses, or a ward paused up to 7 days keeps suppressing fresh reminders.
export const clearNotificationIgnoreState = (): void => {
  getIgnoreStorage().remove('ignoreState');
};

export const isBannerDismissed = (): boolean =>
  getBannerStorage().getBoolean('bannerDismissed') === true;

export const setBannerDismissed = (dismissed: boolean): void => {
  getBannerStorage().set('bannerDismissed', dismissed);
};

export const readNotificationState = (): NotificationStateBackup => ({
  ...readIgnoreState(),
  bannerDismissed: isBannerDismissed(),
});

export const writeNotificationState = (state: NotificationStateBackup): void => {
  writeIgnoreState({
    ignores: state.ignores,
    pausedUntil: state.pausedUntil,
    lastCountedDate: state.lastCountedDate,
  });
  setBannerDismissed(state.bannerDismissed);
};

export const clearNotificationState = (): void => {
  clearNotificationIgnoreState();
  getBannerStorage().remove('bannerDismissed');
};
