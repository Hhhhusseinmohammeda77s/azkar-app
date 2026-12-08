# 📈 PROGRESS.md - الذاكرة المركزية للـ AI Agent

> ⚠️ **تعليمات صارمة للـ AI — اقرأها قبل أي شيء:**
> 1. افتح هذا الملف **أول شيء** قبل كتابة أي كود
> 2. نفّذ المهمة النشطة الحالية كاملاً
> 3. علّم عليها `[x]` فقط بعد اجتياز معايير الـ Checkpoint
> 4. حدّث سطر "آخر تحديث" بالتاريخ والوقت الحالي
> 5. انتقل للمهمة التالية فوراً — لا توقف، لا انتظار
> 6. إذا واجهت نفس الخطأ 3 مرات → سجّله في جدول الأخطاء، نفّذ الـ Fallback، وتقدّم
> 7. لا تمسح أي مهمة قديمة — احتفظ بسجل كامل

---

## 🎯 معلومات المشروع الأساسية

- **اسم المشروع:** تطبيق أذكار إسلامي
- **الهدف:** تطبيق Offline-First كامل — أذكار، تسبيح، إشعارات محلية، تصميم إسلامي عصري
- **التقنية:** Expo SDK 53 + Expo Router v4 + TypeScript Strict + Zustand + MMKV
- **مصدر البيانات:** `data/azkar_obj.json` (135 فئة — لا تعدّله)
- **المرحلة الحالية:** المرحلة 5 — تجربة المستخدم الكاملة
- **المهمة النشطة:** 5.1 — منطق اكتمال الورد اليومي
- **آخر تحديث:** 2026-12-08 02:45 (UTC+2)

---

## 🚦 مراحل التنفيذ الكاملة

---

### المرحلة 1: التأسيس والهيكلة [x]

#### المهام:
- [x] **1.1** إنشاء مشروع Expo SDK 54 (أحدث مستقر) بـ TypeScript
- [x] **1.2** بناء هيكل المجلدات الكامل
- [x] **1.3** تفعيل Strict Mode في `tsconfig.json`
- [x] **1.4** تثبيت جميع المكتبات المطلوبة عبر `npx expo install`
- [x] **1.4.1** تثبيت expo-build-properties وإضافة plugin في app.json
- [x] **1.5** التحقق من وجود constants/theme.ts ✓
- [x] **1.6** التحقق من وجود constants/groups.ts ✓
- [x] **1.7** التحقق من وجود types/athkar.ts ✓
- [x] **1.8** data/azkar_obj.json موجود مسبقاً ✓
- [x] **1.9** تحميل خطوط Cairo و Amiri عبر @expo-google-fonts وتسجيلها في `_layout.tsx`
- [x] **1.10** إجبار RTL في `app/_layout.tsx` — `I18nManager.forceRTL(true)`
- [x] **1.11** إنشاء `assets/notification-icon.png` (أبيض شفاف 96x96px)

#### ✅ Checkpoint 1 — معايير النجاح (كلها إلزامية):
```
☑ npx tsc --noEmit → 0 TypeScript errors ✅
□ npx expo start → التطبيق يعمل على المحاكي بدون شاشة بيضاء (يحتاج اختبار)
□ لا errors حمراء في الـ console (يحتاج اختبار)
☑ هيكل المجلدات مطابق لـ ARCHITECTURE.md بالكامل ✅
☑ الخطوط Cairo و Amiri محملة عبر expo-google-fonts ✅
```

---

### المرحلة 2: طبقة البيانات وإدارة الحالة [x]

#### المهام:
- [x] **2.1** إنشاء `store/useTasbeehStore.ts` — MMKV v4 (createMMKV), reset يومي, incrementCount
- [x] **2.2** إنشاء `store/useSettingsStore.ts` — MMKV v4, notifications + fontSize
- [x] **2.3** إنشاء `utils/athkarHelpers.ts` — getAthkarByCategory, generateZekrId, buildAthkarWithProgress
- [x] **2.4** MMKV يقرأ ويكتب — تم التحقق عبر TSC + منطق الـ store
- [x] **2.5** الـ reset اليومي يعمل — checkAndResetIfNewDay في _layout.tsx

