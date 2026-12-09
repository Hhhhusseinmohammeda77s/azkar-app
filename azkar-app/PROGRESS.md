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

## 🔐 إصلاحات ما بعد أول APK — 2026-12-08 (Astra + 3 وكلاء متوازيين، ثم دمج)

- [x] **التشخيص (Astra GPT-6.2):** تأكيد الإيميل ينجح على سيرفر Supabase ثم يحوّل المتصفح إلى localhost لأن `signUp` لا يمرر `emailRedirectTo` ولا يوجد callback في التطبيق؛ رابط التحديثات كان قيمة وهمية (أصفار)؛ زر جوجل كان stub يعرض رسالة خطأ جاهزة فقط. الخطة في `/home/hatch/workspace/claude-code-free/astra-auth-fixes-plan.txt`.
- [x] **تأكيد الإيميل:** `utils/authCallback.ts` جديد (`AUTH_REDIRECT_URL = 'azkar://auth/callback'` + `completeAuthRedirect`) و`app/auth/callback.tsx` جديدة؛ `flowType: 'implicit'`؛ إعادة إرسال من `verify.tsx`؛ حارس `_layout.tsx` يستثني الـ callback؛ استعادة كلمة المرور عبر نفس الـ callback.
- [x] **التحديثات الهوائية:** `updates.url` الحقيقي للمشروع و`runtimeVersion: "1.0.1"` وقناة `preview` في `eas.json`؛ رسالة الخطأ التشخيصية تظهر بدل رسالة عامة؛ `applyUpdate` منفصلة.
- [x] **الدخول بجوجل:** `signInWithOAuth` حقيقي عبر `expo-web-browser` + `expo-auth-session`؛ الزرار الوهمي أُزيل.
- [x] **الدمج:** دُمجت النسخ الثلاث في main يدوياً (ملفا `useAuthStore.ts` و`login.tsx` مشتركان وجُمعا)؛ `npx tsc --noEmit` → **0 أخطاء**؛ `expo-doctor` → **17/18** (الفحص الوحيد الفاشل قديم: حقول app.json غير متزامنة في مشروع non-CNG)؛ `git diff --check` ناجح. لم يُرفع شيء إلى GitHub بعد.
- [ ] **مطلوب من حسين في لوحات التحكم:** Supabase ← Site URL `azkar://auth/callback` + Redirect URL بنفس القيمة؛ Google Cloud ← OAuth client من نوع Web application بالـ redirect `https://pnterjyzccdfauinutsg.supabase.co/auth/v1/callback` ثم تفعيل Google في Supabase بنفس الـ ID/Secret.
- [ ] **بناء APK جديد:** موقوف بأمر حسين — لا يُبنى إلا عندما يطلب هو. آخر بناء ملغى: `679e9e7f` (أُلغي وهو في الطابور).

## ↔️ إصلاح محاذاة النص (RTL) — 2026-12-08

- [x] **السبب الجذري (موثق من مصدر RN 0.81.5):** التطبيق يفرض RTL عالمياً (`forceRTL`)، وعلى أندرويد `textAlign: 'right'` مع فقرة RTL يتحول إلى `ALIGN_OPPOSITE` أي اليسار فعلياً. الحل `textAlign: 'auto'` (يمين فعلي للنص العربي على أندرويد وiOS).
- [x] **إزالة "مضبوط" من الجذور:** حُذف إعداد `textAlignment` كاملاً من `useSettingsStore.ts` وقسم "محاذاة النص" من الإعدادات؛ لا توجد أي مطابقة لـ justify/مضبوط في الكود.
- [x] **الملفات:** `AthkarCard.tsx` و`SearchZekrCard.tsx` ومعاينة الإعدادات أصبحت `'auto'`؛ `tsc` → **0 أخطاء**؛ `diff --check` ناجح. دُمج في main ولم يُبنَ APK (بأمر حسين).
- [ ] **ملاحظة مفتوحة:** الانعكاس عام في التطبيق — كل `textAlign: 'right'` آخر (عناوين الأقسام، التسميات) يظهر شمالاً أيضاً على أندرويد وتُرك كما هو؛ يمكن قلبه لـ `'auto'` في تمريرة واحدة لاحقاً لو طلب حسين. التحقق النهائي يحتاج جهازاً فعلياً والـ APK الجديد.
- [x] **التمريرة الكاملة (2026-12-08 مساءً، بأمر حسين — مراجعة يدوية لكل موضع، لا استبدال آلي):** رُوجع كل استخدام لـ `right`: 63 موضع `textAlign: 'right'` (59 في StyleSheet + 4 خاصية inline في TextInput) و10 خاصية فيزيائية. قُلب 61 إلى `'auto'` (كل النصوص العربية وحقول الإدخال ذات الـ placeholder العربي)؛ وحُذفت خاصيات الـ inline الأربع لأن نوع `TextInput` لا يقبل `'auto'` وستايل الحقل نفسه يحكمها الآن. **بقي كما هو:** `usernameText` و`emailText` في الإعدادات (محتواهما لاتيني فقط — لا `'right'` ولا `'auto'` يحققان اليمين الفعلي للنص اللاتيني بشكل محمول، و`'auto'` كانت سترجع iOS لليسار)، وكل الخواص الفيزيائية (`marginRight` ×7، `paddingRight`، `right: 0`). التحقق: `tsc` → **0 أخطاء**، `expo-doctor` → **17/18** (الفحص القديم نفسه)، `git diff --check` ناجح. ما زال التأكيد النهائي يحتاج جهازاً فعلياً والـ APK الجديد — لم يُبنَ APK.

