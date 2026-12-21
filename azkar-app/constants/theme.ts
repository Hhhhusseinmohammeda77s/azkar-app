// constants/theme.ts
// Sacred Midnight is the unchanged default. Light values live alongside it.

// ─── Theme modes ───────────────────────────────────────────────

export type ThemeMode = 'dark' | 'light'
/** اختيار المستخدم: صريح (يربح على الليل) أو «يتبع اللحظة» (وحده يسلّم). */
export type ThemeChoice = ThemeMode | 'moment'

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
  // Warm paper daylight — the same app in daylight, not a different app.
  // (Light redesign 2026-12-09: warm cream paper, real gold, vivid emerald.
  // Every text token below measures >= 4.5:1 on background and on surface.)
  background:        '#FAF6EF',
  surface:           '#FFFFFF',
  surfaceHighlight:  '#EFE7D3',
  surfaceBorder:     '#E3D9C8',

  primary:   '#0B7A5F',
  secondary: '#92400E',
  success:   '#087653',

  glowPrimary:   '#0B7A5F',
  glowSecondary: '#92400E',

  textPrimary:   '#1C1917',
  textSecondary: '#57534E',
  textAthkar:    '#292524',
  textHighlight: '#7A3E00',

  onAccent:          '#FFFFFF',
  danger:            '#C03838',
  dangerText:        '#A62D2D',
  dangerBackground:  '#FDF4F4',
  dangerSurface:     '#FBEAEA',
  dangerBorder:      '#EABBBB',
  dangerSoftBorder:  '#E7C4C4',
  dangerTextBorder:  '#E7C4C4',
  primarySurface:    '#EBF6F1',
  primarySurfaceStrong: '#D8EBE0',
  primarySurfaceSoft:   '#F2FAF6',
  primaryBorder:     '#6FB198',
  primarySoftBorder: '#A5D2BF',
  secondarySurface:  '#FBF3DF',
  secondarySurfaceStrong: '#F6E8C4',
  secondaryBorder:   '#D9B96A',
  secondarySoftBorder: '#E8D6A2',
  neutralSurface:    '#F5F0E6',
  neutralSurfaceSoft: '#F8F3E8',
  neutralSurfaceStrong: '#EDE6D6',
  neutralSurfacePressed: '#E4DAC2',
  neutralBorder:     '#E3D9C8',
  neutralBorderStrong: '#D5C5A3',
  neutralDivider:    '#E9DFC9',
  neutralDividerSoft: '#F0E8D6',
  inputSurface:      '#F7F2E8',
  track:             '#D8CDB8',
  mutedSurface:      '#EAE2D2',
  textPrimarySurface: '#EFE9DB',
  footerTint:        '#F5F0E6',
  overlay:           'rgba(28, 25, 23, 0.6)',
  overlayLight:      'rgba(28, 25, 23, 0.4)',
  sheetBackground:   '#FFFDF8',
  modalBackground:   '#FFFDF8',
  dialogBackground:  '#FFFDF8',
  white:             '#FFFFFF',
  black:             '#000000',
  transparent:       'transparent',
  glassShadow:       '0px 4px 12px rgba(60, 45, 20, 0.10)',
  glassShadowLarge:  '0px 8px 20px rgba(60, 45, 20, 0.12)',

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

// Four moment palettes. Dark/light remains the base mode; a moment changes only
// temperature and surface tokens, retaining every shared component color key.
export type MomentPaletteName = 'morning' | 'day' | 'evening' | 'night'

type MomentTone = Pick<
  Colors,
  | 'background'
  | 'surface'
  | 'surfaceHighlight'
  | 'surfaceBorder'
  | 'primary'
  | 'secondary'
  | 'glowPrimary'
  | 'glowSecondary'
  | 'textPrimary'
  | 'textSecondary'
  | 'textAthkar'
  | 'textHighlight'
>

