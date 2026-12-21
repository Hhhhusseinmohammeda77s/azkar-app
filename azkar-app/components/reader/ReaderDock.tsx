// components/reader/ReaderDock.tsx — Dock ثابت الارتفاع غير طافٍ، صفر عدّ داخله
// مكان زر التراجع محجوز دائماً (معطّل عند عدم توفره) فلا تقفز منطقة القراءة.
import React, { useRef } from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { CHROME_FONT_CAP, dockContentHeight, dockStatusMinHeight, formatCountArabic } from '@/utils/readerMode';

interface Props {
  index: number; // 0-based للذكر الحالي
  total: number;
  allCompleted: boolean;
  canUndo: boolean;
  onPrev: () => void;
  onNext: () => void;
  onUndo: () => void;
}

export const ReaderDock = React.memo(({ index, total, allCompleted, canUndo, onPrev, onNext, onUndo }: Props) => {
  const { colors, createStyles, fontScale } = useAppTheme();
  const styles = createStyles(createStylesFn);
  const insets = useSafeAreaInsets();
  // ارتفاع ثابت داخل الجلسة: سطرا الحالة محجوزان من أول رسم فلا قفز عند
  // الالتفاف، ولا ينكمش إن صغُر خط النظام أثناء الجلسة (ينمو فقط إن كبُر).
  const stableHeight = useRef(0);
  stableHeight.current = Math.max(stableHeight.current, dockContentHeight(fontScale));
  const stableStatusMin = useRef(0);
  stableStatusMin.current = Math.max(stableStatusMin.current, dockStatusMinHeight(fontScale));
  const hasPrev = index > 0;
  const hasNext = index < total - 1;
  const status = total <= 0
    ? 'لا أذكار'
    : allCompleted
      ? 'أتممت هذا الورد'
      : `الذكر ${formatCountArabic(index + 1, total, true)}`;
  return (
    <View style={[styles.dock, { height: stableHeight.current + Math.max(insets.bottom, spacing.sm), paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      <Pressable
        onPress={onPrev}
        disabled={!hasPrev}
        style={({ pressed }) => [styles.navBtn, !hasPrev && styles.disabled, pressed && hasPrev && { opacity: 0.8 }]}
        accessibilityRole="button"
        accessibilityLabel="الذكر السابق"
        accessibilityState={{ disabled: !hasPrev }}
      >
        <Ionicons accessible={false} name="chevron-forward" size={22} color={colors.textPrimary} />
        <Text style={styles.navText} maxFontSizeMultiplier={CHROME_FONT_CAP}>السابق</Text>
      </Pressable>

      <View style={styles.center}>
        <Text style={[styles.status, { minHeight: stableStatusMin.current }]} numberOfLines={2} maxFontSizeMultiplier={CHROME_FONT_CAP}>
          {status}
        </Text>
        <Pressable
          onPress={onUndo}
          disabled={!canUndo}
          style={({ pressed }) => [
            styles.undoBtn,
            !canUndo && styles.disabled,
            pressed && canUndo && { opacity: 0.8 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="تراجع عن آخر عدّة"
          accessibilityState={{ disabled: !canUndo }}
        >
          <Ionicons accessible={false} name="arrow-undo-outline" size={18} color={colors.textSecondary} />
          <Text style={styles.undoText} maxFontSizeMultiplier={CHROME_FONT_CAP}>تراجع</Text>
        </Pressable>
      </View>

      <Pressable
        onPress={onNext}
        disabled={!hasNext}
        style={({ pressed }) => [styles.navBtn, !hasNext && styles.disabled, pressed && hasNext && { opacity: 0.8 }]}
        accessibilityRole="button"
        accessibilityLabel="الذكر التالي"
        accessibilityState={{ disabled: !hasNext }}
      >
        <Text style={styles.navText} maxFontSizeMultiplier={CHROME_FONT_CAP}>التالي</Text>
        <Ionicons accessible={false} name="chevron-back" size={22} color={colors.textPrimary} />
      </Pressable>
    </View>
  );
});
ReaderDock.displayName = 'ReaderDock';

const createStylesFn = (colors: Colors) => StyleSheet.create({
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
    backgroundColor: colors.background,
  },
  navBtn: {
    minWidth: 76,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  disabled: { opacity: 0.35 },
  navText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  status: {
    // minHeight يُحقن من dockStatusMinHeight: سطران محجوزان دائماً
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  undoBtn: { height: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
  undoText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textSecondary },
});
