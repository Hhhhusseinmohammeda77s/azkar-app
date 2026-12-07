# 🏗️ ARCHITECTURE.md - المرجعية التقنية للمشروع

> ⚠️ **تعليمات صارمة للـ AI:**
> 1. هذا الملف هو الدستور التقني — لا تحيد عنه أبداً.
> 2. أي قرار تقني غير مذكور هنا يجب توثيقه في `PROGRESS.md` قبل التنفيذ.
> 3. لا تعيد التفكير في القرارات المذكورة هنا — اتُّخذت مسبقاً بعناية.
> 4. لا تقترح مكتبات بديلة إلا في حالة Fallback موثقة في `PROGRESS.md`.

---

## 1. Core Tech Stack

| العنصر | القرار | السبب |
|---|---|---|
| **Framework** | Expo SDK 53 | أحدث إصدار مستقر — أبريل 2026 |
| **Routing** | Expo Router v4 (File-based) | مدمج في Expo، يدعم Deep Linking تلقائياً |
| **Language** | TypeScript — Strict Mode | منع أخطاء الـ runtime، `any` محظور تماماً |
| **State Management** | Zustand | خفيف، بسيط، مثالي لحجم هذا المشروع |
| **Local Storage** | react-native- | أسرع بـ 10x من AsyncStorage |
| **Data Source** | `data/azkar_obj.json` (محلي) | Offline-First 100%، لا API خارجي |

---

## 2. Routing Architecture

### المبدأ الأساسي: Dynamic Routing فقط
```
❌ ممنوع: إنشاء 135 ملف شاشة منفصل
✅ المطلوب: شاشة ديناميكية واحدة لكل الأذكار
```

### هيكل الشاشات:
```
app/
├── index.tsx                ← الرئيسية: 6 بطاقات مجموعات
├── group/[groupId].tsx      ← قائمة الفئات داخل المجموعة
├── athkar/[category].tsx    ← عرض أذكار الفئة (ديناميكي)
├── settings.tsx             ← إعدادات الإشعارات وحجم الخط
└── _layout.tsx              ← RTL + Deep Link handler + Fonts loader
```

### تدفق التنقل:
```
index.tsx
    ↓ اضغط على مجموعة
group/[groupId].tsx
    ↓ اضغط على فئة
athkar/[category].tsx
    ↓ أكمل الورد
index.tsx (العودة تلقائياً)
```

---

## 3. State & Data Management

### Zustand Stores:

**`store/useTasbeehStore.ts`**
```typescript
// يتحكم في:
// - تقدم المستخدم اليومي (كم مرة قال كل ذكر)
// - قائمة الأذكار المكتملة اليوم
// - آخر تاريخ reset (للـ reset اليومي التلقائي)
```

**`store/useSettingsStore.ts`**
```typescript
// يتحكم في:
// - إعدادات الإشعارات (وقت + تفعيل/إيقاف)
// - حجم خط الأذكار (24 | 28 | 32 | 36)
// - دالة rescheduleAllNotifications()
```
### MMKV Instance IDs — إلزامي:
- useSettingsStore  → new MMKV({ id: 'settings-storage' })
- useTasbeehStore   → new MMKV({ id: 'tasbeeh-storage' })
### MMKV Storage Keys:
```
'notificationSettings'  → JSON.stringify(NotificationSettings)
'athkarFontSize'        → number (24/28/32/36)
'dailyProgress'         → JSON.stringify(Record<string, number>)
'lastResetDate'         → string (YYYY-MM-DD)
```

### قاعدة الـ Reset اليومي:
```typescript
// عند فتح التطبيق: قارن lastResetDate مع اليوم الحالي
// إذا اختلفا → امسح dailyProgress وحدّث lastResetDate
```

---

## 4. Styling System

### المبدأ: StyleSheet + Design Tokens فقط
```
✅ React Native StyleSheet.create()
✅ colors/spacing/radius من constants/theme.ts
❌ NativeWind — محظور (مشاكل compatibility مع SDK 53)
❌ Tailwind — محظور في React Native
❌ styled-components — محظور
❌ Hardcoded colors في أي StyleSheet
```

### Theme Tokens (من `constants/theme.ts`):
```typescript
export const colors = {
  background:       '#111827',
  surface:          '#1F2937',
  surfaceHighlight: '#374151',
  primary:          '#10B981',
  secondary:        '#D97706',
  success:          '#059669',
  textPrimary:      '#F3F4F6',
  textSecondary:    '#9CA3AF',
  textAthkar:       '#E5E7EB',
  textHighlight:    '#FCD34D',
} as const

export const spacing = {
  xs: 4, sm: 8, md: 16, lg: 24, xl: 32,
} as const

export const radius = {
  sm: 8, md: 12, lg: 24,
} as const

export const typography = {
  fonts: {
    ui:      'Cairo_400Regular',
    uiBold:  'Cairo_700Bold',
    athkar:  'Amiri_400Regular',
  },
  sizes: {
    xs: 12, sm: 14, base: 16, lg: 20, xl: 24, athkar: 24,
  },
  lineHeights: {
    athkar: 1.8,  // إلزامي لمنع تداخل التشكيل
    ui:     1.4,
  },
} as const
```