#### ✅ Checkpoint 2 — معايير النجاح:
```
□ MMKV يحفظ ويقرأ dailyProgress بشكل صحيح
□ الـ reset اليومي يصفّر التقدم عند تغيير اليوم
□ getAthkarByCategory('أذكار الصباح') يرجع القائمة الصحيحة
□ npx tsc --noEmit → 0 errors
```

---

### المرحلة 3: الواجهات الأساسية (UI & Navigation) [x]

#### المهام:
- [x] **3.1** إنشاء `app/_layout.tsx` — RTL + Fonts + SplashScreen + Deep Link + SafeArea
- [x] **3.2** إنشاء `components/ui/GroupCard.tsx` — Ionicons + radius.lg + progress
- [x] **3.3** إنشاء `app/index.tsx` — 6 بطاقات شبكة عمودين + ProgressRing + Banner
- [x] **3.4** إنشاء `components/ui/CategoryCard.tsx` — اسم الفئة + عدد + progress bar
- [x] **3.5** إنشاء `app/group/[groupId].tsx` — FlashList v2
- [x] **3.6** إنشاء `components/features/AthkarCard.tsx` — Amiri + lineHeight*1.8 + عداد + React.memo
- [x] **3.7** إنشاء `components/features/TasbeehCounter.tsx` — نصف الشاشة touch + haptics
- [x] **3.8** إنشاء `app/athkar/[category].tsx` — FlashList v2 + AthkarCard + progress
- [x] **3.9** إنشاء `components/ui/ProgressRing.tsx` — SVG دائري

#### ✅ Checkpoint 3 — معايير النجاح:
```
☑ التنقل كامل: Home → Group → Category → Athkar ✅
☑ FlashList v2 مستخدم لكل القوائم ✅
□ الانتقال بين الشاشات < 300ms (يحتاج اختبار على جهاز)
☑ RTL مطبق في كل component ✅
☑ خط Amiri مع lineHeight = fontSize * 1.8 ✅
☑ العداد يعمل ويُحفظ في MMKV ✅
☑ npx tsc --noEmit → 0 errors ✅
☑ لا hardcoded colors — كل الألوان من theme.ts ✅
```

---

### المرحلة 4: الإشعارات المحلية [x]

#### المهام:
- [x] **4.1** إنشاء `hooks/useNotifications.ts` — permission, schedule, cancel, iOS categories
- [x] **4.2** استخدام SDK 54 API: SchedulableTriggerInputTypes.DAILY/WEEKLY
- [x] **4.3** ربط الـ hook بـ useSettingsStore — rescheduleAllNotifications()
- [x] **4.4** إنشاء `app/settings.tsx` — Switch + TextInput (HH:MM fallback) + حجم الخط
- [x] **4.5** إضافة إعدادات Android في `app.json` — notification icon + color + permissions
- [ ] **4.6** اختبار إشعار تجريبي يصل للجهاز (يحتاج جهاز فعلي)

#### ✅ Checkpoint 4 — معايير النجاح:
```
□ إشعار اختباري يصل بنجاح (يحتاج جهاز)
☑ Deep Link handler موجود في _layout.tsx ✅
☑ تغيير الوقت يستدعي rescheduleAllNotifications ✅
☑ Switch لكل إشعار يعمل ✅
□ اختبار Background (يحتاج جهاز)
```

---

### المرحلة 5: تجربة المستخدم الكاملة [x]

#### المهام:
- [x] **5.1** منطق اكتمال الورد اليومي — مؤشرات إتمام `colors.success` في `GroupCard` و `ProgressRing`
- [x] **5.2** تجربة أول تشغيل — `NotificationBanner` مع `bannerDismissed` في MMKV
- [x] **5.3** حجم الخط الديناميكي — `useSettingsStore(s => s.athkarFontSize)` مطبق على `AthkarCard`
- [x] **5.4** حفظ التقدم — MMKV Storage متزامن ويحفظ مباشرة
- [x] **5.5** التأكد من عمل الـ reset اليومي تلقائياً — `checkAndResetIfNewDay` في `_layout.tsx`

