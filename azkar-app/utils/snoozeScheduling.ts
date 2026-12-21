// utils/snoozeScheduling.ts — وسم التأجيل وحفظه عبر إعادة الجدولة (01-2).
// الطابور وحده يرتّب العمليات ولا يحفظ التأجيل: إعادة جدولة شاملة بعد
// التأجيل كانت تلغيه بـcancelAll. الحل إلغاء انتقائي: التأجيل موسوم في
// data.snooze وبمعرّف ثابت لكل ورد، وإعادة الجدولة تلغي كل مجدول إلا
// تأجيل ورد ما زال مفعّلًا — فيبقى التأجيل نفسه بموعدِه الأصلي دون
// إعادة بناء محتواه أو موعده. إطفاء الورد نفسه يلغي تأجيله (نية صريحة)،
// والإلغاء الشامل الصريح (رفض الصلاحية) يبقى شاملًا كما هو.

export type SnoozeWard = 'morning' | 'evening' | 'sleep';

const SNOOZE_WARDS: readonly SnoozeWard[] = ['morning', 'evening', 'sleep'];

export const SNOOZE_IDENTIFIER_PREFIX = 'athkar-snooze-';

export const snoozeIdentifier = (ward: SnoozeWard): string =>
  `${SNOOZE_IDENTIFIER_PREFIX}${ward}`;

export interface ScheduledRequestLike {
  identifier: string;
  content: {
    data?: Record<string, unknown> | null;
  };
}

export interface NotificationSchedulerLike {
  getAllScheduledNotificationsAsync: () => Promise<ScheduledRequestLike[]>;
  cancelScheduledNotificationAsync: (identifier: string) => Promise<void>;
}

const isSnoozeWard = (value: unknown): value is SnoozeWard =>
  value === 'morning' || value === 'evening' || value === 'sleep';

/** ورد التأجيل من الوسم، أو من المعرّف الثابت إن ضاع الوسم في التسلسل. */
export const snoozeWardOf = (request: ScheduledRequestLike): SnoozeWard | null => {
  const tagged = request.content?.data?.snooze === true;
  const ward = request.content?.data?.ward;
  if (tagged && isSnoozeWard(ward)) return ward;
  if (request.identifier.startsWith(SNOOZE_IDENTIFIER_PREFIX)) {
    const suffix = request.identifier.slice(SNOOZE_IDENTIFIER_PREFIX.length);
    if (isSnoozeWard(suffix)) return suffix;
  }
  return null;
};

export const isSnoozeRequest = (request: ScheduledRequestLike): boolean =>
  snoozeWardOf(request) !== null;

/**
 * يلغي كل المجدول إلا تأجيلات الأوراد المفعّلة. كل إلغاء يُحاوَل حتى لو
 * فشل غيره، ثم يُرمى أول فشل — فلا تُجدول تذكيرات جديدة فوق قديمة ناجية
 * (تكرار)، والتأجيل لا يُمسّ في أي حال، وإعادة المحاولة التالية نظيفة.
 * تأجيل غير موسوم (من بناء أقدم) لا يُميَّز عن تذكير عودة الإيقاف
 * المجدول بتاريخ، فيُلغى كغيره — نافذته ٣٠ دقيقة بعد التحديث فقط.
 */
export const cancelScheduledExceptSnoozes = async (
  scheduler: NotificationSchedulerLike,
  enabledWards: readonly SnoozeWard[],
): Promise<{ preserved: string[]; cancelled: string[] }> => {
  const scheduled = await scheduler.getAllScheduledNotificationsAsync();
  const preserved: string[] = [];
  const cancelled: string[] = [];
  let firstFailure: unknown = null;

  for (const request of scheduled) {
    const ward = snoozeWardOf(request);
    if (ward !== null && enabledWards.includes(ward)) {
      preserved.push(request.identifier);
      continue;
    }
    try {
      await scheduler.cancelScheduledNotificationAsync(request.identifier);
      cancelled.push(request.identifier);
    } catch (error) {
      firstFailure ??= error;
    }
  }

  if (firstFailure !== null) throw firstFailure;
  return { preserved, cancelled };
};

export { SNOOZE_WARDS };