---

## 5. Typography & Fonts

### الخطوط المعتمدة فقط:
| الخط | المصدر | الاستخدام |
|---|---|---|
| `Cairo_400Regular` | Google Fonts via expo-font | واجهة المستخدم — عناوين، أزرار، قوائم |
| `Cairo_700Bold` | Google Fonts via expo-font | العناوين الكبيرة |
| `Amiri_400Regular` | Google Fonts via expo-font | نصوص الأذكار فقط |

### قواعد الخطوط:
- تحميل عبر `expo-font` في `_layout.tsx` — عرض SplashScreen حتى اكتمال التحميل
- **KFGQPC Uthmanic Script محظور** — غير متاح على Google Fonts
- `lineHeight` لـ Amiri = `fontSize * 1.8` دائماً — لا استثناءات

---

## 6. Performance Rules

| المشكلة | الحل الإلزامي |
|---|---|
| قوائم أذكار طويلة | `@shopify/flash-list` إلزامي لأي قائمة > 20 عنصر |
| FlatList | **محظور** لعرض قوائم الأذكار |
| الصور | `expo-image` بدلاً من `Image` من react-native |
| إعادة الـ render | `React.memo` على كل AthkarCard component |
| Callbacks | `useCallback` على كل handler يُمرَّر كـ prop |
| Computations | `useMemo` على القوائم المفلترة |
| Anonymous functions | ممنوع في JSX props — استخدم named handlers |

---

## 7. RTL Implementation

```typescript
// في app/_layout.tsx — مرة واحدة فقط:
import { I18nManager } from 'react-native'
I18nManager.forceRTL(true)

// ملاحظة مهمة: يحتاج restart للتفعيل
// أضف منطق اكتشاف أول تشغيل وأخبر المستخدم بإعادة الفتح إذا لزم
```

### قواعد RTL في كل Component:
- `textAlign: 'right'` على كل `Text` component
- `flexDirection: 'row-reverse'` في أي layout أفقي
- اختبر كل شاشة بصرياً على iOS وAndroid

---

## 8. Notifications Architecture

```
expo-notifications (local only)
    ↓
hooks/useNotifications.ts
    ├── requestNotificationPermission()
    ├── scheduleAllNotifications(settings)
    └── cancelAllNotifications()
    ↓
store/useSettingsStore.ts
    └── rescheduleAllNotifications() ← يُستدعى عند أي تغيير في الإعدادات
```

### قاعدة SDK 53 الإلزامية:
```typescript
// ✅ صح
trigger: {
  type: Notifications.SchedulableTriggerInputTypes.DAILY,
  hour: 7,
  minute: 0,
}
// ❌ محظور — API قديم
trigger: { hour: 7, minute: 0, repeats: true }
```

### الإشعارات الأربعة الافتراضية:
| الإشعار | الوقت | التكرار | Deep Link |
|---|---|---|---|
| أذكار الصباح | 07:00 | يومي | `/athkar/أذكار الصباح` |
| أذكار المساء | 17:00 | يومي | `/athkar/أذكار المساء` |
| أذكار النوم | 22:00 | يومي | `/athkar/أذكار النوم` |
| الجمعة | 09:00 | أسبوعي (weekday: 6) | `/group/tasbih` |

---

## 9. Data Architecture

### مصدر البيانات الوحيد:
```
data/azkar_obj.json  ← لا تعدّله، لا تولّد نصوص أذكار بالـ LLM
```

### هيكل البيانات (`types/athkar.ts`):
```typescript
export interface Zekr {
  category:    string   // اسم الفئة
  zekr:        string   // نص الذكر (بالتشكيل)
  description: string   // فضل الذكر وشرحه
  count:       number   // عدد التكرارات
  reference:   string   // المصدر (الآية أو الحديث)
  search:      string   // كلمات البحث (= category في معظم الحالات)
}

export type AthkarData = Zekr[]

export interface ZekrWithProgress extends Zekr {
  id:            string   // `${category}-${index}`
  currentCount:  number   // كم مرة قيل حتى الآن
  isCompleted:   boolean  // هل اكتمل العدد؟
}

export interface UserPreferences {
  athkarFontSize: 24 | 28 | 32 | 36
  notificationMorningTime:  string  // "07:00"
  notificationEveningTime:  string  // "17:00"
  notificationSleepTime:    string  // "22:00"
  notificationFridayTime:   string  // "09:00"
}

export interface NotificationSettings {
  morningEnabled: boolean; morningHour: number; morningMinute: number
  eveningEnabled: boolean; eveningHour: number; eveningMinute: number
  sleepEnabled:   boolean; sleepHour:   number; sleepMinute:   number
  fridayEnabled:  boolean; fridayHour:  number; fridayMinute:  number
}

export interface AthkarState {
  dailyProgress:  Record<string, number>  // id → currentCount
  lastResetDate:  string                  // YYYY-MM-DD
  completedToday: string[]               // ids المكتملة
}
```