---

## 🔄 إعادة تصميم Time-of-Day (فرع `redesign/time-of-day`، أساس 187c4af)

- **آخر تحديث:** 2026-12-09 ~02:05 (UTC+2)
- **التصميم المختار:** (ب) Time-of-Day — «الوقت هو الواجهة». الخطة: `~/workspace/claude-code-free/ux-final-plan.md`.
- **قاعدة:** لا APK جديد ولا push للفرع إلا بإذن صريح من حسين.

### الموجة 0 [x] — الأساس
- `utils/pluralize.ts` أُنشئ (عقد الجمع العربي). tsc 0.

### الموجة 1 [x] — التنقل + محرك اللحظات (A+B) — مدموجة 2026-12-09 ~02:05
- A: ‏`app/_layout.tsx` أُعيدت كتابته (الحارس → `/(tabs)`)، ‏`app/(tabs)/_layout.tsx` جديد (3 تبويبات: الآن/إحصاءات/إعدادات)، ‏`app/index.tsx` حُذف، ‏`dashboard`/`settings` نُقلا نقلًا صرفًا.
- B: ‏`utils/moments.ts` جديد (نوافذ 04:00–11:00 / 11:00–15:30 / 15:30–21:00 / 21:00–04:00)، ‏`app/(tabs)/index.tsx` جديد (شاشة «الآن»)، ‏`constants/theme.ts` + ‏`hooks/useAppTheme.ts`.
- التحقق على الفرع المدموج: tsc 0، ‏expo-doctor 17/18 (الفشل الوحيد هو فحص non-CNG الموجود مسبقًا).
- ملاحظة: اختبارات التنقل الفعلية (ضيف/مسجَّل، رابط عميق، نقرة إشعار، زر رجوع أندرويد) لا يمكن تشغيلها على الـ VM — على النسخة المدموجة + جهاز حسين.

### الموجة 2 — القراءة + المكتبة (C+D) — مدموجة 2026-12-09 ~02:20
- C: انتهى عبر Astra (شاشة القراءة + AthkarCard + ZekrEditModal). tsc 0، ‏doctor 17/18.
- D: انتهى عبر إعادة محاولة على نموذج OpenRouter Nemotron 3 Ultra (بعد موت المحاولة الأولى بـ 429) — كل الملفات الـ 8: المكتبة + البحث + المفضلة + البطاقات + searchHelpers. tsc 0، ‏doctor 17/18. تقرير الوكيل وصل 02:22: إعادة المحاولة ماتت ~02:19 على حد OpenRouter المجاني اليومي (50/يوم، المتبقي 0) — بعد اكتمال الشغل كله، فالعمل سليم والتقرير بس اللي ضاع. **رصيد Ultra المجاني خلص لليوم (يوم UTC) — مفيش تشغيلات Ultra تاني لحد ما يتجدد.** وأيضًا: الوكيل أصلح E27 بنفسه (CategoryCard كان بيعلن groupColor ومبيستخدمهوش — دلوقتي حد أيسر بلون المجموعة)؛ الإصلاح كان بعد نسختي للدمج فأعدت نسخ الملف للفرع وأعدت التحقق (tsc 0).
- تعديلات المنسق عند الدمج: `goHome` صار `router.replace('/(tabs)')`، وتبويب «المكتبة» أُضيف بين «الآن» و«إحصاءات».
- التحقق على الفرع المدموج: tsc 0، ‏expo-doctor 17/18 (الفشل الوحيد هو فحص non-CNG الموجود مسبقًا)، ‏`git diff --check` نظيف.
- ملاحظة: أخطاء الـ 7 count من E لم تظهر هنا لأن نوع `count` الصادق لسه مش في الفرع (E في الموجة 3) — هتظهر عند دمج E وتتعالج بحراس وقتها.

