// constants/theme.ts
// ⚠️ هذا الملف موجود مسبقاً — لا تعيد كتابته
// ⚠️ استخدم دائماً theme.colors.* و theme.spacing.* و theme.radius.*
// ⚠️ ممنوع Hardcoded colors في أي StyleSheet في المشروع

// ─── الألوان ──────────────────────────────────────────────────

export const colors = {
  // OLED Backgrounds — saves battery, makes colors pop
  background:        '#04080F',  // Absolute midnight — deeper than current
  surface:           'rgba(255, 255, 255, 0.06)',   // Clearly visible card
  surfaceHighlight:  'rgba(255, 255, 255, 0.12)',   // Pressed state
  surfaceBorder:     'rgba(255, 255, 255, 0.12)', // Sharp glass edge

  // Islamic Identity — warm NOT neon
  primary:   '#10D9A0',  // Zomorrod — brighter emerald, alive on OLED
  secondary: '#F4B942',  // Warm gold — ذهب اسلامي — completion reward
  success:   '#10B981',  // Deep emerald — ward complete indicator

  // Glow effects — applied via shadow props
  glowPrimary:   '#10D9A0',
  glowSecondary: '#F4B942',

  // Typography — high contrast on deep black
  textPrimary:   '#F8FAFC',  // Near white — main text
  textSecondary: '#94A3B8',  // Slate — subtitles and hints
  textAthkar:    '#E2E8F0',  // Slate-200 — Softer off-white for reading comfort
  textHighlight: '#F4B942',  // Gold — reference text and numbers
} as const

// ─── Glows ────────────────────────────────────────────────────
export const glows = {
  primary: {
    boxShadow: '0px 0px 12px rgba(16, 217, 160, 0.45)',
    elevation: 8,
  },
  secondary: {
    boxShadow: '0px 0px 16px rgba(244, 185, 66, 0.55)',
    elevation: 10,
  },
} as const

// ─── المسافات ─────────────────────────────────────────────────

export const spacing = {
  xs:  4,
  sm:  8,
  md:  16,  // المسافة الافتراضية بين الأذكار
  lg:  24,
  xl:  32,
} as const

// ─── الزوايا الدائرية ─────────────────────────────────────────

export const radius = {
  sm:   8,   // عناصر صغيرة
  md:   12,  // بطاقة الذكر الواحد
  lg:   24,  // البطاقات الست الرئيسية (Widget-style)
  xl:   32,  // Bottom Sheet, Modals
  full: 999, // Pills كاملة
} as const

// ─── الخطوط ───────────────────────────────────────────────────

export const typography = {
  fonts: {
    ui:      'Cairo_400Regular',   // واجهة المستخدم — عناوين، أزرار، قوائم
    uiBold:  'Cairo_700Bold',      // العناوين الكبيرة
    athkar:  'Amiri_400Regular',   // نصوص الأذكار فقط — وضوح التشكيل مضمون
    quran:   'KFGQPC_Hafs',        // نصوص القرآن الكريم
  },
  sizes: {
    xs:     12,  // إشعارات صغيرة
    sm:     14,  // عدد التكرار، توضيحات الفضل
    base:   16,  // أسماء الفئات في القوائم
    lg:     20,  // عناوين البطاقات الرئيسية
    xl:     24,  // عناوين الشاشات العلوية
    athkar: 24,  // نص الذكر — يُقرأ من UserPreferences (24|28|32|36)
  },
  lineHeights: {
    // ⚠️ CRITICAL: lineHeight لـ Amiri = fontSize * 1.8 دائماً
    // يمنع تداخل التشكيل بين السطور — لا استثناءات
    athkar: 1.8,
    ui:     1.4,
  },
} as const

// ─── الـ Type Exports ──────────────────────────────────────────

export type Colors    = typeof colors
export type Glows     = typeof glows
export type Spacing   = typeof spacing
export type Radius    = typeof radius
export type Typography = typeof typography
