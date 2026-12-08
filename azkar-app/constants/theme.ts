// constants/theme.ts
// Sacred Midnight is the unchanged default. Light values live alongside it.

// ─── Theme modes ───────────────────────────────────────────────

export type ThemeMode = 'dark' | 'light'

export const darkColors = {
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

  // Shared component colors — dark values preserve the original design
  onAccent:          '#04080F',
  danger:            '#EF4444',
  dangerText:        '#F87171',
  dangerBackground:  'rgba(239, 68, 68, 0.05)',
  dangerSurface:     'rgba(239, 68, 68, 0.12)',
  dangerBorder:      'rgba(239, 68, 68, 0.25)',
  dangerSoftBorder:  'rgba(239, 68, 68, 0.2)',
  dangerTextBorder:  'rgba(248, 113, 113, 0.2)',
  primarySurface:    'rgba(16, 217, 160, 0.12)',
  primarySurfaceStrong: 'rgba(16, 217, 160, 0.15)',
  primarySurfaceSoft:   'rgba(16, 217, 160, 0.08)',
  primaryBorder:     'rgba(16, 217, 160, 0.3)',
  primarySoftBorder: 'rgba(16, 217, 160, 0.2)',
  secondarySurface:  'rgba(244, 185, 66, 0.12)',
  secondarySurfaceStrong: 'rgba(244, 185, 66, 0.15)',
  secondaryBorder:   'rgba(244, 185, 66, 0.3)',
  secondarySoftBorder: 'rgba(244, 185, 66, 0.2)',
  neutralSurface:    'rgba(255, 255, 255, 0.03)',
  neutralSurfaceSoft: 'rgba(255, 255, 255, 0.02)',
  neutralSurfaceStrong: 'rgba(255, 255, 255, 0.05)',
  neutralSurfacePressed: 'rgba(255, 255, 255, 0.08)',
  neutralBorder:     'rgba(255, 255, 255, 0.1)',
  neutralBorderStrong: 'rgba(255, 255, 255, 0.15)',
  neutralDivider:    'rgba(255, 255, 255, 0.08)',
  neutralDividerSoft: 'rgba(255, 255, 255, 0.05)',
  inputSurface:      'rgba(255, 255, 255, 0.07)',
  track:             'rgba(255, 255, 255, 0.1)',
  mutedSurface:      'rgba(148, 163, 184, 0.15)',
  textPrimarySurface: 'rgba(248, 250, 252, 0.08)',
  footerTint:        'rgba(0, 0, 0, 0.15)',
  overlay:           'rgba(0, 0, 0, 0.75)',
  overlayLight:      'rgba(0, 0, 0, 0.6)',
  sheetBackground:   'rgba(10, 15, 30, 0.97)',
  modalBackground:   'rgba(15, 23, 42, 0.98)',
  dialogBackground:  '#0D1220',
  white:             '#FFFFFF',
  black:             '#000000',
  transparent:       'transparent',
  glassShadow:       '0px 8px 16px rgba(0, 0, 0, 0.4)',
  glassShadowLarge:  '0px 12px 24px rgba(0, 0, 0, 0.5)',

  // Group accents — the original group values are retained for dark mode
  groupDaily:      '#1B4F72',
  groupPrayer:     '#1E8449',
  groupTravel:     '#1A5276',
  groupHardships:  '#6C3483',
  groupHealth:     '#922B21',
  groupNature:     '#117A65',
  groupSocial:     '#7D6608',
  groupOccasions:  '#4A235A',
  groupTasbih:     '#0E6655',
} as const

// Widened palette type: both palettes share token names with string values.
export type Colors = { [K in keyof typeof darkColors]: string }