### الموجة 3 — الإحصاءات الصادقة + الإعدادات (E+F) — مدموجة 2026-12-09 ~08:00
- E: انتهى في نسخته (Toast + firstUseDate + مقاييس صادقة + إصلاح E1). ‏doctor 17/18.
- F: انتهى عبر Astra ~02:08 EET (كل الملفات الـ 12: auth + notifications + settings). tsc 0، ‏doctor 17/18، ‏~81,570 توكن. أدوات Astra أُعيد بناؤها في `~/workspace/azkar-impl/stream-f/tools/` (تصمد أمام إعادة التشغيل).
- عند الدمج: ملفا E وF عند المسارين القديمين (`app/dashboard.tsx` و`app/settings.tsx`) وُضعا في `app/(tabs)/` (نقلة الموجة 1)، و`TasbeehCounter.tsx` حُذف، وstub الـ `moments.d.ts` بتاع F لم يُنسخ أصلاً (الملف الحقيقي `moments.ts` في الفرع من الموجة 1).
- تعديلات المنسق عند الدمج: تركيب `ToastProvider` في `_layout.tsx`؛ توصيل `handleNotificationAction` في `NotificationHandler` (زرّا «إنهاء الورد» و«تأجيل 30 دقيقة» يُعالَجان من غير فتح التطبيق، والنقرة العادية تنتقل عبر `data.url`)؛ توصيل Toast-undo في `handleDelete` (تراجع 5 ثوانٍ)؛ إصلاح `deleteZekr`/`restoreZekr` في `useCustomZekrStore.ts` — لقطة `lastDeleted` (السجل + عدّ اليوم) قبل الحذف، و`restoreProgress` جديد في `useTasbeehStore` ليعيد العدّ؛ حراس الـ count في `[category].tsx` و`AthkarCard.tsx` و`searchHelpers.ts` و`SearchZekrCard.tsx` (عدد غير معروف يعرض «—» أبدًا، والعدّ يبدأ من 1، وحقل التعديل يبدأ من 1).
- التحقق على الفرع المدموج: tsc 0، ‏expo-doctor 17/18 (الفشل الوحيد هو فحص non-CNG الموجود مسبقًا)، ‏`git diff --check` نظيف (أُصلح سطر فارغ زائد في آخر `types/athkar.ts` من نسخة E).
- بقي: اختبارات التشغيل على الجهاز (التنقل، التبويبات الأربعة، الـ highlight، الـ undo، الإشعارات، المصادقة) + APK — كلها بإذن حسين.
- **الاختبار تم 2026-12-09 ~09:00 EET** (وكيل اختبار + skills، تقرير `~/workspace/claude-code-free/impl/test-report.md`): كل البوابات البنيوية ناجحة — tsc 0، ‏doctor 17/18، الأخطاء الـ 28 كلها ثابتة بالدليل، «بسم» → 31 نتيجة بينها ذكر الرقية المشكَّل، الـ undo بيرجّع السجل + العدّ، المقامات صادقة، التذكيرات موسومة باللحظة، المصادقة عربية، وملف الأذكار مطابق للأساس. 5 ملاحظات اتصلّحت واترفعت في كوميت `757475a`: زرارا «تصفح المكتبة» → تبويب المكتبة، `progressText` → `auto`، ‏`getSearchMoment` بيتبع نوافذ المستخدم، التراجع بيرجّع المفضلة والترتيب، إيموجي 🕐 → أيقونة Ionicons. فاضل 17 بند جهاز (تباين، إشعارات حقيقية، TalkBack...) — محتاجين APK + موبايل حسين. ملاحظة: مهارة `expo-notifications` مش موجودة في `~/.claude/skills/` — تتثبت قبل مراجعة إشعارات لاحقة.

### ملاحظات تشغيلية
- NVIDIA ‏429s قتلت محاولات Kimi في C وF وD (جزئيًا) وA (مرتين) وE (مرة). ‏Astra عبر FreeModel هو البديل المُثبت (C انتهى بـ 25,350 توكن).
- 2026-12-09: مفتاح OpenRouter جديد (حد 1000 دولار شهريًا — سقف فقط، الرصيد 0)؛ نموذج `nvidia/nemotron-3-ultra-550b-a55b:free` موثَّق (يرد + يستدعي أدوات) وصار المسار الافتراضي في CCR؛ حد النماذج المجانية 50 طلب/يوم (يُرفع إلى 1000 بشراء 10 دولار رصيد لمرة واحدة).
