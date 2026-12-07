// types/athkar.ts
// ⚠️ هذا الملف موجود مسبقاً — لا تعيد كتابته أو تعدّله

// ─── البيانات الخام من azkar_obj.json ───────────────────────

export interface Zekr {
  category:    string  // اسم الفئة
  zekr:        string  // نص الذكر (بالتشكيل)
  description: string  // فضل الذكر وشرحه
  count:       number  // عدد التكرارات المطلوبة
  reference:   string  // المصدر (الآية أو الحديث)
  search:      string  // كلمات البحث (= category في معظم الحالات — تجاهله في الـ UI)
}

export type AthkarData = Zekr[]

// ─── بيانات الذكر + تقدم المستخدم ───────────────────────────

export interface ZekrWithProgress extends Zekr {
  id:           string   // `${category}-${index}`
  currentCount: number   // كم مرة قيل حتى الآن
  isCompleted:  boolean  // هل اكتمل العدد المطلوب؟
}

// ─── حالة التقدم اليومي (Zustand + MMKV) ────────────────────

export interface AthkarState {
  dailyProgress:  Record<string, number>  // id → currentCount
  lastResetDate:  string                  // YYYY-MM-DD
  completedToday: string[]                // ids الأذكار المكتملة اليوم
}

// ─── إعدادات الإشعارات ───────────────────────────────────────

export interface NotificationSettings {
  // أذكار الصباح
  morningEnabled: boolean
  morningHour:    number   // افتراضي: 7
  morningMinute:  number   // افتراضي: 0

  // أذكار المساء
  eveningEnabled: boolean
  eveningHour:    number   // افتراضي: 17
  eveningMinute:  number   // افتراضي: 0

  // أذكار النوم
  sleepEnabled: boolean
  sleepHour:    number     // افتراضي: 22
  sleepMinute:  number     // افتراضي: 0

  // إشعار الجمعة
  fridayEnabled: boolean
  fridayHour:    number    // افتراضي: 9
  fridayMinute:  number    // افتراضي: 0
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  morningEnabled: true,  morningHour: 7,  morningMinute: 0,
  eveningEnabled: true,  eveningHour: 17, eveningMinute: 0,
  sleepEnabled:   true,  sleepHour:   22, sleepMinute:   0,
  fridayEnabled:  true,  fridayHour:  9,  fridayMinute:  0,
}

// ─── تفضيلات المستخدم ────────────────────────────────────────

export interface UserPreferences {
  athkarFontSize:           24 | 28 | 32 | 36  // افتراضي: 24
  notificationMorningTime:  string              // "07:00"
  notificationEveningTime:  string              // "17:00"
  notificationSleepTime:    string              // "22:00"
  notificationFridayTime:   string              // "09:00"
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  athkarFontSize:          24,
  notificationMorningTime: '07:00',
  notificationEveningTime: '17:00',
  notificationSleepTime:   '22:00',
  notificationFridayTime:  '09:00',
}
