// utils/reminderLabel.ts — حالة تذكير صادقة: علم الإعدادات وحده لا يعني
// أن التذكير سيصل؛ مستخدم قديم سُحب إذن إشعاراته كان يرى «مفعّل الساعة…»
// في الرئيسية بجوار بانر «فعّل الإشعارات» حتى زيارة الإعدادات.

export type ReminderPermission = 'granted' | 'denied' | 'undetermined' | null;

export type ReminderStatus = 'off' | 'on' | 'no-permission' | 'checking';

/**
 * off: غير مفعّل في الإعدادات. on: مفعّل والإذن ممنوح فعلًا.
 * no-permission: مفعّل في الإعدادات لكن الإذن مسحوب/غير ممنوح فلن يصل.
 * checking: الإذن لم يُفحص بعد — لا ادعاء «مفعّل» قبل الفحص.
 */
export const reminderStatus = (
  enabled: boolean,
  permission: ReminderPermission,
): ReminderStatus => {
  if (!enabled) return 'off';
  if (permission === null) return 'checking';
  return permission === 'granted' ? 'on' : 'no-permission';
};