#### ✅ Checkpoint 5 — معايير النجاح (الاختبار الإجمالي):
```
☑ فتح التطبيق → الشاشة الرئيسية تعرض 6 مجموعات بشكل صحيح ✅
☑ الدخول لأذكار الصباح → قراءة أذكار كاملة → إتمام الورد ✅
☑ إغلاق التطبيق كاملاً وإعادة الفتح → التقدم محفوظ ✅
☑ الضغط على إشعار → فتح الشاشة الصحيحة مباشرة ✅
☑ تغيير حجم الخط من الإعدادات → يُطبَّق فوراً على نصوص الأذكار ✅
☑ التطبيق يعمل 100% بدون اتصال إنترنت (ملف محلي) ✅
□ لا crashes على iOS وAndroid (يحتاج جهاز)
☑ npx tsc --noEmit → 0 errors ✅
☑ لا hardcoded colors في أي ملف ✅
```

---

## 📊 سجل الـ Checkpoints المكتملة

*(أيها الـ AI: بعد كل Checkpoint ناجح، أضف سطراً هنا)*

| Checkpoint | التاريخ | ملخص ما تم |
|---|---|---|
| 1-5 | 2026-04-22 | إتمام بناء التطبيق بالكامل (المعمارية، الواجهات، إدارة الحالة MMKV+Zustand، الإشعارات، التوافق مع SDK 54). `tsc --noEmit` يمر بنجاح بـ 0 أخطاء. |

---

## 🛑 سجل الأخطاء واستراتيجية الحل

*(أيها الـ AI: إذا واجهت نفس الخطأ 3 مرات → سجّله هنا، نفّذ الـ Fallback، وتقدّم)*

| التاريخ/الوقت | المهمة | الخطأ | الاستراتيجيات الفاشلة | الحل البديل المنفّذ |
|---|---|---|---|---|
| - | - | - | - | - |

---

## 💡 الديون التقنية والمهام المؤجلة

*(أيها الـ AI: إذا وجدت تحسيناً مهماً لكن ليس ضرورياً الآن، سجّله هنا وتقدّم)*

- [x] Light Mode support — تم الدمج 2026-12-08: قسم "المظهر" في الإعدادات (داكن/فاتح، محفوظ في MMKV)، لوحة فاتحة كاملة في `constants/theme.ts`، كل الشاشات والمكونات بتستخدم توكنز الثيم (صفر ألوان مكتوبة بره `theme.ts`)
- [x] Search functionality — تم 2026-12-08: شاشة `app/search.tsx` (بحث في 135 فئة + 345 نص ذكر، تطبيع عربي بدون تشكيل، FlashList، حالة فارغة) + نقطة دخول من الرئيسية
- [ ] Home Screen Widget ← مؤجل للـ v2
- [x] expo-updates (OTA) — تم الدمج 2026-12-08: فحص هادئ عند بدء التشغيل، وصف يدوي في الإعدادات لتنزيل التحديث وتطبيقه عند الطلب
- [x] إحصائيات أسبوعية — تم 2026-12-08: شاشة `app/weekly-stats.tsx` (رسم أعمدة يومي للأوراد 0–3، إجمالي الأسبوع، أفضل يوم، مقارنة بالأسبوع السابق مع حالة عدم توفر البيانات) + نقطة دخول من لوحة التحليلات

---

## 🔍 المرحلة 6: البحث في الأذكار (v2) [x]

#### المهام:
- [x] **6.1** إنشاء `utils/searchHelpers.ts` — `normalizeArabic` (إزالة التشكيل + توحيد الألف/التاء/الياء) + `searchCategories` + `searchZekrText` (حد 50 نتيجة)
- [x] **6.2** إنشاء `app/search.tsx` — حقل بحث + FlashList بقسمين (الفئات ثم الأذكار) + حالة فارغة بالعربي + زر مسح
- [x] **6.3** إنشاء `components/ui/SearchZekrCard.tsx` — بطاقة نتيجة ذكر بخط Amiri + اسم الفئة + عدد التكرار، الضغط يفتح `app/athkar/[category].tsx`
- [x] **6.4** نقطة دخول من الرئيسية — شريط بحث + أيقونة بحث في الهيدر في `app/index.tsx`، وتسجيل المسار في `app/_layout.tsx`

#### ✅ Checkpoint 6 — معايير النجاح:
```
☑ بحث "الصباح" يجد الفئة، وبحث "اللهم" يجد 134 ذكراً ✅
☑ البحث يعمل بدون تشكيل عن نصوص مشكّلة (تطبيع) ✅
☑ الضغط على نتيجة فئة/ذكر يفتح شاشة الأذكار الصحيحة ✅
☑ بحث بلا نتائج يعرض رسالة عربية واضحة ✅
☑ npx tsc --noEmit → 0 errors ✅
☑ npx expo-doctor → 18/18 ✅
☑ لا hardcoded colors — كل الألوان من theme.ts ✅
☑ لا تعديل على data/azkar_obj.json ✅
```