export const lightColors: Colors = {
  background:        '#F4F7F6',
  surface:           '#FFFFFF',
  surfaceHighlight:  '#E4EBE8',
  surfaceBorder:     '#D5E0DC',

  primary:   '#087D63',
  secondary: '#916100',
  success:   '#087653',

  glowPrimary:   '#087D63',
  glowSecondary: '#916100',

  textPrimary:   '#172A25',
  textSecondary: '#4B6059',
  textAthkar:    '#203B33',
  textHighlight: '#795000',

  onAccent:          '#FFFFFF',
  danger:            '#C53939',
  dangerText:        '#A62D2D',
  dangerBackground:  '#FDF4F4',
  dangerSurface:     '#FBEAEA',
  dangerBorder:      '#EABBBB',
  dangerSoftBorder:  '#E7C4C4',
  dangerTextBorder:  '#E7C4C4',
  primarySurface:    '#E0F1EB',
  primarySurfaceStrong: '#D4ECE4',
  primarySurfaceSoft:   '#EAF5F0',
  primaryBorder:     '#94C8B9',
  primarySoftBorder: '#B8D9CE',
  secondarySurface:  '#F7EEDB',
  secondarySurfaceStrong: '#F4E6C6',
  secondaryBorder:   '#D2B477',
  secondarySoftBorder: '#E2CFAB',
  neutralSurface:    '#F1F5F3',
  neutralSurfaceSoft: '#F7F9F8',
  neutralSurfaceStrong: '#E9EFEC',
  neutralSurfacePressed: '#DFE8E4',
  neutralBorder:     '#D5E0DC',
  neutralBorderStrong: '#BDCDC6',
  neutralDivider:    '#D9E3DF',
  neutralDividerSoft: '#E6ECE9',
  inputSurface:      '#F0F5F3',
  track:             '#C7D4CF',
  mutedSurface:      '#E2E9E6',
  textPrimarySurface: '#E7EDEB',
  footerTint:        '#F0F5F3',
  overlay:           'rgba(23, 42, 37, 0.6)',
  overlayLight:      'rgba(23, 42, 37, 0.4)',
  sheetBackground:   '#FFFFFF',
  modalBackground:   '#FFFFFF',
  dialogBackground:  '#FFFFFF',
  white:             '#FFFFFF',
  black:             '#000000',
  transparent:       'transparent',
  glassShadow:       '0px 4px 12px rgba(23, 42, 37, 0.08)',
  glassShadowLarge:  '0px 6px 18px rgba(23, 42, 37, 0.1)',

  groupDaily:      '#24658B',
  groupPrayer:     '#277C50',
  groupTravel:     '#2A678B',
  groupHardships:  '#80528F',
  groupHealth:     '#A14C43',
  groupNature:     '#267D6C',
  groupSocial:     '#806614',
  groupOccasions:  '#71527C',
  groupTasbih:     '#277565',
}

export const getColors = (mode: ThemeMode): Colors =>
  mode === 'light' ? lightColors : darkColors

// Backwards-compatible default: existing dark tokens and names remain intact.
export const colors: Colors = darkColors

// ─── Glows ────────────────────────────────────────────────────

export const darkGlows = {
  primary: {
    boxShadow: '0px 0px 12px rgba(16, 217, 160, 0.45)',
    elevation: 8,
  },
  secondary: {
    boxShadow: '0px 0px 16px rgba(244, 185, 66, 0.55)',
    elevation: 10,
  },
} as const

// Widened glow type: both palettes share the same shape.
export type Glows = { [K in keyof typeof darkGlows]: { boxShadow: string; elevation: number } }

export const lightGlows: Glows = {
  primary: {
    boxShadow: '0px 0px 8px rgba(8, 125, 99, 0.18)',
    elevation: 3,
  },
  secondary: {
    boxShadow: '0px 0px 8px rgba(145, 97, 0, 0.16)',
    elevation: 3,
  },
}

export const getGlows = (mode: ThemeMode): Glows =>
  mode === 'light' ? lightGlows : darkGlows

export const glows: Glows = darkGlows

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

export type Spacing    = typeof spacing
export type Radius     = typeof radius
export type Typography = typeof typography
