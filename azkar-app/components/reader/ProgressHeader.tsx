// components/reader/ProgressHeader.tsx — رأس ثابت الارتفاع: عنوان + تقدم هادئ + زر العرض
// إضافة/استعادة الفئة في قائمة ثانوية حتى لا يزدحم الصف عند Largest.
import React from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { CHROME_FONT_CAP, READER_MODES, formatCountArabic, type ReaderMode } from '@/utils/readerMode';

interface Props {
  title: string;
  completed: number;
  total: number;
  mode: ReaderMode;
  onOpenModes: () => void;
  onOpenMenu: () => void;
  onBack?: () => void;
  registerModeButtonRef?: (node: unknown) => void;
}

// سقف خط الكروم CHROME_FONT_CAP فقط؛ نص الذكر بلا سقف
export const ProgressHeader = React.memo(({ title, completed, total, mode, onOpenModes, onOpenMenu, onBack, registerModeButtonRef }: Props) => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createStylesFn);
  const modeInfo = READER_MODES.find((m) => m.id === mode);
  const ratio = total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0;
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {onBack && (
          <Pressable
            onPress={onBack}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="رجوع"
          >
            <Ionicons accessible={false} name="chevron-forward" size={24} color={colors.textPrimary} />
          </Pressable>
        )}
        <View style={styles.titleBlock}>
          <Text
            style={styles.title}
            numberOfLines={1}
            accessibilityRole="header"
            maxFontSizeMultiplier={CHROME_FONT_CAP}
          >
            {title}
          </Text>
          <Text
            style={styles.progress}
            numberOfLines={1}
            maxFontSizeMultiplier={CHROME_FONT_CAP}
            accessibilityLabel={`أتممت ${formatCountArabic(completed, total, total > 0)}`}
          >
            {total > 0 ? `${formatCountArabic(completed, total, true)} مكتمل` : 'لا أذكار'}
          </Text>
        </View>
        <Pressable
          onPress={onOpenMenu}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="إجراءات الفئة: إضافة ذكر أو استعادة الافتراضي"
        >
          <Ionicons accessible={false} name="ellipsis-horizontal" size={22} color={colors.textSecondary} />
        </Pressable>
        <Pressable
          ref={(node) => registerModeButtonRef?.(node)}
          onPress={onOpenModes}
          style={({ pressed }) => [styles.modeBtn, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
          accessibilityLabel={`العرض: ${modeInfo?.name ?? ''}. تغيير طريقة عرض الأذكار`}
          accessibilityHint="يفتح اختيار الصفحة أو المحراب أو السبحة"
        >
          <Ionicons accessible={false} name={(modeInfo?.icon ?? 'grid-outline') as never} size={20} color={colors.primary} />
          <Text style={styles.modeText} numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={CHROME_FONT_CAP}>
            العرض: {modeInfo?.name ?? ''}
          </Text>
        </Pressable>
      </View>
      <View style={styles.track} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} />
      </View>
    </View>
  );
});
ProgressHeader.displayName = 'ProgressHeader';

const createStylesFn = (colors: Colors) => StyleSheet.create({
  // ارتفاع ثابت فعلياً: صف 56 + مسار 2 + هامشان — لا نمو مع الخط أو الحالة.
  wrap: { height: 72, paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  row: { height: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  // العنوان لا يُسحق لصفر: حد أدنى محفوظ وزر العرض ينكمش قبله.
  titleBlock: { flex: 1, minWidth: 72, flexShrink: 1, justifyContent: 'center' },
  title: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: 22,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  progress: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'auto',
    fontVariant: ['tabular-nums'],
  },
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  modeBtn: {
    height: 48,
    flexShrink: 1,
    minWidth: 48,
    maxWidth: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySurfaceSoft,
  },
  modeText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.primary, flexShrink: 1, minWidth: 0 },
  track: { height: 2, borderRadius: 1, backgroundColor: colors.track, overflow: 'hidden', marginTop: 2 },
  fill: { height: 2, backgroundColor: colors.primary },
});