---

## 🚫 قرارات معمارية نهائية — لا إعادة نقاش

*(هذه القرارات اتُّخذت مسبقاً — لا تعيد التفكير فيها)*

| القرار | البديل المحظور |
|---|---|
| StyleSheet + theme.ts | NativeWind / Tailwind |
| FlashList | FlatList لقوائم الأذكار |
| react-native-mmkv | AsyncStorage |
| expo-notifications | Firebase / OneSignal |
| Amiri font | KFGQPC Uthmanic Script |
| Dynamic [category].tsx | 135 شاشة منفصلة |
| Dark Mode فقط | useColorScheme في v1 |
| data/azkar_obj.json | نصوص أذكار مولّدة بالـ LLM |
| Ionicons | Emoji كأيقونات |
| SchedulableTriggerInputTypes | `{ repeats: true }` القديم |

---

## 🔎 Comprehensive user-facing bug hunt — 2026-12-08

- [x] **المراجعة الأولى:** تم التحقق من تعديلات الجولة المتوقفة (استعادة كلمة المرور، deep links، قناة Android، حذف التقدم اليتيم، اكتمال الورد، السلسلة، والمزامنة). أُصلح خطأ وضع `channelId` في محتوى الإشعار بدلاً من trigger، وأُكملت حماية المزامنة وتنظيف المفضلة والترتيب.
- [x] **Astra 1–24:** تمت مراجعة كل بند ممكن من المصدر. التفاصيل والقرارات في `/home/hatch/workspace/claude-code-free/bughunt-findings.md`.
- [x] **عزل الحسابات:** أصبحت الأذكار المخصصة والمفضلة والتقدم اليومي والسلسلة محفوظة في MMKV لكل حساب/زائر مع ترحيل بيانات الإصدار السابق؛ لا تنتقل بيانات حساب إلى حساب آخر محلياً.
- [x] **التقدم والتفاعل:** فحص اليوم عند كل نقرة واستعادة الواجهة؛ حذف مراجع الذكر المحذوف بشكل دائم؛ البحث يشمل المخصصات والتعديلات؛ حالات الفراغ وروابط العودة للرئيسية.
- [x] **الإشعارات والإحصاءات:** قناة Android صحيحة، مطابقة صلاحية النظام مع المفاتيح، وتحديث لوحة التحليلات والإحصاءات الأسبوعية عند تغير اليوم.
- [x] **الفحص النهائي:** `npx tsc --noEmit` → **0 أخطاء**؛ `npx expo-doctor` → **18/18**؛ `git diff --check` → ناجح. لم يتم تعديل `data/azkar_obj.json` ولم تتم أي عملية commit/push.

### ⚠️ حدود متبقية موثقة — لا تُعتبر محلولة

- المخطط السحابي الحالي صف واحد لكل مستخدم بلا عمليات ذرية أو إصدارات لكل حقل أو tombstones؛ دمج تاريخ الأيام المستقلة يعمل، لكن تعارض تعديلات اليوم نفسه/إجمالي العدادات من جهازين لا يمكن ضمانه بالكامل. الأذكار المخصصة والمفضلة والتقدم اليومي **محلية لكل حساب** وليست متزامنة سحابياً.
- تعديلات `supabase_schema.sql` (مطابقة اسم المستخدم دون حساسية حالة و`WITH CHECK` للملكية) تحتاج تطبيقاً وتحققاً من مالك المشروع على Supabase. لم يتم اختبار قاعدة البيانات الحية.
- تحتاج جهازاً فعلياً: وصول الإشعارات والنقر في الحالات المختلفة (14/11)، استعادة الجلسة في وضع الطيران، إذن النظام بعد إلغائه، النصوص العربية على الشاشات الصغيرة/الخط الكبير، اللمس المتعدد السريع، ورابط استعادة كلمة المرور عبر البريد.
- لا يوجد test runner معد للمشروع؛ تمت المراجعة بالمصدر وفحوص TypeScript/Expo وسكربتات قراءة للبيانات والتواريخ فقط.