const momentTones: Record<MomentPaletteName, { dark: MomentTone; light: MomentTone }> = {
  morning: {
    dark: {
      background: '#07121F',
      surface: 'rgba(148, 190, 226, 0.10)',
      surfaceHighlight: 'rgba(148, 190, 226, 0.17)',
      surfaceBorder: 'rgba(170, 205, 235, 0.24)',
      primary: '#75D8C3',
      secondary: '#D7C58F',
      glowPrimary: '#75D8C3',
      glowSecondary: '#D7C58F',
      textPrimary: '#F2F7FC',
      textSecondary: '#A8BACD',
      textAthkar: '#E1EBF5',
      textHighlight: '#E3D3A7',
    },
    light: {
      background: '#F6EFE0',
      surface: '#FFFFFF',
      surfaceHighlight: '#EFE6CE',
      surfaceBorder: '#E0D2B4',
      primary: '#0B7A5F',
      secondary: '#92400E',
      glowPrimary: '#0B7A5F',
      glowSecondary: '#92400E',
      textPrimary: '#1C1917',
      textSecondary: '#57534E',
      textAthkar: '#292524',
      textHighlight: '#7A3E00',
    },
  },
  day: {
    dark: {
      background: '#04080F',
      surface: 'rgba(255, 255, 255, 0.06)',
      surfaceHighlight: 'rgba(255, 255, 255, 0.12)',
      surfaceBorder: 'rgba(255, 255, 255, 0.12)',
      primary: '#10D9A0',
      secondary: '#F4B942',
      glowPrimary: '#10D9A0',
      glowSecondary: '#F4B942',
      textPrimary: '#F8FAFC',
      textSecondary: '#94A3B8',
      textAthkar: '#E2E8F0',
      textHighlight: '#F4B942',
    },
    light: {
      background: '#FAF6EF',
      surface: '#FFFFFF',
      surfaceHighlight: '#EFE7D3',
      surfaceBorder: '#E3D9C8',
      primary: '#0B7A5F',
      secondary: '#92400E',
      glowPrimary: '#0B7A5F',
      glowSecondary: '#92400E',
      textPrimary: '#1C1917',
      textSecondary: '#57534E',
      textAthkar: '#292524',
      textHighlight: '#7A3E00',
    },
  },
  evening: {
    dark: {
      background: '#140D0A',
      surface: 'rgba(244, 185, 130, 0.09)',
      surfaceHighlight: 'rgba(244, 185, 130, 0.15)',
      surfaceBorder: 'rgba(244, 185, 130, 0.22)',
      primary: '#70D2B2',
      secondary: '#E7AF68',
      glowPrimary: '#70D2B2',
      glowSecondary: '#E7AF68',
      textPrimary: '#FCF5EC',
      textSecondary: '#C2AC99',
      textAthkar: '#F0E1D0',
      textHighlight: '#EEC48D',
    },
    light: {
      background: '#F5E9D3',
      surface: '#FFFFFF',
      surfaceHighlight: '#EDDFC0',
      surfaceBorder: '#DECB9F',
      primary: '#0A6B4E',
      secondary: '#92400E',
      glowPrimary: '#0A6B4E',
      glowSecondary: '#92400E',
      textPrimary: '#241A10',
      textSecondary: '#5C4A33',
      textAthkar: '#2E2115',
      textHighlight: '#7A3E00',
    },
  },
  night: {
    dark: {
      background: '#010204',
      surface: '#080B11',
      surfaceHighlight: '#111720',
      surfaceBorder: '#202835',
      primary: '#79AF9D',
      secondary: '#B5A075',
      glowPrimary: '#79AF9D',
      glowSecondary: '#B5A075',
      textPrimary: '#DCE2E9',
      textSecondary: '#98A3B2',
      textAthkar: '#D2D9E1',
      textHighlight: '#C4B18A',
    },
    // فاتح صريح ليلاً يبقى فاتحًا (سلّم الأسبقية): ورق ليلي هادئ مزرقّ،
    // لا سطح داكن متنكّر — اختيار المستخدم لا يُنقض صامتًا.
    light: {
      background: '#EDF0F4',
      surface: '#FFFFFF',
      surfaceHighlight: '#DFE6EE',
      surfaceBorder: '#C9D4E0',
      primary: '#0B6B57',
      secondary: '#7A4A12',
      glowPrimary: '#0B6B57',
      glowSecondary: '#7A4A12',
      textPrimary: '#17202B',
      textSecondary: '#46566A',
      textAthkar: '#22303F',
      textHighlight: '#6E420E',
    },
  },
}

const quietNightTone: MomentTone = {
  ...momentTones.night.dark,
  background: '#000000',
  surface: '#050608',
  surfaceHighlight: '#0B0E12',
  surfaceBorder: '#181D25',
  primary: '#6D9B8C',
  secondary: '#A59678',
  glowPrimary: '#6D9B8C',
  glowSecondary: '#A59678',
}

export const momentPalettes = Object.fromEntries(
  (Object.keys(momentTones) as MomentPaletteName[]).flatMap((moment) => [
    [`${moment}Dark`, { ...darkColors, ...momentTones[moment].dark }],
    [`${moment}Light`, { ...lightColors, ...momentTones[moment].light }],
  ]),
) as Record<`${MomentPaletteName}Dark` | `${MomentPaletteName}Light`, Colors>

export const quietNightPalette: Colors = { ...darkColors, ...quietNightTone }

export const getMomentColors = (
  moment: MomentPaletteName,
  mode: ThemeMode,
  quietNight = false,
): Colors => {
  if (moment === 'night' && quietNight) return quietNightPalette
  // سلّم الأسبقية: الوضع الفعّال محسوم قبل هنا (resolveThemeLadder) —
  // «يتبع اللحظة» وحده يصل ليلاً بداكن، والصريح يصل كما اختاره صاحبه.
  return { ...getColors(mode), ...momentTones[moment][mode] }
}

export const getMomentGlows = (
  moment: MomentPaletteName,
  mode: ThemeMode,
): Glows => moment === 'night' && mode === 'dark'
  ? {
      primary: { boxShadow: 'none', elevation: 0 },
      secondary: { boxShadow: 'none', elevation: 0 },
    }
  : getGlows(mode)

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
    boxShadow: '0px 0px 8px rgba(11, 122, 95, 0.20)',
    elevation: 3,
  },
  secondary: {
    boxShadow: '0px 0px 8px rgba(146, 64, 14, 0.20)',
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
  lg:   24,  // بطاقات المجموعات الرئيسية التسع (Widget-style)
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
    athkar: 24,  // الحجم الافتراضي؛ الإعداد الفعلي يقبل نطاق 16–60px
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