### قاعدة حقل `search`:
- حقل `search` في البيانات = نفس `category` — تجاهله في الـ UI
- الفلترة بالفئات تتم عبر `category` فقط

---

## 10. Groups Architecture (`constants/groups.ts`)

### المبدأ: 135 فئة → 6 مجموعات رئيسية
```typescript
export const ATHKAR_GROUPS = [
  { id: 'daily',       title: 'اليومي',           icon: 'sunny-outline',      color: '#1B4F72' },
  { id: 'prayer',      title: 'الصلاة',           icon: 'git-branch-outline', color: '#1E8449' },
  { id: 'daily_life',  title: 'الحياة اليومية',   icon: 'home-outline',       color: '#7D6608' },
  { id: 'supplications',title: 'الأدعية',         icon: 'hand-left-outline',  color: '#6C3483' },
  { id: 'worship',     title: 'العبادات',          icon: 'diamond-outline',    color: '#922B21' },
  { id: 'tasbih',      title: 'التسبيح والذكر',   icon: 'ellipse-outline',    color: '#0E6655' },
] as const

export type GroupId = typeof ATHKAR_GROUPS[number]['id']
```

---

## 11. Directory Structure (Complete)

```
azkar-app/
├── 📁 app/
│   ├── index.tsx                ← Home: 6 group cards (2-column grid)
│   ├── group/[groupId].tsx      ← Category list for each group
│   ├── athkar/[category].tsx    ← Dynamic Athkar screen
│   ├── settings.tsx             ← Notification times + font size
│   └── _layout.tsx              ← RTL + fonts + deep link handler
│
├── 📁 components/
│   ├── ui/
│   │   ├── GroupCard.tsx        ← البطاقات الست الرئيسية
│   │   ├── CategoryCard.tsx     ← بطاقة الفئة في القائمة
│   │   ├── ProgressRing.tsx     ← مؤشر إتمام الورد اليومي
│   │   └── NotificationBanner.tsx ← Banner طلب الصلاحية
│   └── features/
│       ├── AthkarCard.tsx       ← بطاقة الذكر الواحد
│       └── TasbeehCounter.tsx   ← عداد التسبيح (full-screen touch)
│
├── 📁 store/
│   ├── useTasbeehStore.ts       ← تقدم المستخدم اليومي
│   └── useSettingsStore.ts      ← الإعدادات + notifications
│
├── 📁 hooks/
│   └── useNotifications.ts      ← طلب صلاحية + جدولة + إلغاء
│
├── 📁 constants/
│   ├── theme.ts                 ← colors, spacing, radius, typography
│   └── groups.ts                ← ATHKAR_GROUPS (6 مجموعات)
│
├── 📁 types/
│   └── athkar.ts                ← كل الـ TypeScript interfaces
│
├── 📁 data/
│   └── azkar_obj.json           ← مصدر الحقيقة الوحيد — لا تعدّله
│
├── 📁 utils/
│   └── athkarHelpers.ts         ← دوال مساعدة (فلترة، reset يومي)
│
└── 📁 assets/
    ├── fonts/                   ← Cairo + Amiri .ttf files
    └── notification-icon.png    ← أبيض شفاف 96x96px minimum
```

---

## 12. Architectural Constraints — Final Decisions (No Re-discussion)

```
✅ Offline-First — 100% — لا internet مطلوب
✅ Dark Mode فقط — لا useColorScheme في v1
✅ RTL إلزامي من أول سطر في كل component
✅ FlashList إلزامي لأي قائمة > 20 عنصر
✅ كل component في ملف منفصل
✅ كل interface في types/athkar.ts
✅ كل لون من constants/theme.ts

❌ لا AsyncStorage
❌ لا FlatList لقوائم الأذكار
❌ لا NativeWind أو Tailwind
❌ لا any في TypeScript
❌ لا نصوص أذكار مولّدة بالـ LLM
❌ لا 135 شاشة منفصلة
❌ لا مكتبات خارجية غير المذكورة
   (إلا عند Fallback موثق في PROGRESS.md)
```

---

## 13. قرارات معمارية مؤجلة (v2+)

```
[ ] Light Mode support
[ ] Search functionality عبر حقل search
[ ] Widget على الـ Home Screen
[ ] expo-updates للـ OTA updates
[ ] Backup/Restore progress
[ ] إحصائيات الأذكار الأسبوعية
```
